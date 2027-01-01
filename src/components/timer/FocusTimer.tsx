import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Coffee,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimerClock, useTimer } from '../../context/TimerContext';
import type { StudyMode, Subject, Topic } from '../../types/study';

interface FocusTimerProps {
  subjects: Subject[];
  topics: Topic[];
}

export const FocusTimer: React.FC<FocusTimerProps> = ({ subjects, topics }) => {
  const timer = useTimer();

  const subjectTopics = useMemo(
    () =>
      topics
        .filter((t) => t.subjectId === timer.subjectId)
        .sort((a, b) => a.order - b.order),
    [topics, timer.subjectId]
  );

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === timer.subjectId),
    [subjects, timer.subjectId]
  );

  const modes: { id: StudyMode; label: string; sub: string }[] = [
    {
      id: 'block_50',
      label: `${timer.workMinutesForMode('block_50')} / ${timer.breakMinutesForMode('block_50')}`,
      sub: 'Deep Work',
    },
    { id: 'pomodoro_25', label: '25 / 5', sub: 'Pomodoro' },
    { id: 'stopwatch', label: 'Libre', sub: 'Cronómetro' },
  ];

  return (
    <section className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-5">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center">
            {timer.phase === 'break' ? (
              <Coffee className="w-4 h-4 text-emerald-500" />
            ) : (
              <Timer className="w-4 h-4" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              Temporizador Deep Work & Pomodoro
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {timer.phase === 'break'
                ? 'Fase de descanso activo'
                : 'Las sesiones completadas se registran automáticamente en tus estadísticas'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={timer.toggleSound}
            title={timer.soundEnabled ? 'Silenciar aviso al terminar' : 'Activar aviso sonoro'}
            aria-label={timer.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
            className="p-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {timer.soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => timer.setZenModeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Modo Zen</span>
          </button>
        </div>
      </div>

      {/* Selector de modo + asignatura + tema */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-5 grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => timer.setMode(m.id)}
              className={`py-2 px-2 rounded-lg text-center transition-colors ${
                timer.mode === m.id
                  ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <span className="block text-xs font-semibold font-mono">{m.label}</span>
              <span className="block text-[10px] opacity-75">{m.sub}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-4">
          <label
            htmlFor="focus-subject"
            className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1"
          >
            Asignatura
          </label>
          <select
            id="focus-subject"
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

        <div className="lg:col-span-3">
          <label
            htmlFor="focus-topic"
            className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1"
          >
            Tema (opcional)
          </label>
          <select
            id="focus-topic"
            value={timer.topicId}
            onChange={(e) => timer.setTopicId(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="">General de la asignatura</option>
            {subjectTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Reloj central + Barra de progreso */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-6 text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
          {activeSubject && (
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: activeSubject.color }}
            />
          )}
          <span>
            {timer.phase === 'break'
              ? 'Descanso'
              : activeSubject?.name ?? 'Sin asignatura'}
          </span>
          {timer.isRunning && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </div>

        <div className="text-5xl sm:text-6xl font-mono font-semibold tracking-tight tabular-nums">
          {formatTimerClock(timer.displaySeconds)}
        </div>

        {timer.mode !== 'stopwatch' && (
          <div className="max-w-md mx-auto h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                timer.phase === 'break' ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
              style={{ width: `${timer.progressPercent}%` }}
            />
          </div>
        )}

        {timer.lastNotice && (
          <div className="max-w-md mx-auto rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{timer.lastNotice}</span>
          </div>
        )}

        {/* Controles principales */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={timer.toggle}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
          >
            {timer.isRunning ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>
                  {timer.phase === 'break' ? 'Iniciar descanso' : 'Iniciar enfoque'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={timer.reset}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </button>

          {timer.phase === 'break' && (
            <button
              type="button"
              onClick={timer.skipBreak}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Saltar descanso</span>
            </button>
          )}

          {timer.mode === 'stopwatch' && timer.displaySeconds >= 60 && (
            <button
              type="button"
              onClick={() => void timer.finishStopwatchAndSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar sesión ({Math.round(timer.displaySeconds / 60)} min)</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
