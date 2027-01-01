import React, { useEffect, useMemo } from 'react';
import {
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimerClock, useTimer } from '../../context/TimerContext';
import type { Subject, Topic } from '../../types/study';

interface ZenModeOverlayProps {
  subjects: Subject[];
  topics: Topic[];
}

export const ZenModeOverlay: React.FC<ZenModeOverlayProps> = ({
  subjects,
  topics,
}) => {
  const timer = useTimer();

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === timer.subjectId),
    [subjects, timer.subjectId]
  );
  const activeTopic = useMemo(
    () => topics.find((t) => t.id === timer.topicId),
    [topics, timer.topicId]
  );

  useEffect(() => {
    if (!timer.zenModeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        timer.setZenModeOpen(false);
      } else if (e.code === 'Space') {
        e.preventDefault();
        timer.toggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [timer.zenModeOpen, timer.toggle, timer.setZenModeOpen]);

  if (!timer.zenModeOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#09090B] text-[#FAFAFA] flex flex-col justify-between p-6 sm:p-10 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Modo Zen"
    >
      {/* Cabecera minimalista */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {activeSubject && (
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: activeSubject.color }}
            />
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-200 truncate">
              {activeSubject?.name ?? 'Sesión de enfoque'}
            </p>
            {activeTopic && (
              <p className="text-xs text-zinc-500 truncate">{activeTopic.title}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={timer.toggleSound}
            aria-label="Sonido"
            className="p-2.5 rounded-xl border border-zinc-800 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors"
          >
            {timer.soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => timer.setZenModeOpen(false)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Salir (Esc)</span>
          </button>
        </div>
      </div>

      {/* Reloj central sin distracciones */}
      <div className="flex flex-col items-center justify-center text-center space-y-6">
        <span className="text-xs uppercase tracking-[0.2em] text-zinc-500 font-medium">
          {timer.phase === 'break'
            ? 'Descanso'
            : timer.mode === 'stopwatch'
            ? 'Sesión Libre'
            : 'Deep Work'}
        </span>

        <div className="text-7xl sm:text-9xl font-mono font-semibold tracking-tight tabular-nums text-white">
          {formatTimerClock(timer.displaySeconds)}
        </div>

        {timer.mode !== 'stopwatch' && (
          <div className="w-full max-w-md h-1 rounded-full bg-zinc-900 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${timer.progressPercent}%`,
                backgroundColor:
                  timer.phase === 'break'
                    ? '#10B981'
                    : activeSubject?.color ?? '#3B82F6',
              }}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
          <button
            type="button"
            onClick={timer.toggle}
            className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-2xl text-sm font-medium bg-white text-zinc-950 hover:bg-zinc-200 transition-colors"
          >
            {timer.isRunning ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Continuar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={timer.reset}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium border border-zinc-800 text-zinc-300 hover:bg-zinc-900 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reiniciar</span>
          </button>

          {timer.mode === 'stopwatch' && timer.displaySeconds >= 60 && (
            <button
              type="button"
              onClick={() => void timer.finishStopwatchAndSave()}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Guardar ({Math.round(timer.displaySeconds / 60)} min)</span>
            </button>
          )}
        </div>
      </div>

      {/* Pie discreto */}
      <div className="text-center text-xs text-zinc-600">
        Espacio para pausar/reanudar · Esc para volver al panel
      </div>
    </div>
  );
};
