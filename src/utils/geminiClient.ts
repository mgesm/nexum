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
