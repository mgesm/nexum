import { normalizeRawLatex } from '../components/markdown/MathMarkdown';
import type { SubjectType } from '../types/study';

export const MAX_GEMINI_SOURCE_CHARS = 120_000;

export interface GeneratedFormulaDraft {
  name: string;
  latex: string;
  notes?: string;
}

export interface GeneratedFlashcardDraft {
  front: string;
  back: string;
}

export interface GeneratedQuizQuestion {
  id: string;
  subjectId: string;
  sourceName: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeminiExamDeckResult {
  flashcards: GeneratedFlashcardDraft[];
  quizQuestions: Omit<GeneratedQuizQuestion, 'id' | 'subjectId'>[];
  wasTruncated: boolean;
}

export interface GeminiStudyPackResult {
  summaryMarkdown: string;
  keyFormulas: GeneratedFormulaDraft[];
  flashcards: GeneratedFlashcardDraft[];
  wasTruncated: boolean;
}

const QUANTITATIVE_SYSTEM_PROMPT =
  'Eres un profesor universitario experto en Econometría y Estadística. Resume el siguiente texto en Markdown estructurado. TODAS las fórmulas matemáticas deben ir en formato LaTeX válido usando `$...$` para inline y `$$...$$` para bloques. Devuelve un JSON estricto con: `{ "summaryMarkdown": string, "keyFormulas": [{ "name": string, "latex": string, "notes": string }], "flashcards": [{ "front": string, "back": string }] }`.';

const THEORETICAL_SYSTEM_PROMPT =
  'Eres un profesor universitario experto en Derecho y Dirección de Empresas. Resume el siguiente texto en Markdown usando esquemas jerárquicos, definiciones exactas, artículos legales citados y tablas comparativas. Devuelve un JSON estricto con: `{ "summaryMarkdown": string, "keyFormulas": [], "flashcards": [{ "front": string, "back": string }] }`.';

function buildGeminiEndpoint(model: string, apiKey: string): string {
  const cleanModel = (model || 'gemini-2.5-flash').trim().replace(/^models\//, '');
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
}

function mapGeminiHttpError(status: number, detail?: string): string {
  if (status === 400) {
    return detail?.toLowerCase().includes('api key')
      ? 'La API Key de Google Gemini no es válida. Revísala en Ajustes.'
      : `Solicitud rechazada por Gemini (400)${detail ? `: ${detail}` : '.'}`;
  }
  if (status === 401 || status === 403) {
    return 'API Key de Gemini inválida o sin permisos (401/403). Compruébala en Ajustes.';
  }
  if (status === 404) {
    return 'El modelo de Gemini configurado no está disponible (404). Prueba con "gemini-2.5-flash" en Ajustes.';
  }
  if (status === 429) {
    return 'Has alcanzado el límite temporal de peticiones de Gemini (429). Espera unos segundos y vuelve a intentarlo.';
  }
  return `Error del servidor de Gemini (${status})${detail ? `: ${detail}` : '.'}`;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export async function generateTopicStudyPack(params: {
  apiKey: string;
  model: string;
  subjectType: SubjectType;
  subjectName: string;
  topicTitle: string;
  sourceText: string;
}): Promise<GeminiStudyPackResult> {
  const { apiKey, model, subjectType, subjectName, topicTitle, sourceText } = params;

  if (!apiKey.trim()) {
    throw new Error('Configura tu API Key de Google Gemini en Ajustes para usar la IA.');
  }

  const trimmedSource = sourceText.trim();
  if (trimmedSource.length < 30) {
    throw new Error(
      'El texto de entrada es demasiado corto. Sube un PDF con texto o escribe apuntes base primero.'
    );
  }

  const wasTruncated = trimmedSource.length > MAX_GEMINI_SOURCE_CHARS;
  const boundedText = wasTruncated
    ? trimmedSource.slice(0, MAX_GEMINI_SOURCE_CHARS)
    : trimmedSource;

  const systemPrompt =
    subjectType === 'quantitative'
      ? QUANTITATIVE_SYSTEM_PROMPT
      : THEORETICAL_SYSTEM_PROMPT;

  const userPrompt = `Asignatura: ${subjectName}
Tema: ${topicTitle}

Genera en español:
1. "summaryMarkdown": un resumen académico claro, riguroso y bien estructurado para examen universitario de ADE.
2. "keyFormulas": ${
    subjectType === 'quantitative'
      ? 'lista con las fórmulas esenciales del texto (en "latex" incluye solo la expresión LaTeX pura sin envolver en $$ y en "notes" su interpretación).'
      : 'un array vacío [] al tratarse de una asignatura teórica/jurídica.'
  }
3. "flashcards": entre 4 y 10 tarjetas de estudio activo ("front" pregunta concisa, "back" respuesta rigurosa; usa $...$ o $$...$$ si incluye matemáticas).

TEXTO FUENTE:
${boundedText}`;

  let response: Response;
  try {
    response = await fetch(buildGeminiEndpoint(model, apiKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      }),
    });
  } catch {
    throw new Error('No se pudo conectar con la API de Google Gemini. Comprueba tu conexión a internet.');
  }

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  if (!response.ok) {
    throw new Error(mapGeminiHttpError(response.status, payload?.error?.message));
  }

  const rawText = payload?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!rawText) {
    throw new Error('Gemini devolvió una respuesta vacía. Inténtalo de nuevo.');
  }

