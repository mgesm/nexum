import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Keyboard, RotateCw, Sparkles } from 'lucide-react';
import { saveFlashcard } from '../../db/database';
import type { Flashcard, Subject, Topic } from '../../types/study';
import {
  evaluateFlashcardReview,
  previewNextIntervals,
  type ReviewQuality,
} from '../../utils/spacedRepetition';
import { MathMarkdown } from '../markdown/MathMarkdown';

interface StudyDeckProps {
  dueCards: Flashcard[];
  allFilteredCards: Flashcard[];
  subjectsById: Map<string, Subject>;
  topicsById: Map<string, Topic>;
  onSwitchToQuiz: () => void;
}

const RATING_BUTTONS: {
  quality: ReviewQuality;
  label: string;
  shortcut: string;
  colorClass: string;
}[] = [
  {
    quality: 1,
    label: 'Otra vez',
    shortcut: '1',
    colorClass:
      'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20',
  },
  {
    quality: 2,
    label: 'Difícil',
    shortcut: '2',
    colorClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20',
  },
  {
    quality: 3,
    label: 'Bien',
    shortcut: '3',
    colorClass:
      'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20',
  },
  {
    quality: 4,
    label: 'Fácil',
    shortcut: '4',
    colorClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20',
  },
];

export const StudyDeck: React.FC<StudyDeckProps> = ({
  dueCards,
  allFilteredCards,
  subjectsById,
  topicsById,
  onSwitchToQuiz,
}) => {
  // Cola de la sesión actual (permite reencolar tarjetas con q = 1 sin depender solo de Dexie)
  const [practiceAllMode, setPracticeAllMode] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<Flashcard[]>(() => dueCards);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [againCount, setAgainCount] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Reiniciar cola al cambiar el filtro de asignatura o modo práctica libre
  const sourceKey = useMemo(
    () =>
      `${practiceAllMode ? 'all' : 'due'}:${(practiceAllMode ? allFilteredCards : dueCards)
        .map((c) => c.id)
        .sort()
        .join(',')}`,
    [practiceAllMode, allFilteredCards, dueCards]
  );

  useEffect(() => {
    const base = practiceAllMode ? allFilteredCards : dueCards;
    setSessionQueue(base);
    setReviewedCount(0);
    setAgainCount(0);
    setIsFlipped(false);
  }, [sourceKey]);

  const currentCard = sessionQueue[0] ?? null;

  const intervals = useMemo(
    () => (currentCard ? previewNextIntervals(currentCard) : null),
    [currentCard]
  );

  const handleRate = useCallback(
    async (quality: ReviewQuality) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      try {
        const outcome = evaluateFlashcardReview(currentCard, quality);
        const updatedCard: Flashcard = {
          ...currentCard,
          ...outcome,
        };
        await saveFlashcard(updatedCard);

        setSessionQueue((prev) => {
          const rest = prev.slice(1);
          if (quality === 1) {
            // Reencolar al final de la sesión para volver a salir hoy
            return [...rest, updatedCard];
          }
          return rest;
        });

        if (quality === 1) {
          setAgainCount((n) => n + 1);
        } else {
          setReviewedCount((n) => n + 1);
        }
        setIsFlipped(false);
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting]
  );

  // Atajos de teclado: Espacio para girar, 1-4 para calificar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!currentCard) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleRate(Number(e.key) as ReviewQuality);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, isFlipped, handleRate]);

  if (!currentCard) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 sm:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold tracking-tight">
            {reviewedCount > 0
              ? '¡Sesión de repaso completada!'
              : '¡No tienes tarjetas pendientes hoy!'}
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {reviewedCount > 0
              ? `Has consolidado ${reviewedCount} ${
                  reviewedCount === 1 ? 'tarjeta' : 'tarjetas'
                }${againCount > 0 ? ` (${againCount} repeticiones de refuerzo)` : ''}.`
              : allFilteredCards.length > 0
              ? `Todas tus ${allFilteredCards.length} tarjetas en este filtro están programadas para días futuros.`
              : 'Aún no hay flashcards en esta asignatura. Puedes crearlas manualmente o generarlas con Gemini desde el Editor de Tema.'}
          </p>
        </div>

        {allFilteredCards.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPracticeAllMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Repasar todo el mazo ({allFilteredCards.length})</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToQuiz}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hacer Test Rápido</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  const subject = subjectsById.get(currentCard.subjectId);
  const topic = topicsById.get(currentCard.topicId);
  const totalInSession = reviewedCount + sessionQueue.length;
  const progressPercent =
    totalInSession > 0 ? Math.round((reviewedCount / totalInSession) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Barra de progreso de sesión */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2 min-w-0">
            {subject && (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: subject.color }}
              />
            )}
            <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
              {subject?.name ?? 'Asignatura'}
            </span>
            {topic && (
              <span className="hidden sm:inline text-zinc-400 truncate">
                · {topic.title}
              </span>
            )}
          </div>
          <span className="font-mono tabular-nums shrink-0">
            {reviewedCount} / {totalInSession} ({sessionQueue.length} restantes)
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-blue-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Tarjeta interactiva con giro 3D */}
      <div
        className="relative cursor-pointer select-none"
        style={{ perspective: '1200px' }}
        onClick={() => setIsFlipped((prev) => !prev)}
      >
        <div
          className="relative w-full transition-transform duration-500"
          style={{
            transformStyle: 'preserve-3d',
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          {/* Cara Frontal (Pregunta) */}
          <div
            className={`w-full min-h-[300px] sm:min-h-[340px] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-6 sm:p-8 flex flex-col justify-between shadow-sm ${
              isFlipped ? 'pointer-events-none' : ''
            }`}
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
              <span>Pregunta</span>
              <span className="font-mono">
                Repeticiones: {currentCard.repetitions} · EF {currentCard.easeFactor.toFixed(2)}
              </span>
            </div>

            <div className="my-6 flex-1 flex items-center justify-center text-center">
              <div className="w-full text-left sm:text-center">
                <MathMarkdown content={currentCard.front} />
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs text-zinc-400 dark:text-zinc-500 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
              <RotateCw className="w-3.5 h-3.5" />
              <span>Pulsa la tarjeta o Espacio para girar y ver la respuesta</span>
            </div>
          </div>

          {/* Cara Trasera (Respuesta) */}
          <div
            className={`absolute inset-0 w-full min-h-[300px] sm:min-h-[340px] rounded-2xl border border-blue-500/40 bg-white dark:bg-[#18181B] p-6 sm:p-8 flex flex-col justify-between shadow-sm overflow-y-auto ${
              !isFlipped ? 'pointer-events-none' : ''
            }`}
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-blue-500 font-semibold">
              <span>Respuesta</span>
              <span className="text-zinc-400 font-normal normal-case">
                Pulsa para volver a la pregunta
              </span>
            </div>

            <div className="my-5 flex-1 flex items-center">
              <div className="w-full">
                <MathMarkdown content={currentCard.back} />
              </div>
            </div>

            <div className="text-[11px] text-center text-zinc-400 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
              Evalúa cuánto te ha costado recordarla abajo (teclas 1–4)
            </div>
          </div>
        </div>
      </div>

      {/* Botones SM-2 */}
      {isFlipped && intervals ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {RATING_BUTTONS.map((btn) => (
            <button
              key={btn.quality}
              type="button"
              disabled={submitting}
              onClick={() => void handleRate(btn.quality)}
              className={`flex flex-col items-center justify-center py-3 px-3 rounded-xl border transition-colors disabled:opacity-50 ${btn.colorClass}`}
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="hidden sm:inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-mono bg-black/10 dark:bg-white/10">
                  {btn.shortcut}
                </span>
                <span>{btn.label}</span>
              </div>
              <span className="text-[11px] opacity-80 mt-0.5 font-mono">
                {intervals[btn.quality]}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setIsFlipped(true)}
            className="w-full sm:w-auto px-8 py-3 rounded-xl text-sm font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
          >
            Mostrar respuesta
          </button>
        </div>
      )}

      {/* Ayuda discreta de atajos en escritorio */}
      <div className="hidden sm:flex items-center justify-center gap-3 text-[11px] text-zinc-400 dark:text-zinc-500">
        <Keyboard className="w-3.5 h-3.5" />
        <span>Atajos:</span>
        <kbd className="px-1.5 py-0.5 rounded border border-[#E4E4E7] dark:border-[#27272A] font-mono">
          Espacio
        </kbd>
        <span>girar ·</span>
        <kbd className="px-1.5 py-0.5 rounded border border-[#E4E4E7] dark:border-[#27272A] font-mono">
          1–4
        </kbd>
        <span>calificar SM-2</span>
      </div>
    </div>
  );
};
