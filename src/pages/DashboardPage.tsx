import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { saveStudySession } from '../db/database';
import type {
  AppRoute,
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
  getTodayStudiedMinutes,
} from '../utils/planner';

interface DashboardPageProps {
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  studySessions: StudySession[];
  userConfig: UserConfig;
  onNavigate: (route: AppRoute) => void;
  onCreateSubject: () => void;
  onEditSubject: (subject: Subject) => void;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
  onNavigate,
  onCreateSubject,
  onEditSubject,
}) => {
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

  // Widget de Temporizador Rápido (50/10 o 25/5; se enlazará a TimerContext global en Fase 4)
  const [quickMode, setQuickMode] = useState<'block_50' | 'pomodoro_25'>('block_50');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(50 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [sessionSavedBanner, setSessionSavedBanner] = useState<string | null>(null);
  const startedAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedSubjectId && plan.subjectSummaries.length > 0) {
      setSelectedSubjectId(plan.subjectSummaries[0].subject.id);
    }
  }, [plan.subjectSummaries, selectedSubjectId]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setTimerRunning(false);
          const durationMinutes = quickMode === 'block_50' ? 50 : 25;
          const targetSubjId = selectedSubjectId || subjects[0]?.id;
          if (targetSubjId) {
            const completedIso = new Date().toISOString();
            const startedIso =
              startedAtRef.current ??
              new Date(Date.now() - durationMinutes * 60_000).toISOString();
            void saveStudySession({
              id: crypto.randomUUID(),
              subjectId: targetSubjId,
              durationMinutes,
              mode: quickMode,
              startedAt: startedIso,
              completedAt: completedIso,
              deletedAt: null,
            });
            setSessionSavedBanner(`Bloque de ${durationMinutes} min registrado.`);
            window.setTimeout(() => setSessionSavedBanner(null), 4000);
          }
          startedAtRef.current = null;
          return quickMode === 'block_50' ? 50 * 60 : 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timerRunning, quickMode, selectedSubjectId, subjects]);

  const handleSelectQuickMode = (mode: 'block_50' | 'pomodoro_25') => {
    setTimerRunning(false);
    startedAtRef.current = null;
    setQuickMode(mode);
    setSecondsLeft(mode === 'block_50' ? 50 * 60 : 25 * 60);
  };

  const handleToggleQuickTimer = () => {
    if (!timerRunning && !startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
    }
    setTimerRunning((prev) => !prev);
  };

  const handleResetQuickTimer = () => {
    setTimerRunning(false);
    startedAtRef.current = null;
    setSecondsLeft(quickMode === 'block_50' ? 50 * 60 : 25 * 60);
  };

  const todayFormatted = now.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="space-y-8">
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
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Cuenta atrás de exámenes ({plan.subjectSummaries.length})
          </h2>
          <span className="text-xs text-zinc-400 dark:text-zinc-500">
            Ordenado por prioridad de examen
          </span>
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

              return (
                <div
                  key={subject.id}
                  className="group rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                >
                  {/* Acento superior de color */}
                  <div className="h-1 w-full" style={{ backgroundColor: subject.color }} />

                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-base truncate">{subject.name}</h3>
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
                        onClick={() => onEditSubject(subject)}
                        aria-label={`Editar ${subject.name}`}
                        title="Editar asignatura"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Cuenta atrás */}
                    <div className="mt-4 flex items-baseline justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{formatExamDateShort(subject.examDate)}</span>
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

                    {/* Acción principal */}
                    <div className="mt-5 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'subject',
                            subjectId: subject.id,
                            tab: 'syllabus',
                          })
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-900 dark:bg-zinc-800/90 dark:hover:bg-zinc-800 dark:text-zinc-100 transition-colors"
                      >
                        <span>Estudiar ahora</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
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
              onClick={() => onNavigate({ page: 'analytics' })}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              Modo Zen
            </button>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 flex flex-col justify-between gap-4">
            {/* Selector de bloque 50/10 vs 25/5 */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => handleSelectQuickMode('block_50')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  quickMode === 'block_50'
                    ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                50 / 10 Deep
              </button>
              <button
                type="button"
                onClick={() => handleSelectQuickMode('pomodoro_25')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  quickMode === 'pomodoro_25'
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
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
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
                {formatClock(secondsLeft)}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                {timerRunning ? 'Sesión en curso' : 'Listo para empezar'}
              </p>
            </div>

            {sessionSavedBanner && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400 text-center">
                {sessionSavedBanner}
              </div>
            )}

            {/* Controles */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={subjects.length === 0}
                onClick={handleToggleQuickTimer}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
              >
                {timerRunning ? (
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
                onClick={handleResetQuickTimer}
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
