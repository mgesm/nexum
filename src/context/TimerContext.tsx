import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { saveStudySession } from '../db/database';
import type { StudyMode, Subject, UserConfig } from '../types/study';

const STORAGE_KEY = 'nexum_timer_state_v1';

export type TimerPhase = 'work' | 'break';

interface PersistedTimerState {
  mode: StudyMode;
  phase: TimerPhase;
  isRunning: boolean;
  subjectId: string;
  topicId: string;
  remainingSeconds: number;
  elapsedSeconds: number;
  targetEndAtMs: number | null;
  stopwatchBaseMs: number | null;
  sessionStartedIso: string | null;
  soundEnabled: boolean;
}

export interface TimerContextValue {
  mode: StudyMode;
  phase: TimerPhase;
  isRunning: boolean;
  subjectId: string;
  topicId: string;
  displaySeconds: number;
  totalPhaseSeconds: number;
  progressPercent: number;
  soundEnabled: boolean;
  zenModeOpen: boolean;
  lastNotice: string | null;
  workMinutesForMode: (mode: StudyMode) => number;
  breakMinutesForMode: (mode: StudyMode) => number;
  setMode: (mode: StudyMode) => void;
  setSubjectId: (subjectId: string) => void;
  setTopicId: (topicId: string) => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  skipBreak: () => void;
  finishStopwatchAndSave: () => Promise<void>;
  toggleSound: () => void;
  setZenModeOpen: (open: boolean) => void;
  clearNotice: () => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Aviso sonoro suave sintetizado con Web Audio API (sin archivos externos, 100% offline).
 */
export function playSoftChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // Acorde C5 - E5 - G5 suave

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.9);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.95);
    });

    window.setTimeout(() => {
      void ctx.close();
    }, 1800);
  } catch {
    // Silencioso si el navegador restringe audio sin interacción previa
  }
}

interface TimerProviderProps {
  subjects: Subject[];
  userConfig: UserConfig;
  children: React.ReactNode;
}

