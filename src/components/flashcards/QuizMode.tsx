import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { Flashcard, Subject } from '../../types/study';
import { MathMarkdown } from '../markdown/MathMarkdown';

interface QuizModeProps {
  filteredCards: Flashcard[];
  allCards: Flashcard[];
  subjectsById: Map<string, Subject>;
}

interface QuizQuestion {
  card: Flashcard;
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

function buildQuizQuestions(
  filteredCards: Flashcard[],
  allCards: Flashcard[]
): QuizQuestion[] {
  const selected = shuffleArray(filteredCards).slice(0, 10);

  return selected.map((card) => {
    // Preferir distractores de la misma asignatura, completando con otras asignaturas si hacen falta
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

    return { card, options };
  });
}

export const QuizMode: React.FC<QuizModeProps> = ({
  filteredCards,
  allCards,
  subjectsById,
}) => {
  const [seed, setSeed] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<
    { question: QuizQuestion; chosenId: string; isCorrect: boolean }[]
  >([]);

  const questions = useMemo(
    () => buildQuizQuestions(filteredCards, allCards),
    [filteredCards, allCards, seed]
  );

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
  }, [filteredCards.length]);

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

  // Atajos 1-4 para opciones y Enter para avanzar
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

  if (filteredCards.length === 0 || allCards.length < 2) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-2">
        <p className="text-sm font-medium">Se necesitan al menos 2 flashcards para el Modo Test</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Añade tarjetas en la pestaña "Gestionar Mazo" o genéralas automáticamente desde tus apuntes con Gemini.
        </p>
      </div>
    );
  }

  if (isFinished) {
    const correctTotal = answers.filter((a) => a.isCorrect).length;
    const scorePercent = Math.round((correctTotal / questions.length) * 100);
    const wrongAnswers = answers.filter((a) => !a.isCorrect);

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-blue-500 flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
              Resultado del Test Rápido
            </p>
            <h2 className="text-3xl font-bold font-mono tabular-nums mt-1">
              {correctTotal} / {questions.length}{' '}
              <span className="text-lg text-zinc-400">({scorePercent}%)</span>
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              {scorePercent >= 80
                ? 'Excelente nivel de examen. Sigue manteniendo el ritmo.'
                : scorePercent >= 50
                ? 'Buena base. Repasa las tarjetas falladas abajo para afianzar.'
                : 'Conviene dar una vuelta al temario y repasar las flashcards hoy.'}
            </p>
          </div>

          <button
            type="button"
            onClick={restartQuiz}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Generar nuevo test</span>
          </button>
        </div>

        {wrongAnswers.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Preguntas a reforzar ({wrongAnswers.length})
            </h3>
            {wrongAnswers.map(({ question }) => (
              <div
                key={question.card.id}
                className="rounded-xl border border-red-500/30 bg-white dark:bg-[#18181B] p-4 space-y-2.5"
              >
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <MathMarkdown content={question.card.front} />
                </div>
                <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                  <span className="block text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold mb-1">
                    Respuesta correcta
                  </span>
                  <MathMarkdown content={question.card.back} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!currentQuestion) return null;
  const subject = subjectsById.get(currentQuestion.card.subjectId);
  const scoreSoFar = answers.filter((a) => a.isCorrect).length;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Progreso */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            {subject && (
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: subject.color }}
              />
            )}
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {subject?.name ?? 'Test'}
            </span>
          </div>
          <span className="font-mono tabular-nums">
            Pregunta {currentIndex + 1} / {questions.length} · Aciertos: {scoreSoFar}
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
        <MathMarkdown content={currentQuestion.card.front} />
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
    </div>
  );
};
