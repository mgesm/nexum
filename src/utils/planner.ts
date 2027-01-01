import type { Flashcard, StudySession, Subject, Topic, TopicStatus } from '../types/study';

export const STATUS_WEIGHTS: Record<TopicStatus, number> = {
  not_started: 0,
  reading: 0.35,
  reviewing: 0.7,
  mastered: 1.0,
};

export const FORGETTING_THRESHOLD_DAYS = 7;

export interface SubjectUrgencySummary {
  subject: Subject;
  progressPercent: number;
  totalTopics: number;
  masteredTopics: number;
  pendingTopics: number;
  daysLeft: number; // < 0 si ya pasó, 0 si es hoy, > 0 si es futuro
  isPastExam: boolean;
  urgencyScore: number;
}

export interface PriorityTopicRecommendation {
  topic: Topic;
  subject: Subject;
  urgencyScore: number;
  daysLeft: number;
  isForgotten: boolean;
  daysSinceReview: number | null;
  reason: string;
}

export interface ForgettingAlert {
  topic: Topic;
  subject: Subject;
  daysSinceReview: number;
}

export interface DailyStudyPlan {
  subjectSummaries: SubjectUrgencySummary[];
  priorityTopics: PriorityTopicRecommendation[];
  forgettingAlerts: ForgettingAlert[];
  dueFlashcardsCount: number;
}

/**
 * Formatea una fecha local como YYYY-MM-DD sin desfases UTC.
 */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parsea YYYY-MM-DD a medianoche local.
 */
function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/**
 * Días naturales restantes hasta la fecha de examen (puede ser <= 0 si es hoy o pasado).
 */
export function getDaysUntilExam(examDate: string, now: Date = new Date()): number {
  const examDay = parseLocalDate(examDate);
  const today = startOfLocalDay(now);
  const diffMs = examDay.getTime() - today.getTime();
  return Math.round(diffMs / 86_400_000);
}

/**
 * Cálculo de progreso de asignatura según los pesos oficiales del PRD:
 * not_started = 0, reading = 0.35, reviewing = 0.7, mastered = 1.0
 */
export function calculateSubjectProgress(topics: Topic[]): number {
  if (topics.length === 0) return 0;
  const totalWeight = topics.reduce((acc, t) => acc + (STATUS_WEIGHTS[t.status] ?? 0), 0);
  return Math.round((totalWeight / topics.length) * 100);
}

/**
 * Días transcurridos desde el último repaso de un tema.
 */
