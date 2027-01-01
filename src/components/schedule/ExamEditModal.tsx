import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Clock,
  MapPin,
  RotateCcw,
  Save,
  StickyNote,
  X,
} from 'lucide-react';
import type { CalendarExamItem } from './ExamCalendarView';

interface ExamEditModalProps {
  exam: CalendarExamItem | null;
  onClose: () => void;
  onSave: (
    exam: CalendarExamItem,
    values: {
      date: string;
      time: string;
      room: string;
      note: string;
      syncToPlanner: boolean;
    }
  ) => Promise<void>;
  onRestoreOfficial: (exam: CalendarExamItem) => Promise<void>;
}

const TIME_PRESETS = ['09:00 - 11:00', '11:00 - 14:00', '16:00 - 19:00'];

export const ExamEditModal: React.FC<ExamEditModalProps> = ({
  exam,
  onClose,
  onSave,
  onRestoreOfficial,
}) => {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [room, setRoom] = useState('');
  const [note, setNote] = useState('');
  const [syncToPlanner, setSyncToPlanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!exam) return;
    setDate(exam.slot.date);
    setTime(exam.slot.time === 'Hora manual' ? '' : exam.slot.time);
    setRoom(exam.slot.room ?? '');
    setNote(exam.slot.note ?? '');
    const isCurrentlyInPlanner = Boolean(
      exam.kind !== 'task' &&
        exam.linkedSubject &&
        exam.linkedSubject.examDate === exam.slot.date
    );
    setSyncToPlanner(exam.kind === 'custom' || isCurrentlyInPlanner);
    setError(null);
  }, [exam]);

  useEffect(() => {
    if (!exam) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [exam, onClose]);

  if (!exam) return null;

  const isOfficial = exam.kind !== 'custom' && exam.kind !== 'task';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date.trim()) {
      setError('Selecciona una fecha válida para el examen.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(exam, {
        date: date.trim(),
        time: time.trim() || (isOfficial ? exam.officialSlot?.time || 'Sin hora' : 'Hora manual'),
        room: room.trim(),
        note: note.trim(),
        syncToPlanner,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    setError(null);
    try {
      await onRestoreOfficial(exam);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restaurar la fecha oficial.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight truncate">
                {exam.kind === 'task' ? 'Editar entrega Canvas' : 'Editar examen'}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  exam.kind === 'final'
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : exam.kind === 'parcial'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : exam.kind === 'recuperacion'
                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                    : exam.kind === 'task'
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {exam.kindLabel}
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {exam.taskTitle ? `${exam.taskTitle} · ${exam.subjectName}` : `${exam.subjectName} · ${exam.courseLabel}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isOfficial && exam.officialSlot && (
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                Dato oficial UCAM 26/27:
              </span>{' '}
              <span className="font-mono">
                {exam.officialSlot.date} · {exam.officialSlot.time}
                {exam.officialSlot.room ? ` · Aula ${exam.officialSlot.room}` : ''}
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Fecha */}
          <div>
            <label
              htmlFor="exam-edit-date"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-blue-500" />
              <span>Fecha del examen</span>
            </label>
            <input
              id="exam-edit-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {/* Franja horaria */}
          <div>
            <label
              htmlFor="exam-edit-time"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-blue-500" />
              <span>Horario</span>
            </label>
            <input
              id="exam-edit-time"
              type="text"
              placeholder="Ej: 11:00 - 14:00"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {TIME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTime(preset)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono border transition-colors ${
                    time === preset
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Aula */}
          <div>
            <label
              htmlFor="exam-edit-room"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-500" />
              <span>Aula / Sede</span>
            </label>
            <input
              id="exam-edit-room"
              type="text"
              placeholder="Ej: P8_1_A02, Sede Madrid, Online..."
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {/* Nota de incidencia */}
          <div>
            <label
              htmlFor="exam-edit-note"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-500" />
              <span>Nota / Incidencia (opcional)</span>
            </label>
            <input
              id="exam-edit-note"
              type="text"
              placeholder="Ej: Cambio por coincidencia de horario / aviso del profesor"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {/* Sincronizar con planificador de la asignatura (solo para exámenes, nunca para tareas) */}
          {exam.linkedSubject && exam.kind !== 'task' && (
            <label className="flex items-start gap-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={syncToPlanner}
                disabled={exam.kind === 'custom'}
                onChange={(e) => setSyncToPlanner(e.target.checked)}
                className="mt-0.5 rounded accent-blue-600"
              />
              <div>
                <span className="font-medium text-zinc-800 dark:text-zinc-200 block">
                  Usar esta fecha en el planificador de {exam.linkedSubject.name}
                </span>
                <span className="text-[11px] text-zinc-500">
                  Actualiza también la cuenta atrás del Dashboard y las prioridades diarias.
                </span>
              </div>
            </label>
          )}

          {/* Botones */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <div>
              {exam.isEdited && exam.kind !== 'custom' && (
                <button
                  type="button"
                  disabled={restoring || saving}
                  onClick={() => void handleRestore()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {exam.kind === 'task' ? 'Restaurar Canvas' : 'Restaurar oficial'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || restoring}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
