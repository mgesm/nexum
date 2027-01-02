import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  GraduationCap,
  Layers,
  ListChecks,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { formatTimerClock, useTimer } from '../context/TimerContext';
import { findMatchingOfficialSlot } from '../data/ucamExams2026';
import type {
  AppRoute,
  CanvasAssignment,
  CanvasCredentialsStatus,
  Flashcard,
  StudySession,
  Subject,
  Topic,
  UserConfig,
} from '../types/study';
import {
  calculateStudyStreak,
  getContextualGreeting,
  getDailyStudyPlan,
  getDaysUntilExam,
  getTodayStudiedMinutes,
  toLocalDateString,
} from '../utils/planner';
import {
  fetchAllCanvasAssignments,
  getCachedAssignments,
  getTokenDaysRemaining,
} from '../utils/ucamClient';

interface DashboardPageProps {
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  studySessions: StudySession[];
  userConfig: UserConfig;
  canvasStatus: CanvasCredentialsStatus | null;
  onNavigate: (route: AppRoute) => void;
  onCreateSubject: () => void;
  onEditSubject: (subject: Subject) => void;
  onOpenUcamImporter: (tab?: 'catalog' | 'canvas') => void;
}

function formatExamDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  subjects,
  topics,
  flashcards,
  studySessions,
  userConfig,
  canvasStatus,
  onNavigate,
  onCreateSubject,
  onEditSubject,
  onOpenUcamImporter,
}) => {
  const tokenDaysLeft = getTokenDaysRemaining(canvasStatus?.expiresAt ?? null);
  const showCanvasRenewalBanner =
    Boolean(canvasStatus?.configured) && tokenDaysLeft !== null && tokenDaysLeft <= 5;
  const now = useMemo(() => new Date(), [subjects.length, topics.length, studySessions.length]);

  const plan = useMemo(
    () => getDailyStudyPlan(subjects, topics, flashcards, now),
    [subjects, topics, flashcards, now]
  );

  const streakDays = useMemo(() => calculateStudyStreak(studySessions, now), [studySessions, now]);
  const todayMinutes = useMemo(
    () => getTodayStudiedMinutes(studySessions, now),
    [studySessions, now]
  );
  const goalMinutes = Math.max(1, userConfig.dailyGoalMinutes || 180);
  const goalPercent = Math.min(100, Math.round((todayMinutes / goalMinutes) * 100));

  // Próximas entregas de Canvas (desde caché local + refresco silencioso)
  const [canvasAssignments, setCanvasAssignments] = useState<CanvasAssignment[]>(
    () => getCachedAssignments().assignments
  );

  const subjectByCanvasCourseId = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const s of subjects) {
      if (s.canvasCourseId) map.set(s.canvasCourseId, s);
    }
    return map;
  }, [subjects]);

  const linkedCanvasCourseIds = useMemo(
    () => [...subjectByCanvasCourseId.keys()],
    [subjectByCanvasCourseId]
  );

  useEffect(() => {
    if (!canvasStatus?.configured || linkedCanvasCourseIds.length === 0 || !navigator.onLine) {
      return;
    }
    let cancelled = false;
    void fetchAllCanvasAssignments(linkedCanvasCourseIds)
      .then((list) => {
        if (!cancelled) setCanvasAssignments(list);
      })
      .catch(() => {
        // silencioso en dashboard
      });
    return () => {
      cancelled = true;
    };
  }, [canvasStatus?.configured, linkedCanvasCourseIds.join(',')]);

  const upcomingCanvasTasks = useMemo(() => {
    const overrides = userConfig.examOverrides ?? {};
    return canvasAssignments
      .filter((a) => Boolean(a.dueAt && a.courseId && subjectByCanvasCourseId.has(a.courseId)))
      .map((a) => {
        const subject = subjectByCanvasCourseId.get(a.courseId!)!;
        const dueObj = new Date(a.dueAt!);
        const ov = overrides[`task:${a.id}`];
        const dateStr = ov?.date || toLocalDateString(dueObj);
        const timeStr =
          ov?.time ||
          dueObj.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const daysLeft = getDaysUntilExam(dateStr, now);
        return { assignment: a, subject, dateStr, timeStr, daysLeft };
      })
      .filter((item) => item.daysLeft >= 0 && item.daysLeft <= 21)
      .sort((a, b) => a.dateStr.localeCompare(b.dateStr))
      .slice(0, 5);
  }, [canvasAssignments, subjectByCanvasCourseId, userConfig.examOverrides, now]);

  // Widget de Temporizador Rápido conectado al TimerContext global persistente
  const timer = useTimer();

  const todayFormatted = now.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="space-y-8">
      {/* Banner proactivo de renovación del token de 30 días de Canvas */}
      {showCanvasRenewalBanner && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {tokenDaysLeft !== null && tokenDaysLeft <= 0
                ? 'Tu token de Canvas UCAM (30 días) ha caducado. Renuévalo para descargar nuevos PDFs o módulos.'
                : `Tu token de Canvas UCAM caduca en ${tokenDaysLeft} ${
                    tokenDaysLeft === 1 ? 'día' : 'días'
                  }.`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="https://canvas.ucam.edu/profile/settings"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-medium"
            >
              <span>Generar en Canvas</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'settings' })}
              className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 hover:bg-amber-500/15 font-medium"
            >
              Pegar en Ajustes
            </button>
          </div>
        </div>
      )}

      {/* 1. Cabecera: Saludo contextual + Racha + Objetivo Diario */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500 capitalize">
              {todayFormatted}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
              {getContextualGreeting(now)}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold tabular-nums"
              title="Días consecutivos estudiando"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>
                {streakDays} {streakDays === 1 ? 'día' : 'días'} en racha
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenUcamImporter(canvasStatus?.configured ? 'canvas' : 'catalog')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Importar UCAM</span>
            </button>

            <button
              type="button"
              onClick={onCreateSubject}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva asignatura</span>
            </button>
          </div>
        </div>

        {/* Barra de objetivo diario */}
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-500" />
              <span className="text-sm font-medium">Objetivo diario de estudio</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {todayMinutes} / {goalMinutes} min
              </span>
              <span className="text-zinc-400">({goalPercent}%)</span>
              {goalPercent >= 100 && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Cumplido
                </span>
              )}
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                goalPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
              style={{ width: `${goalPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* 2. Grid de Cuenta Atrás de Exámenes */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Cuenta atrás de exámenes ({plan.subjectSummaries.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'schedule' })}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>Horarios y Exámenes 2026/27</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {plan.subjectSummaries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Aún no tienes asignaturas registradas. Crea la primera para activar el planificador inteligente.
            </p>
            <button
              type="button"
              onClick={onCreateSubject}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crear asignatura</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plan.subjectSummaries.map((summary) => {
              const { subject, progressPercent, totalTopics, masteredTopics, daysLeft, isPastExam } =
                summary;

              const countdownLabel = isPastExam
                ? 'Finalizado'
                : daysLeft === 0
                ? '¡Hoy!'
                : daysLeft === 1
                ? '1 día'
                : `${daysLeft} días`;

              const urgentBadge = !isPastExam && daysLeft <= 7;
              const officialMatch = findMatchingOfficialSlot(subject, userConfig.examOverrides);

              return (
                <div
                  key={subject.id}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    onNavigate({
                      page: 'subject',
                      subjectId: subject.id,
                      tab: 'syllabus',
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate({
                        page: 'subject',
                        subjectId: subject.id,
                        tab: 'syllabus',
                      });
                    }
                  }}
                  className="group cursor-pointer rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-500 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
                >
                  {/* Acento superior de color */}
                  <div className="h-1 w-full" style={{ backgroundColor: subject.color }} />

                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-base truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {subject.name}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {subject.code && <span className="font-mono">{subject.code}</span>}
                          <span>·</span>
                          <span>
                            {subject.type === 'quantitative' ? 'Cuantitativa' : 'Teórica'}
                          </span>
                          <span>·</span>
                          <span>{subject.examWeightPercent}% nota</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditSubject(subject);
                        }}
                        aria-label={`Editar ${subject.name}`}
                        title="Editar asignatura"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Cuenta atrás */}
                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 min-w-0">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatExamDateShort(subject.examDate)}</span>
                        {officialMatch && (
                          <span className="text-[11px] font-mono text-zinc-400 truncate">
                            · {officialMatch.slot.time}
                            {officialMatch.slot.room ? ` · ${officialMatch.slot.room}` : ''}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-sm font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                          isPastExam
                            ? 'text-zinc-400 bg-zinc-100 dark:bg-zinc-800/70'
                            : urgentBadge
                            ? 'text-red-600 dark:text-red-400 bg-red-500/10'
                            : 'text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800'
                        }`}
                      >
                        {countdownLabel}
                      </span>
                    </div>

                    {/* Barra de dominio */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Dominio ({masteredTopics}/{totalTopics} temas)
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${progressPercent}%`,
                            backgroundColor: subject.color,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Sección "Qué estudiar hoy" + Widget Temporizador Rápido */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Qué estudiar hoy (2 columnas en desktop) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Qué estudiar hoy
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'flashcards' })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:border-blue-500/50 transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-blue-500" />
              <span className="tabular-nums">
                {plan.dueFlashcardsCount}{' '}
                {plan.dueFlashcardsCount === 1 ? 'flashcard pendiente' : 'flashcards pendientes'}
              </span>
            </button>
          </div>

          {/* Top 3 temas prioritarios */}
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {plan.priorityTopics.length === 0 ? (
              <div className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                ¡Todo al día! No tienes temas pendientes en asignaturas con exámenes próximos.
              </div>
            ) : (
              plan.priorityTopics.map((item, idx) => (
                <button
                  key={item.topic.id}
                  type="button"
                  onClick={() =>
                    onNavigate({
                      page: 'subject',
                      subjectId: item.subject.id,
                      tab: 'syllabus',
                      topicId: item.topic.id,
                    })
                  }
                  className="w-full text-left p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors flex items-start justify-between gap-4 first:rounded-t-xl last:rounded-b-xl"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 text-zinc-600 dark:text-zinc-300">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.subject.color }}
                        />
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          {item.subject.name}
                        </span>
                        {item.isForgotten && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                            Repasar pronto
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-1">
                        {item.topic.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {item.reason}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0 mt-1" />
                </button>
              ))
            )}
          </div>

          {/* Próximas entregas de Canvas */}
          {upcomingCanvasTasks.length > 0 && (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-cyan-700 dark:text-cyan-400">
                  <ListChecks className="w-4 h-4 shrink-0" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider">
                    Próximas entregas Canvas ({upcomingCanvasTasks.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'schedule' })}
                  className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
                >
                  Ver en calendario →
                </button>
              </div>
              <div className="space-y-1.5">
                {upcomingCanvasTasks.map(({ assignment, subject, dateStr, timeStr, daysLeft }) => (
                  <div
                    key={assignment.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/85 dark:bg-[#18181B]/85 border border-cyan-500/20"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: subject.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                          {assignment.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {subject.name} · {formatExamDateShort(dateStr)} · {timeStr}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                          daysLeft <= 3
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        {daysLeft === 0 ? '¡Hoy!' : `en ${daysLeft}d`}
                      </span>
                      {assignment.htmlUrl && (
                        <a
                          href={assignment.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Abrir tarea en Canvas"
                          className="p-1 rounded-md text-zinc-400 hover:text-cyan-600 dark:hover:text-cyan-300"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Alertas de Curva del Olvido */}
          {plan.forgettingAlerts.length > 0 && (
            <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider">
                  Alerta de Curva del Olvido ({plan.forgettingAlerts.length})
                </h3>
              </div>
              <div className="space-y-1.5">
                {plan.forgettingAlerts.map((alert) => (
                  <button
                    key={alert.topic.id}
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'subject',
                        subjectId: alert.subject.id,
                        tab: 'syllabus',
                        topicId: alert.topic.id,
                      })
                    }
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white/80 dark:bg-[#18181B]/80 border border-orange-500/20 hover:border-orange-500/40 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                        {alert.topic.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {alert.subject.name} · Hace {alert.daysSinceReview} días
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-orange-500/15 text-orange-600 dark:text-orange-400 shrink-0">
                      Repasar pronto
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Widget de Temporizador Rápido */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-zinc-500" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Temporizador rápido
              </h2>
            </div>
            <button
              type="button"
              onClick={() => timer.setZenModeOpen(true)}
              className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Modo Zen</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 flex flex-col justify-between gap-4">
            {/* Selector de bloque 50/10 vs 25/5 */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => timer.setMode('block_50')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  timer.mode === 'block_50'
                    ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {timer.workMinutesForMode('block_50')} / {timer.breakMinutesForMode('block_50')} Deep
              </button>
              <button
                type="button"
                onClick={() => timer.setMode('pomodoro_25')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  timer.mode === 'pomodoro_25'
                    ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                25 / 5 Sprint
              </button>
            </div>

            {/* Selector de asignatura */}
            <div>
              <label
                htmlFor="quick-timer-subject"
                className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Asignatura activa
              </label>
              <select
                id="quick-timer-subject"
                value={timer.subjectId}
                onChange={(e) => timer.setSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Reloj */}
            <div className="py-3 text-center">
              <div className="text-4xl font-mono font-semibold tracking-tight tabular-nums">
                {formatTimerClock(timer.displaySeconds)}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                {timer.isRunning
                  ? timer.phase === 'break'
                    ? 'Descanso en curso'
                    : 'Sesión activa · persiste al navegar'
                  : timer.phase === 'break'
                  ? 'Descanso listo'
                  : 'Listo para empezar'}
              </p>
            </div>

            {timer.lastNotice && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 text-center">
                {timer.lastNotice}
              </div>
            )}

            {/* Controles */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={subjects.length === 0}
                onClick={timer.toggle}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
              >
                {timer.isRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Iniciar bloque</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={timer.reset}
                aria-label="Reiniciar temporizador"
                title="Reiniciar"
                className="p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