export const TimerProvider: React.FC<TimerProviderProps> = ({
  subjects,
  userConfig,
  children,
}) => {
  const workMinutesForMode = useCallback(
    (mode: StudyMode): number => {
      if (mode === 'pomodoro_25') return 25;
      if (mode === 'block_50') return Math.max(1, userConfig.pomodoroWorkMin || 50);
      return 0;
    },
    [userConfig.pomodoroWorkMin]
  );

  const breakMinutesForMode = useCallback(
    (mode: StudyMode): number => {
      if (mode === 'pomodoro_25') return 5;
      if (mode === 'block_50') return Math.max(1, userConfig.pomodoroBreakMin || 10);
      return 0;
    },
    [userConfig.pomodoroBreakMin]
  );

  const [state, setState] = useState<PersistedTimerState>(() => {
    const defaultWorkSec = Math.max(1, userConfig.pomodoroWorkMin || 50) * 60;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
        if (parsed && parsed.mode) {
          return {
            mode: parsed.mode,
            phase: parsed.phase === 'break' ? 'break' : 'work',
            isRunning: Boolean(parsed.isRunning),
            subjectId: parsed.subjectId ?? '',
            topicId: parsed.topicId ?? '',
            remainingSeconds:
              typeof parsed.remainingSeconds === 'number'
                ? parsed.remainingSeconds
                : defaultWorkSec,
            elapsedSeconds:
              typeof parsed.elapsedSeconds === 'number' ? parsed.elapsedSeconds : 0,
            targetEndAtMs: parsed.targetEndAtMs ?? null,
            stopwatchBaseMs: parsed.stopwatchBaseMs ?? null,
            sessionStartedIso: parsed.sessionStartedIso ?? null,
            soundEnabled: parsed.soundEnabled ?? true,
          };
        }
      }
    } catch {
      // ignore corrupted storage
    }

    return {
      mode: 'block_50',
      phase: 'work',
      isRunning: false,
      subjectId: '',
      topicId: '',
      remainingSeconds: defaultWorkSec,
      elapsedSeconds: 0,
      targetEndAtMs: null,
      stopwatchBaseMs: null,
      sessionStartedIso: null,
      soundEnabled: true,
    };
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [zenModeOpen, setZenModeOpen] = useState(false);
  const [lastNotice, setLastNotice] = useState<string | null>(null);
  const completingRef = useRef(false);

  // Asegurar que siempre haya una asignatura seleccionada si existen asignaturas
  useEffect(() => {
    if (subjects.length === 0) return;
    if (!state.subjectId || !subjects.some((s) => s.id === state.subjectId)) {
      setState((prev) => ({ ...prev, subjectId: subjects[0].id, topicId: '' }));
    }
  }, [subjects, state.subjectId]);

  // Persistir estado en localStorage en cada cambio estructural
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  // Tick real basado en reloj del sistema para evitar deriva al navegar o bloquear pantalla
  useEffect(() => {
    if (!state.isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [state.isRunning]);

  const showNotice = useCallback((msg: string) => {
    setLastNotice(msg);
    window.setTimeout(() => {
      setLastNotice((curr) => (curr === msg ? null : curr));
    }, 6000);
  }, []);

  const displaySeconds = useMemo(() => {
    if (state.mode === 'stopwatch') {
      if (state.isRunning && state.stopwatchBaseMs !== null) {
        return Math.max(0, Math.floor((nowMs - state.stopwatchBaseMs) / 1000));
      }
      return state.elapsedSeconds;
    }

    if (state.isRunning && state.targetEndAtMs !== null) {
      return Math.max(0, Math.ceil((state.targetEndAtMs - nowMs) / 1000));
    }
    return state.remainingSeconds;
  }, [state, nowMs]);

  // Detectar finalización de bloque en modos cuenta atrás
  useEffect(() => {
    if (!state.isRunning || state.mode === 'stopwatch') return;
    if (state.targetEndAtMs === null || nowMs < state.targetEndAtMs) return;
    if (completingRef.current) return;

    completingRef.current = true;
    const completedPhase = state.phase;
    const completedMode = state.mode;
    const workMins = workMinutesForMode(completedMode);
    const breakMins = breakMinutesForMode(completedMode);

    if (state.soundEnabled) {
      playSoftChime();
    }

    if (completedPhase === 'work') {
      const targetSubjectId = state.subjectId || subjects[0]?.id;
      const completedIso = new Date().toISOString();
      const startedIso =
        state.sessionStartedIso ??
        new Date(Date.now() - workMins * 60_000).toISOString();

      if (targetSubjectId) {
        void saveStudySession({
          id: crypto.randomUUID(),
          subjectId: targetSubjectId,
          topicId: state.topicId || undefined,
          durationMinutes: workMins,
          mode: completedMode,
          startedAt: startedIso,
          completedAt: completedIso,
          deletedAt: null,
        });
      }

      setState((prev) => ({
        ...prev,
        phase: 'break',
        isRunning: false,
        remainingSeconds: breakMins * 60,
        targetEndAtMs: null,
        sessionStartedIso: null,
      }));
      showNotice(
        `¡Bloque de ${workMins} min completado y guardado! Descanso de ${breakMins} min listo.`
      );
    } else {
      setState((prev) => ({
        ...prev,
        phase: 'work',
        isRunning: false,
        remainingSeconds: workMins * 60,
        targetEndAtMs: null,
        sessionStartedIso: null,
      }));
      showNotice('Descanso finalizado. Listo para el siguiente bloque de estudio.');
    }

    window.setTimeout(() => {
      completingRef.current = false;
    }, 300);
  }, [
    nowMs,
    state,
    subjects,
    workMinutesForMode,
    breakMinutesForMode,
    showNotice,
  ]);

  // Reflejar el tiempo activo en el título de la pestaña del navegador
  useEffect(() => {
    if (state.isRunning) {
      const label = state.phase === 'break' ? 'Descanso' : 'Foco';
      document.title = `${formatTimerClock(displaySeconds)} · ${label} — Nexum`;
    } else {
      document.title = 'Nexum — Dashboard de Estudio ADE';
    }
  }, [state.isRunning, state.phase, displaySeconds]);

  const setMode = useCallback(
    (nextMode: StudyMode) => {
      const workSec = workMinutesForMode(nextMode) * 60;
      setState((prev) => ({
        ...prev,
        mode: nextMode,
        phase: 'work',
        isRunning: false,
        remainingSeconds: workSec,
        elapsedSeconds: 0,
        targetEndAtMs: null,
        stopwatchBaseMs: null,
        sessionStartedIso: null,
      }));
    },
    [workMinutesForMode]
  );

  const setSubjectId = useCallback((subjectId: string) => {
    setState((prev) => ({ ...prev, subjectId, topicId: '' }));
  }, []);

  const setTopicId = useCallback((topicId: string) => {
    setState((prev) => ({ ...prev, topicId }));
  }, []);

  const start = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      if (prev.isRunning) return prev;
      if (prev.mode === 'stopwatch') {
        return {
          ...prev,
          isRunning: true,
          stopwatchBaseMs: now - prev.elapsedSeconds * 1000,
          sessionStartedIso: prev.sessionStartedIso ?? new Date(now).toISOString(),
        };
      }
      const secs =
        prev.remainingSeconds > 0
          ? prev.remainingSeconds
          : (prev.phase === 'break'
              ? breakMinutesForMode(prev.mode)
              : workMinutesForMode(prev.mode)) * 60;
      return {
        ...prev,
        isRunning: true,
        remainingSeconds: secs,
        targetEndAtMs: now + secs * 1000,
        sessionStartedIso:
          prev.phase === 'work'
            ? prev.sessionStartedIso ?? new Date(now).toISOString()
            : prev.sessionStartedIso,
      };
    });
  }, [breakMinutesForMode, workMinutesForMode]);

  const pause = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      if (!prev.isRunning) return prev;
      if (prev.mode === 'stopwatch') {
        const elapsed =
          prev.stopwatchBaseMs !== null
            ? Math.max(0, Math.floor((now - prev.stopwatchBaseMs) / 1000))
            : prev.elapsedSeconds;
        return {
          ...prev,
          isRunning: false,
          elapsedSeconds: elapsed,
          stopwatchBaseMs: null,
        };
      }
      const remaining =
        prev.targetEndAtMs !== null
          ? Math.max(0, Math.ceil((prev.targetEndAtMs - now) / 1000))
          : prev.remainingSeconds;
      return {
        ...prev,
        isRunning: false,
        remainingSeconds: remaining,
        targetEndAtMs: null,
      };
    });
  }, []);

  const toggle = useCallback(() => {
    if (state.isRunning) {
      pause();
    } else {
      start();
    }
  }, [state.isRunning, pause, start]);

  const reset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isRunning: false,
      remainingSeconds:
        prev.mode === 'stopwatch'
          ? 0
          : (prev.phase === 'break'
              ? breakMinutesForMode(prev.mode)
              : workMinutesForMode(prev.mode)) * 60,
      elapsedSeconds: 0,
      targetEndAtMs: null,
      stopwatchBaseMs: null,
      sessionStartedIso: null,
    }));
  }, [breakMinutesForMode, workMinutesForMode]);

  const skipBreak = useCallback(() => {
    setState((prev) => ({
      ...prev,
      phase: 'work',
      isRunning: false,
      remainingSeconds: workMinutesForMode(prev.mode) * 60,
      targetEndAtMs: null,
      sessionStartedIso: null,
    }));
  }, [workMinutesForMode]);

  const finishStopwatchAndSave = useCallback(async () => {
    const now = Date.now();
    const totalSec =
      state.mode === 'stopwatch' && state.isRunning && state.stopwatchBaseMs !== null
        ? Math.max(0, Math.floor((now - state.stopwatchBaseMs) / 1000))
        : state.elapsedSeconds;

    const mins = Math.round(totalSec / 60);
    const targetSubjectId = state.subjectId || subjects[0]?.id;

    if (mins < 1 || !targetSubjectId) {
      showNotice('Estudia al menos 1 minuto para registrar una sesión libre.');
      return;
    }

    await saveStudySession({
      id: crypto.randomUUID(),
      subjectId: targetSubjectId,
      topicId: state.topicId || undefined,
      durationMinutes: mins,
      mode: 'stopwatch',
      startedAt: state.sessionStartedIso ?? new Date(now - totalSec * 1000).toISOString(),
      completedAt: new Date(now).toISOString(),
      deletedAt: null,
    });

    if (state.soundEnabled) {
      playSoftChime();
    }

    setState((prev) => ({
      ...prev,
      isRunning: false,
      elapsedSeconds: 0,
      stopwatchBaseMs: null,
      sessionStartedIso: null,
    }));
    showNotice(`Sesión libre de ${mins} min registrada correctamente.`);
  }, [state, subjects, showNotice]);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const totalPhaseSeconds = useMemo(() => {
    if (state.mode === 'stopwatch') return 0;
    return (
      (state.phase === 'break'
        ? breakMinutesForMode(state.mode)
        : workMinutesForMode(state.mode)) * 60
    );
  }, [state.mode, state.phase, breakMinutesForMode, workMinutesForMode]);

  const progressPercent = useMemo(() => {
    if (state.mode === 'stopwatch' || totalPhaseSeconds <= 0) return 0;
    const elapsed = Math.max(0, totalPhaseSeconds - displaySeconds);
    return Math.min(100, Math.round((elapsed / totalPhaseSeconds) * 100));
  }, [state.mode, totalPhaseSeconds, displaySeconds]);

  const value: TimerContextValue = {
    mode: state.mode,
    phase: state.phase,
    isRunning: state.isRunning,
    subjectId: state.subjectId,
    topicId: state.topicId,
    displaySeconds,
    totalPhaseSeconds,
    progressPercent,
    soundEnabled: state.soundEnabled,
    zenModeOpen,
    lastNotice,
    workMinutesForMode,
    breakMinutesForMode,
    setMode,
    setSubjectId,
    setTopicId,
    start,
    pause,
    toggle,
    reset,
    skipBreak,
    finishStopwatchAndSave,
    toggleSound,
    setZenModeOpen,
    clearNotice: () => setLastNotice(null),
  };

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
};

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error('useTimer debe usarse dentro de <TimerProvider>.');
  }
  return ctx;
}
