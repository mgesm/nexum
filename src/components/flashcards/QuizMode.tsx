import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { Flashcard, Subject } from '../../types/study';
import type { GeneratedQuizQuestion } from '../../utils/geminiClient';
import { MathMarkdown } from '../markdown/MathMarkdown';

interface QuizModeProps {
  filteredCards: Flashcard[];
  allCards: Flashcard[];
  subjectsById: Map<string, Subject>;
  pdfQuizQuestions?: GeneratedQuizQuestion[];
  pdfQuizEngine?: 'gemini' | 'local' | null;
  onOpenPdfGenerator?: () => void;
}

interface UnifiedQuizQuestion {
  id: string;
  subjectId: string;
  front: string;
  correctBack: string;
  sourceName?: string;
  explanation?: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildFlashcardQuizQuestions(
  filteredCards: Flashcard[],
  allCards: Flashcard[]
): UnifiedQuizQuestion[] {
  const selected = shuffleArray(filteredCards).slice(0, 10);

  return selected.map((card) => {
    const sameSubjectDistractors = shuffleArray(
      filteredCards.filter((c) => c.id !== card.id && c.back.trim() !== card.back.trim())
    );
    const otherDistractors = shuffleArray(
      allCards.filter(
        (c) =>
          c.id !== card.id &&
          c.subjectId !== card.subjectId &&
          c.back.trim() !== card.back.trim()
      )
    );

    const distractorPool = [...sameSubjectDistractors, ...otherDistractors];
    const uniqueDistractors: Flashcard[] = [];
    const seenBacks = new Set<string>([card.back.trim()]);

    for (const candidate of distractorPool) {
      if (uniqueDistractors.length >= 3) break;
      const normalized = candidate.back.trim();
      if (!seenBacks.has(normalized)) {
        seenBacks.add(normalized);
        uniqueDistractors.push(candidate);
      }
    }

    const options = shuffleArray([
      { id: card.id, text: card.back, isCorrect: true },
      ...uniqueDistractors.map((d) => ({
        id: d.id,
        text: d.back,
        isCorrect: false,
      })),
    ]);

    return {
      id: card.id,
      subjectId: card.subjectId,
      front: card.front,
      correctBack: card.back,
      options,
    };
  });
}

function buildPdfExamQuizQuestions(
  pdfQuestions: GeneratedQuizQuestion[]
): UnifiedQuizQuestion[] {
  return shuffleArray(pdfQuestions).map((q) => {
    const correctText = q.options[q.correctIndex] ?? q.options[0] ?? '';
    const options = shuffleArray(
      q.options.map((text, idx) => ({
        id: `${q.id}-opt-${idx}`,
        text,
        isCorrect: idx === q.correctIndex,
      }))
    );

    return {
      id: q.id,
      subjectId: q.subjectId,
      front: q.question,
      correctBack: correctText,
      sourceName: q.sourceName,
      explanation: q.explanation,
      options,
    };
  });
}

export const QuizMode: React.FC<QuizModeProps> = ({
  filteredCards,
  allCards,
  subjectsById,
  pdfQuizQuestions = [],
  pdfQuizEngine = null,
  onOpenPdfGenerator,
}) => {
  const hasPdfQuiz = pdfQuizQuestions.length > 0;
  const [sourceMode, setSourceMode] = useState<'pdf' | 'flashcards'>(
    hasPdfQuiz ? 'pdf' : 'flashcards'
  );
  const [seed, setSeed] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<
    { question: UnifiedQuizQuestion; chosenId: string; isCorrect: boolean }[]
  >([]);

  // Cuando llega un nuevo test de PDFs, activarlo automáticamente
  useEffect(() => {
    if (pdfQuizQuestions.length > 0) {
      setSourceMode('pdf');
      setCurrentIndex(0);
      setSelectedOptionId(null);
      setAnswers([]);
      setSeed((s) => s + 1);
    } else {
      setSourceMode('flashcards');
    }
  }, [pdfQuizQuestions]);

  const activeMode = sourceMode === 'pdf' && hasPdfQuiz ? 'pdf' : 'flashcards';

  const questions = useMemo(() => {
    if (activeMode === 'pdf') {
      return buildPdfExamQuizQuestions(pdfQuizQuestions);
    }
    return buildFlashcardQuizQuestions(filteredCards, allCards);
  }, [activeMode, pdfQuizQuestions, filteredCards, allCards, seed]);

  const restartQuiz = useCallback(() => {
    setSeed((s) => s + 1);
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setAnswers([]);
  }, []);

  useEffect(() => {
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setAnswers([]);
  }, [activeMode, filteredCards.length]);

  const currentQuestion = questions[currentIndex] ?? null;
  const isFinished = questions.length > 0 && answers.length === questions.length;

  const handleSelectOption = useCallback(
    (optionId: string, isCorrect: boolean) => {
      if (!currentQuestion || selectedOptionId !== null) return;
      setSelectedOptionId(optionId);
      setAnswers((prev) => [
        ...prev,
        { question: currentQuestion, chosenId: optionId, isCorrect },
      ]);
    },
    [currentQuestion, selectedOptionId]
  );

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedOptionId(null);
    }
  }, [currentIndex, questions.length]);

  // Atajos 1-4 para opciones y Enter/Espacio para avanzar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (!currentQuestion || isFinished) return;

      if (selectedOptionId === null && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const opt = currentQuestion.options[idx];
        if (opt) {
          e.preventDefault();
          handleSelectOption(opt.id, opt.isCorrect);
        }
      } else if (selectedOptionId !== null && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQuestion, isFinished, selectedOptionId, handleSelectOption, handleNext]);

  const canRunFlashcardQuiz = filteredCards.length > 0 && allCards.length >= 2;

  if (!hasPdfQuiz && !canRunFlashcardQuiz) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">
            Crea un test con los PDFs reales de tu Aula Virtual
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Selecciona los PDFs de cualquier asignatura de Canvas para generar preguntas tipo test de examen con 4 opciones y explicación, o añade al menos 2 flashcards.
          </p>
        </div>
        {onOpenPdfGenerator && (
          <button
            type="button"
            onClick={onOpenPdfGenerator}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generar test desde PDFs de Canvas</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Barra superior de origen del test (PDFs Canvas vs Flashcards) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {hasPdfQuiz && (
            <button
              type="button"
              onClick={() => setSourceMode('pdf')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                activeMode === 'pdf'
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Test de PDFs ({pdfQuizQuestions.length})</span>
            </button>
          )}
          {canRunFlashcardQuiz && (
            <button
              type="button"
              onClick={() => setSourceMode('flashcards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                activeMode === 'flashcards'
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Desde Flashcards ({Math.min(10, filteredCards.length)})</span>
            </button>
          )}
          {activeMode === 'pdf' && pdfQuizEngine && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
              {pdfQuizEngine === 'gemini' ? 'Gemini IA' : 'Motor local PDF'}
            </span>
          )}
        </div>

        {onOpenPdfGenerator && (
          <button
            type="button"
            onClick={onOpenPdfGenerator}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            <span>Nuevo test desde PDFs</span>
          </button>
        )}
      </div>

      {isFinished ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-blue-500 flex items-center justify-center mx-auto">
              <Trophy className="w-7 h-7" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                {activeMode === 'pdf'
                  ? 'Resultado del Test sobre tus PDFs'
                  : 'Resultado del Test Rápido'}
              </p>
              <h2 className="text-3xl font-bold font-mono tabular-nums mt-1">
                {answers.filter((a) => a.isCorrect).length} / {questions.length}{' '}
                <span className="text-lg text-zinc-400">
                  ({Math.round((answers.filter((a) => a.isCorrect).length / questions.length) * 100)}%)
                </span>
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                {Math.round((answers.filter((a) => a.isCorrect).length / questions.length) * 100) >= 80
                  ? 'Excelente nivel de examen. Sigue manteniendo el ritmo.'
                  : Math.round((answers.filter((a) => a.isCorrect).length / questions.length) * 100) >= 50
                  ? 'Buena base. Repasa las preguntas falladas abajo para afianzar.'
                  : 'Conviene repasar los PDFs de estos temas y volver a intentarlo.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={restartQuiz}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repetir test</span>
              </button>
              {onOpenPdfGenerator && (
                <button
                  type="button"
                  onClick={onOpenPdfGenerator}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generar sobre otros PDFs</span>
                </button>
              )}
            </div>
          </div>

          {answers.some((a) => !a.isCorrect) && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Preguntas a reforzar ({answers.filter((a) => !a.isCorrect).length})
              </h3>
              {answers
                .filter((a) => !a.isCorrect)
                .map(({ question }) => (
                  <div
                    key={question.id}
                    className="rounded-xl border border-red-500/30 bg-white dark:bg-[#18181B] p-4 space-y-2.5"
                  >
                    {question.sourceName && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        <FileText className="w-3 h-3" />
                        {question.sourceName}
                      </span>
                    )}
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <MathMarkdown content={question.front} />
                    </div>
                    <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                      <span className="block text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold mb-1">
                        Respuesta correcta
                      </span>
                      <MathMarkdown content={question.correctBack} />
                      {question.explanation && (
                        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                          {question.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      ) : currentQuestion ? (
        <>
          {/* Progreso */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-2 min-w-0">
                {subjectsById.get(currentQuestion.subjectId) && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: subjectsById.get(currentQuestion.subjectId)!.color,
                    }}
                  />
                )}
                <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                  {subjectsById.get(currentQuestion.subjectId)?.name ?? 'Test'}
                </span>
                {currentQuestion.sourceName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono bg-blue-500/10 text-blue-600 dark:text-blue-400 truncate max-w-[200px]">
                    <FileText className="w-3 h-3 shrink-0" />
                    <span className="truncate">{currentQuestion.sourceName}</span>
                  </span>
                )}
              </div>
              <span className="font-mono tabular-nums shrink-0">
                Pregunta {currentIndex + 1} / {questions.length} · Aciertos:{' '}
                {answers.filter((a) => a.isCorrect).length}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + (selectedOptionId ? 1 : 0)) / questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Enunciado */}
          <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-6">
            <span className="block text-[11px] uppercase tracking-wider text-zinc-400 font-semibold mb-3">
              Pregunta {currentIndex + 1}
            </span>
            <MathMarkdown content={currentQuestion.front} />
          </div>

          {/* Opciones múltiples */}
          <div className="space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isAnswered = selectedOptionId !== null;
              const isChosen = selectedOptionId === opt.id;

              let stateClasses =
                'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:border-blue-500/50';
              if (isAnswered) {
                if (opt.isCorrect) {
                  stateClasses =
                    'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30';
                } else if (isChosen && !opt.isCorrect) {
                  stateClasses = 'border-red-500 bg-red-500/10 ring-1 ring-red-500/30';
                } else {
                  stateClasses =
                    'border-[#E4E4E7] dark:border-[#27272A] bg-white/50 dark:bg-[#18181B]/50 opacity-55';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleSelectOption(opt.id, opt.isCorrect)}
                  className={`w-full text-left rounded-xl border p-4 transition-all flex items-start gap-3 ${stateClasses}`}
                >
                  <span className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 text-zinc-600 dark:text-zinc-300">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <MathMarkdown content={opt.text} />
                  </div>
                  {isAnswered && opt.isCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  {isAnswered && isChosen && !opt.isCorrect && (
                    <XCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Explicación basada en el PDF al responder */}
          {selectedOptionId !== null && currentQuestion.explanation && (
            <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Explicación según tus apuntes
              </span>
              <MathMarkdown content={currentQuestion.explanation} />
            </div>
          )}

          {/* Botón Siguiente */}
          {selectedOptionId !== null && currentIndex < questions.length - 1 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
              >
                <span>Siguiente pregunta</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
