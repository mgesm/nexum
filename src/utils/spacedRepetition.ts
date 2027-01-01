import type { Flashcard } from '../types/study';
import { toLocalDateString } from './planner';

export type ReviewQuality = 1 | 2 | 3 | 4;

export interface Sm2ReviewOutcome {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string;
}

function addLocalDays(base: Date, days: number): Date {
  const result = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Algoritmo SM-2 simplificado según la especificación del PRD (Sección 5.2):
 * q = 1 (Otra vez): intervalDays = 0, repetitions = 0
 * q = 2 (Difícil):  intervalDays = max(1, round(intervalDays * 1.2)), easeFactor = max(1.3, easeFactor - 0.15)
 * q = 3 (Bien):     rep 0 -> 2, rep 1 -> 4, si no -> round(intervalDays * easeFactor); repetitions++
 * q = 4 (Fácil):    rep 0 -> 4, si no -> round(intervalDays * easeFactor * 1.3); easeFactor += 0.1; repetitions++
 */
export function evaluateFlashcardReview(
  card: Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  quality: ReviewQuality,
  now: Date = new Date()
): Sm2ReviewOutcome {
  let easeFactor = card.easeFactor || 2.5;
  let intervalDays = card.intervalDays || 0;
  let repetitions = card.repetitions || 0;

  if (quality === 1) {
    intervalDays = 0;
    repetitions = 0;
  } else if (quality === 2) {
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    easeFactor = Math.max(1.3, Number((easeFactor - 0.15).toFixed(2)));
  } else if (quality === 3) {
    if (repetitions === 0) {
      intervalDays = 2;
    } else if (repetitions === 1) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  } else if (quality === 4) {
    if (repetitions === 0) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * 1.3));
    }
    easeFactor = Number((easeFactor + 0.1).toFixed(2));
    repetitions += 1;
  }

  const nextReviewDate = toLocalDateString(addLocalDays(now, intervalDays));

  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewDate,
  };
}

export function isFlashcardDue(card: Flashcard, now: Date = new Date()): boolean {
  return card.nextReviewDate <= toLocalDateString(now);
}

export function formatIntervalLabel(days: number): string {
  if (days <= 0) return 'Hoy';
  if (days === 1) return '1 día';
  if (days < 30) return `${days} días`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 mes' : `${months} meses`;
}

export function previewNextIntervals(
  card: Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  now: Date = new Date()
): Record<ReviewQuality, string> {
  return {
    1: formatIntervalLabel(evaluateFlashcardReview(card, 1, now).intervalDays),
    2: formatIntervalLabel(evaluateFlashcardReview(card, 2, now).intervalDays),
    3: formatIntervalLabel(evaluateFlashcardReview(card, 3, now).intervalDays),
    4: formatIntervalLabel(evaluateFlashcardReview(card, 4, now).intervalDays),
  };
}