  let parsed: {
    summaryMarkdown?: unknown;
    keyFormulas?: unknown;
    flashcards?: unknown;
  };
  try {
    parsed = JSON.parse(stripJsonCodeFence(rawText));
  } catch {
    throw new Error('No se pudo interpretar el JSON devuelto por Gemini. Vuelve a intentarlo.');
  }

  const summaryMarkdown =
    typeof parsed.summaryMarkdown === 'string' ? parsed.summaryMarkdown.trim() : '';

  const keyFormulas: GeneratedFormulaDraft[] = Array.isArray(parsed.keyFormulas)
    ? parsed.keyFormulas
        .map((item) => {
          const obj = item as Record<string, unknown>;
          const name = typeof obj?.name === 'string' ? obj.name.trim() : '';
          const latex =
            typeof obj?.latex === 'string' ? normalizeRawLatex(obj.latex) : '';
          const notes =
            typeof obj?.notes === 'string' && obj.notes.trim()
              ? obj.notes.trim()
              : undefined;
          return { name, latex, notes };
        })
        .filter((f) => f.name && f.latex)
    : [];

  const flashcards: GeneratedFlashcardDraft[] = Array.isArray(parsed.flashcards)
    ? parsed.flashcards
        .map((item) => {
          const obj = item as Record<string, unknown>;
          const front = typeof obj?.front === 'string' ? obj.front.trim() : '';
          const back = typeof obj?.back === 'string' ? obj.back.trim() : '';
          return { front, back };
        })
        .filter((c) => c.front && c.back)
    : [];

  if (!summaryMarkdown && flashcards.length === 0) {
    throw new Error('La respuesta de Gemini no contenía resumen ni tarjetas válidas.');
  }

  return {
    summaryMarkdown,
    keyFormulas,
    flashcards,
    wasTruncated,
  };
}

/**
 * Genera flashcards de repaso activo y preguntas tipo test de examen universitario (4 opciones + explicación)
 * basadas estrictamente en el texto real extraído de los PDFs del Aula Virtual de la asignatura.
 */
