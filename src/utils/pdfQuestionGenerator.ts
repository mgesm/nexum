import type {
  GeneratedFlashcardDraft,
  GeneratedQuizQuestion,
} from './geminiClient';

interface ExtractedFact {
  sourceName: string;
  term: string;
  definition: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cleanLine(line: string): string {
  return line
    .replace(/^[-•·*▪►]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBoilerplateLine(line: string): boolean {
  if (line.length < 24 || line.length > 420) return true;
  if (/^---\s*Página\s+\d+\s*---$/i.test(line)) return true;
  if (/^(página|pag\.|índice|bibliografía|ucam|universidad católica|grado en ade|©)/i.test(line)) {
    return true;
  }
  if (/^https?:\/\//i.test(line)) return true;
  return false;
}

/**
 * Extrae definiciones, conceptos clave ("X: ...", "X es ...", "X consiste en ...")
 * y enunciados académicos reales desde el texto extraído de los PDFs del usuario
 * para generar flashcards y tests 100% locales incluso sin API Key de Gemini.
 */
function extractAcademicFacts(
  sources: { name: string; text: string }[]
): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  const seenTerms = new Set<string>();

  const pushFact = (sourceName: string, rawTerm: string, rawDef: string) => {
    const term = rawTerm.replace(/^[\d.\s\-–—•]+/, '').replace(/[:.;]+$/, '').trim();
    const def = rawDef.replace(/\s+/g, ' ').trim();
    if (term.length < 4 || term.length > 90) return;
    if (def.length < 28 || def.length > 320) return;
    const key = term.toLowerCase();
    if (seenTerms.has(key)) return;
    seenTerms.add(key);
    facts.push({ sourceName, term, definition: def });
  };

  for (const src of sources) {
    const lines = src.text
      .split(/\r?\n/)
      .map(cleanLine)
      .filter((l) => !isBoilerplateLine(l));

    // 1. Patrón "Concepto: definición clara"
    for (const line of lines) {
      const colonMatch = line.match(
        /^([A-ZÁÉÍÓÚÑ0-9][^:]{3,72}):\s+(.{28,300})$/
      );
      if (colonMatch) {
        const [, left, right] = colonMatch;
        if (!/^(tema|unidad|capítulo|ejemplo|nota|figura|tabla|fuente)\b/i.test(left)) {
          pushFact(src.name, left, right);
        }
      }
    }

    // 2. Patrón "El/La <Concepto> (es|son|consiste en|se define como|permite|representa|mide) <explicación>"
    const sentences = lines
      .join(' ')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 45 && s.length <= 340);

    for (const sent of sentences) {
      const defMatch = sent.match(
        /^(?:El|La|Los|Las|Un|Una)?\s*([A-ZÁÉÍÓÚÑa-záéíóúñ0-9\s\-()/]{4,68}?)\s+(es|son|consiste en|se define como|se entiende por|representa|mide|constituye|establece que)\s+(.{25,260})$/i
      );
      if (defMatch) {
        const [, subjectTerm, verb, rest] = defMatch;
        const cleanTerm = subjectTerm.trim();
        if (cleanTerm.split(' ').length <= 8 && !/^(esto|eso|esta|este|que|cual|donde|cuando|si|por|en|para)\b/i.test(cleanTerm)) {
          pushFact(src.name, cleanTerm, `${verb.charAt(0).toUpperCase()}${verb.slice(1)} ${rest}`);
        }
      }
    }

    // 3. Fallback con párrafos/frases densas (hueco de término clave) si el PDF tiene pocas definiciones explícitas
    if (facts.filter((f) => f.sourceName === src.name).length < 6) {
      for (const sent of sentences) {
        if (facts.length >= 40) break;
        const words = sent.split(/\s+/);
        // Buscar un sustantivo/término técnico largo (>= 8 letras) para hacer pregunta conceptual
        const candidate = words.find(
          (w) =>
            /^[A-Za-zÁÉÍÓÚÑáéíóúñ]{8,}$/.test(w.replace(/[.,;()]/g, '')) &&
            !/^(mediante|cualquier|siguiente|respecto|diferente|importante|principal|necesario|permite|realizar|considera)$/i.test(
              w.replace(/[.,;()]/g, '')
            )
        );
        if (candidate) {
          const cleanWord = candidate.replace(/[.,;()]/g, '');
          const masked = sent.replace(cleanWord, '_______');
          pushFact(src.name, cleanWord, `Completa el enunciado de los apuntes: "${masked}"`);
        }
      }
    }
  }

  return facts;
}

/**
 * Generador local (sin API Key) de flashcards y preguntas tipo test de 4 opciones
 * a partir del contenido real extraído de los PDFs de Canvas.
 */
export function generateLocalExamDeckFromPdfs(params: {
  sources: { name: string; text: string }[];
  questionCount: number;
  includeFlashcards: boolean;
  includeQuiz: boolean;
}): {
  flashcards: GeneratedFlashcardDraft[];
  quizQuestions: Omit<GeneratedQuizQuestion, 'id' | 'subjectId'>[];
} {
  const { sources, questionCount, includeFlashcards, includeQuiz } = params;
  const facts = extractAcademicFacts(sources);

  if (facts.length < 2) {
    throw new Error(
      'No se pudo extraer suficiente texto estructurado de los PDFs seleccionados. Comprueba que no sean PDFs escaneados o añade tu API Key gratuita de Gemini en Ajustes para un análisis profundo.'
    );
  }

  const picked = shuffle(facts).slice(0, Math.min(questionCount, facts.length));

  const flashcards: GeneratedFlashcardDraft[] = includeFlashcards
    ? picked.map((f) => ({
        front: f.definition.startsWith('Completa el enunciado')
          ? `${f.definition}\n\n_(Fuente: ${f.sourceName})_`
          : `¿Qué es o en qué consiste **${f.term}**?\n\n_(Fuente: ${f.sourceName})_`,
        back: f.definition.startsWith('Completa el enunciado')
          ? `**${f.term}**`
          : f.definition,
      }))
    : [];

  const quizQuestions: Omit<GeneratedQuizQuestion, 'id' | 'subjectId'>[] = includeQuiz
    ? picked.map((f) => {
        const isCloze = f.definition.startsWith('Completa el enunciado');
        const others = shuffle(facts.filter((other) => other.term !== f.term));

        if (isCloze) {
          const distractors = others.slice(0, 3).map((o) => o.term);
          const allOpts = shuffle([f.term, ...distractors]);
          const correctIndex = allOpts.indexOf(f.term);
          return {
            sourceName: f.sourceName,
            question: f.definition,
            options: allOpts,
            correctIndex: Math.max(0, correctIndex),
            explanation: `Según ${f.sourceName}, el término correcto que completa el enunciado es "${f.term}".`,
          };
        }

        const distractors = others
          .filter((o) => !o.definition.startsWith('Completa el enunciado'))
          .slice(0, 3)
          .map((o) => o.definition);

        // Si faltan definiciones, completar con otros términos
        while (distractors.length < 3 && others.length > distractors.length) {
          const fallback = others[distractors.length];
          if (fallback && !distractors.includes(fallback.definition)) {
            distractors.push(fallback.definition);
          } else {
            break;
          }
        }

        const allOpts = shuffle([f.definition, ...distractors]);
        const correctIndex = allOpts.indexOf(f.definition);

        return {
          sourceName: f.sourceName,
          question: `Según los apuntes (${f.sourceName}), ¿cuál de las siguientes afirmaciones define correctamente **${f.term}**?`,
          options: allOpts,
          correctIndex: Math.max(0, correctIndex),
          explanation: `${f.term}: ${f.definition}`,
        };
      })
    : [];

  return { flashcards, quizQuestions };
}