export function getDaysSinceLastReview(topic: Topic, now: Date = new Date()): number | null {
  if (!topic.lastReviewedAt) return null;
  const reviewed = new Date(topic.lastReviewedAt);
  if (Number.isNaN(reviewed.getTime())) return null;
  const diffMs = now.getTime() - reviewed.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

/**
 * Alerta de Curva del Olvido:
 * Si el tema está en 'reading' o 'reviewing' y han pasado >= 7 días desde lastReviewedAt.
 */
export function isTopicForgotten(topic: Topic, now: Date = new Date()): boolean {
  if (topic.status !== 'reading' && topic.status !== 'reviewing') return false;
  const days = getDaysSinceLastReview(topic, now);
  return days !== null && days >= FORGETTING_THRESHOLD_DAYS;
}

/**
 * Índice de Urgencia del PRD para asignaturas con examen futuro (o hoy):
 * Urgencia = ((1 - Progreso/100) * TemasPendientes / max(1, diasRestantes)) * (1 + examWeightPercent/100)
 */
export function calculateSubjectUrgency(
  subject: Subject,
  subjectTopics: Topic[],
  now: Date = new Date()
): SubjectUrgencySummary {
  const totalTopics = subjectTopics.length;
  const masteredTopics = subjectTopics.filter((t) => t.status === 'mastered').length;
  const pendingTopics = totalTopics - masteredTopics;
  const progressPercent = calculateSubjectProgress(subjectTopics);
  const daysLeft = getDaysUntilExam(subject.examDate, now);
  const isPastExam = daysLeft < 0;

  let urgencyScore = 0;
  if (!isPastExam && pendingTopics > 0) {
    const d = Math.max(1, daysLeft);
    urgencyScore =
      (((1 - progressPercent / 100) * pendingTopics) / d) *
      (1 + subject.examWeightPercent / 100);
  }

  return {
    subject,
    progressPercent,
    totalTopics,
    masteredTopics,
    pendingTopics,
    daysLeft,
    isPastExam,
    urgencyScore,
  };
}

/**
 * Genera el plan diario completo:
 * - Resumen de asignaturas ordenadas por urgencia descendente
 * - Los 3 temas más prioritarios para estudiar hoy
 * - Alertas de curva del olvido ("Repasar pronto")
 * - Número de flashcards pendientes hoy
 */
export function getDailyStudyPlan(
  subjects: Subject[],
  topics: Topic[],
  flashcards: Flashcard[],
  now: Date = new Date()
): DailyStudyPlan {
  const topicsBySubject = new Map<string, Topic[]>();
  for (const t of topics) {
    const list = topicsBySubject.get(t.subjectId) ?? [];
    list.push(t);
    topicsBySubject.set(t.subjectId, list);
  }

  const subjectById = new Map<string, Subject>();
  for (const s of subjects) {
    subjectById.set(s.id, s);
  }

  const subjectSummaries = subjects
    .map((subject) =>
      calculateSubjectUrgency(subject, topicsBySubject.get(subject.id) ?? [], now)
    )
    .sort((a, b) => {
      if (a.isPastExam !== b.isPastExam) return a.isPastExam ? 1 : -1;
      if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
      return a.daysLeft - b.daysLeft;
    });

  // Alertas de curva del olvido en todas las asignaturas activas
  const forgettingAlerts: ForgettingAlert[] = [];
  for (const topic of topics) {
    const subject = subjectById.get(topic.subjectId);
    if (!subject) continue;
    if (isTopicForgotten(topic, now)) {
      const days = getDaysSinceLastReview(topic, now) ?? FORGETTING_THRESHOLD_DAYS;
      forgettingAlerts.push({ topic, subject, daysSinceReview: days });
    }
  }
  forgettingAlerts.sort((a, b) => b.daysSinceReview - a.daysSinceReview);

  // Recomendar hasta 3 temas prioritarios siguiendo el ranking de urgencia
  const priorityTopics: PriorityTopicRecommendation[] = [];
  const pickedTopicIds = new Set<string>();

  const topicInternalPriority = (t: Topic): number => {
    const forgotten = isTopicForgotten(t, now) ? 100 : 0;
    const statusBoost =
      t.status === 'reading' ? 30 : t.status === 'not_started' ? 20 : t.status === 'reviewing' ? 10 : 0;
    return forgotten + statusBoost - t.order * 0.01;
  };

  // Primera pasada: 1 tema prioritario por cada asignatura más urgente (diversificación inteligente)
  for (const summary of subjectSummaries) {
    if (priorityTopics.length >= 3) break;
    if (summary.isPastExam || summary.pendingTopics === 0) continue;

    const candidates = (topicsBySubject.get(summary.subject.id) ?? [])
      .filter((t) => t.status !== 'mastered' && !pickedTopicIds.has(t.id))
      .sort((a, b) => topicInternalPriority(b) - topicInternalPriority(a));

    const best = candidates[0];
    if (best) {
      pickedTopicIds.add(best.id);
      const forgotten = isTopicForgotten(best, now);
      const daysSince = getDaysSinceLastReview(best, now);
      priorityTopics.push({
        topic: best,
        subject: summary.subject,
        urgencyScore: summary.urgencyScore,
        daysLeft: summary.daysLeft,
        isForgotten: forgotten,
        daysSinceReview: daysSince,
        reason: forgotten
          ? `Curva del olvido (${daysSince}d sin repasar) · Examen en ${summary.daysLeft === 0 ? 'hoy' : `${summary.daysLeft}d`}`
          : best.status === 'not_started'
          ? `Sin empezar · Examen en ${summary.daysLeft === 0 ? 'hoy' : `${summary.daysLeft}d`} (${summary.subject.examWeightPercent}%)`
          : `Consolidar tema · Examen en ${summary.daysLeft === 0 ? 'hoy' : `${summary.daysLeft}d`}`,
      });
    }
  }

  // Segunda pasada: completar hasta 3 si quedan menos de 3 asignaturas con temas pendientes
  if (priorityTopics.length < 3) {
    for (const summary of subjectSummaries) {
      if (priorityTopics.length >= 3) break;
      if (summary.isPastExam || summary.pendingTopics === 0) continue;

      const remaining = (topicsBySubject.get(summary.subject.id) ?? [])
        .filter((t) => t.status !== 'mastered' && !pickedTopicIds.has(t.id))
        .sort((a, b) => topicInternalPriority(b) - topicInternalPriority(a));

      for (const candidate of remaining) {
        if (priorityTopics.length >= 3) break;
        pickedTopicIds.add(candidate.id);
        const forgotten = isTopicForgotten(candidate, now);
        const daysSince = getDaysSinceLastReview(candidate, now);
        priorityTopics.push({
          topic: candidate,
          subject: summary.subject,
          urgencyScore: summary.urgencyScore,
          daysLeft: summary.daysLeft,
          isForgotten: forgotten,
          daysSinceReview: daysSince,
          reason: forgotten
            ? `Curva del olvido (${daysSince}d sin repasar)`
            : `Siguiente tema prioritario · Examen en ${summary.daysLeft === 0 ? 'hoy' : `${summary.daysLeft}d`}`,
        });
      }
    }
  }

  const dueFlashcardsCount = countDueFlashcards(flashcards, now);

  return {
    subjectSummaries,
    priorityTopics,
    forgettingAlerts,
    dueFlashcardsCount,
  };
}

/**
 * Cuenta las flashcards cuya fecha de próximo repaso es hoy o anterior.
 */
export function countDueFlashcards(flashcards: Flashcard[], now: Date = new Date()): number {
  const todayStr = toLocalDateString(now);
  return flashcards.filter((card) => card.nextReviewDate <= todayStr).length;
}

/**
 * Minutos estudiados hoy (fecha local).
 */
export function getTodayStudiedMinutes(sessions: StudySession[], now: Date = new Date()): number {
  const todayStr = toLocalDateString(now);
  return sessions.reduce((sum, s) => {
    const completedDay = toLocalDateString(new Date(s.completedAt));
    return completedDay === todayStr ? sum + s.durationMinutes : sum;
  }, 0);
}

/**
 * Calcula la racha actual de días consecutivos con al menos una sesión registrada.
 * Si hoy aún no se ha estudiado pero ayer sí, mantiene la racha activa hasta que acabe el día.
 */
export function calculateStudyStreak(sessions: StudySession[], now: Date = new Date()): number {
  if (sessions.length === 0) return 0;

  const activeDays = new Set<string>();
  for (const s of sessions) {
    if (s.durationMinutes > 0) {
      activeDays.add(toLocalDateString(new Date(s.completedAt)));
    }
  }

  const cursor = startOfLocalDay(now);
  const todayStr = toLocalDateString(cursor);
  if (!activeDays.has(todayStr)) {
    // Comprobar si la racha viene viva desde ayer
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDays.has(toLocalDateString(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeDays.has(toLocalDateString(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Saludo contextual según la hora local del estudiante.
 */
export function getContextualGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 6 && hour < 13) return 'Buenos días';
  if (hour >= 13 && hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

export function formatRelativeReviewDate(isoDate: string | null, now: Date = new Date()): string {
  if (!isoDate) return 'Sin repasar';
  const days = getDaysSinceLastReview(
    { lastReviewedAt: isoDate } as Topic,
    now
  );
  if (days === null) return 'Sin repasar';
  if (days === 0) return 'Repasado hoy';
  if (days === 1) return 'Hace 1 día';
  return `Hace ${days} días`;
}