export async function generateExamDeckFromPdfs(params: {
  apiKey: string;
  model: string;
  subjectType: SubjectType;
  subjectName: string;
  sources: { name: string; text: string }[];
  questionCount: number;
  includeFlashcards: boolean;
  includeQuiz: boolean;
}): Promise<GeminiExamDeckResult> {
  const {
    apiKey,
    model,
    subjectType,
    subjectName,
    sources,
    questionCount,
    includeFlashcards,
    includeQuiz,
  } = params;

  if (!apiKey.trim()) {
    throw new Error('Configura tu API Key de Google Gemini en Ajustes para usar la IA.');
  }

  const combined = sources
    .map((s) => `=== DOCUMENTO: ${s.name} ===\n${s.text.trim()}`)
    .join('\n\n')
    .trim();

  if (combined.length < 60) {
    throw new Error(
      'Los PDFs seleccionados apenas contienen texto extraíble (pueden ser escaneados como imagen).'
    );
  }

  const wasTruncated = combined.length > MAX_GEMINI_SOURCE_CHARS;
  const boundedText = wasTruncated
    ? combined.slice(0, MAX_GEMINI_SOURCE_CHARS)
    : combined;

  const systemPrompt =
    subjectType === 'quantitative'
      ? 'Eres un catedrático universitario de ADE (área cuantitativa: Econometría, Estadística, Finanzas, Contabilidad). Tu misión es redactar preguntas de examen real y flashcards rigurosas BASÁNDOSE EXCLUSIVAMENTE en los apuntes PDF proporcionados. Usa LaTeX válido ($...$ o $$...$$) cuando haya fórmulas. Devuelve SIEMPRE un JSON estricto.'
      : 'Eres un catedrático universitario de ADE (área jurídica, dirección de empresas, marketing y economía). Tu misión es redactar preguntas de examen real y flashcards rigurosas BASÁNDOSE EXCLUSIVAMENTE en los apuntes PDF proporcionados (definiciones exactas, clasificaciones, requisitos, artículos, autores y modelos). Devuelve SIEMPRE un JSON estricto.';

  const clampedCount = Math.max(4, Math.min(20, Math.round(questionCount)));

  const userPrompt = `Asignatura: ${subjectName}
Documentos incluidos: ${sources.map((s) => s.name).join(', ')}

Genera en español un JSON estricto con esta estructura exacta:
{
  "flashcards": ${
    includeFlashcards
      ? `[{ "front": string, "back": string }] (${clampedCount} tarjetas de memorización activa, preguntas concisas y respuestas precisas de examen)`
      : '[]'
  },
  "quizQuestions": ${
    includeQuiz
      ? `[{ "sourceName": string, "question": string, "options": [string, string, string, string], "correctIndex": number, "explanation": string }] (${clampedCount} preguntas tipo test de examen universitario con exactamente 4 opciones plausibles, "correctIndex" entre 0 y 3, "sourceName" con el nombre del documento del que sale la pregunta, y "explanation" breve explicando por qué es correcta según el PDF)`
      : '[]'
  }
}

REGLAS OBLIGATORIAS:
- NO inventes temario ajeno a los documentos proporcionados.
- En "quizQuestions", los 3 distractores deben ser realistas y académicos (evita opciones absurdas o obvias).
- Reparte las preguntas equitativamente entre los documentos proporcionados.

CONTENIDO REAL DE LOS PDFs:
${boundedText}`;

  let response: Response;
  try {
    response = await fetch(buildGeminiEndpoint(model, apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      }),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con la API de Google Gemini. Comprueba tu conexión a internet.'
    );
  }

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  if (!response.ok) {
    throw new Error(mapGeminiHttpError(response.status, payload?.error?.message));
  }

  const rawText = payload?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!rawText) {
    throw new Error('Gemini devolvió una respuesta vacía. Inténtalo de nuevo.');
  }

  let parsed: { flashcards?: unknown; quizQuestions?: unknown };
  try {
    parsed = JSON.parse(stripJsonCodeFence(rawText));
  } catch {
    throw new Error(
      'No se pudo interpretar el JSON devuelto por Gemini. Vuelve a intentarlo.'
    );
  }

  const flashcards: GeneratedFlashcardDraft[] = Array.isArray(parsed.flashcards)
    ? parsed.flashcards
        .map((item) => {
          const obj = item as Record<string, unknown>;
          const front = typeof obj?.front === 'string' ? obj.front.trim() : '';
          const back = typeof obj?.back === 'string' ? obj.back.trim() : '';
          return { front, back };
        })
        .filter((c) => c.front && c.back)
    : [];

  const fallbackSource = sources[0]?.name ?? 'PDF Canvas';

  const quizQuestions = Array.isArray(parsed.quizQuestions)
    ? parsed.quizQuestions
        .map((item) => {
          const obj = item as Record<string, unknown>;
          const question =
            typeof obj?.question === 'string' ? obj.question.trim() : '';
          const options = Array.isArray(obj?.options)
            ? obj.options
                .map((o) => (typeof o === 'string' ? o.trim() : ''))
                .filter(Boolean)
                .slice(0, 4)
            : [];
          const rawIdx = Number(obj?.correctIndex);
          const correctIndex =
            Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length
              ? rawIdx
              : 0;
          const explanation =
            typeof obj?.explanation === 'string' ? obj.explanation.trim() : '';
          const sourceName =
            typeof obj?.sourceName === 'string' && obj.sourceName.trim()
              ? obj.sourceName.trim()
              : fallbackSource;
          return { sourceName, question, options, correctIndex, explanation };
        })
        .filter((q) => q.question && q.options.length >= 2)
    : [];

  if (flashcards.length === 0 && quizQuestions.length === 0) {
    throw new Error('Gemini no devolvió preguntas ni tarjetas válidas.');
  }

  return { flashcards, quizQuestions, wasTruncated };
}

export async function testGeminiConnection(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) {
    return { ok: false, message: 'Introduce una API Key antes de probar la conexión.' };
  }

  try {
    const response = await fetch(buildGeminiEndpoint(model, apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Responde únicamente con el JSON: {"status":"ok"}' }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 32,
        },
      }),
    });

    const payload = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      return {
        ok: false,
        message: mapGeminiHttpError(response.status, payload?.error?.message),
      };
    }

    return {
      ok: true,
      message: `Conexión verificada correctamente con ${model || 'gemini-2.5-flash'}.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Error de red al conectar con Google Gemini.',
    };
  }
}
