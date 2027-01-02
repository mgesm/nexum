import React, { useEffect, useState } from 'react';
import { Calculator, Scale, Trash2, X } from 'lucide-react';
import { saveSubject, softDeleteSubject } from '../../db/database';
import type { Subject, SubjectType } from '../../types/study';
import { toLocalDateString } from '../../utils/planner';

const PRESET_COLORS = [
  '#3B82F6', // Azul Econometría
  '#8B5CF6', // Violeta Estadística
  '#F59E0B', // Ámbar Derecho
  '#10B981', // Esmeralda Finanzas
  '#EC4899', // Rosa Marketing
  '#06B6D4', // Cian Contabilidad
  '#EF4444', // Rojo Fiscal
  '#6366F1', // Índigo Dirección Estratégica
];

interface SubjectModalProps {
  isOpen: boolean;
  initialSubject?: Subject | null;
  onClose: () => void;
  onSaved?: (subject: Subject) => void;
  onDeleted?: (subjectId: string) => void;
}

function getDefaultExamDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return toLocalDateString(date);
}

export const SubjectModal: React.FC<SubjectModalProps> = ({
  isOpen,
  initialSubject,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const isEditing = Boolean(initialSubject);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<SubjectType>('quantitative');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [examDate, setExamDate] = useState(getDefaultExamDate);
  const [examWeightPercent, setExamWeightPercent] = useState(60);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialSubject) {
      setName(initialSubject.name);
      setCode(initialSubject.code ?? '');
      setType(initialSubject.type);
      setColor(initialSubject.color);
      setExamDate(initialSubject.examDate);
      setExamWeightPercent(initialSubject.examWeightPercent);
    } else {
      setName('');
      setCode('');
      setType('quantitative');
      setColor(PRESET_COLORS[0]);
      setExamDate(getDefaultExamDate());
      setExamWeightPercent(60);
    }
    setConfirmDelete(false);
    setError(null);
  }, [isOpen, initialSubject]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Introduce el nombre de la asignatura.');
      return;
    }
    if (!examDate) {
      setError('Selecciona la fecha del examen.');
      return;
    }

    const clampedWeight = Math.min(100, Math.max(0, Number(examWeightPercent) || 0));

    setSaving(true);
    try {
      const subject: Subject = {
        ...(initialSubject ?? {}),
        id: initialSubject?.id ?? crypto.randomUUID(),
        name: trimmedName,
        code: code.trim() || undefined,
        type,
        color,
        examDate,
        examWeightPercent: clampedWeight,
        createdAt: initialSubject?.createdAt ?? new Date().toISOString(),
        deletedAt: null,
      };
      await saveSubject(subject);
      onSaved?.(subject);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la asignatura.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialSubject) return;
    setSaving(true);
    try {
      await softDeleteSubject(initialSubject.id);
      onDeleted?.(initialSubject.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la asignatura.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
          <div>
            <h2 id="subject-modal-title" className="text-base font-semibold tracking-tight">
              {isEditing ? 'Editar asignatura' : 'Nueva asignatura'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Configura el perfil académico, la fecha y el peso del examen para el planificador.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="subj-name"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Nombre de la asignatura *
              </label>
              <input
                id="subj-name"
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Matemáticas Financieras"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="subj-code"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Código
              </label>
              <input
                id="subj-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ADE-305"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Perfil: Cuantitativa vs Teórica */}
          <div>
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
              Perfil de asignatura (adapta la IA y el formulario)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setType('quantitative')}
                className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors ${
                  type === 'quantitative'
                    ? 'border-blue-500 bg-blue-500/10 text-zinc-900 dark:text-zinc-50'
                    : 'border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-50 dark:hover:bg-zinc-800/50 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Calculator className="w-4 h-4 mt-0.5 text-blue-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold">Cuantitativa / Técnica</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Fórmulas LaTeX, econometría, estadística y formulario imprimible.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setType('theoretical')}
                className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors ${
                  type === 'theoretical'
                    ? 'border-amber-500 bg-amber-500/10 text-zinc-900 dark:text-zinc-50'
                    : 'border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-50 dark:hover:bg-zinc-800/50 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Scale className="w-4 h-4 mt-0.5 text-amber-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold">Teórica / Jurídica</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Esquemas jerárquicos, artículos de ley y tablas comparativas.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Color */}
          <div>
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
              Color identificativo
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Color ${hex}`}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#18181B] ring-zinc-900 dark:ring-white scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <label className="inline-flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-mono text-zinc-500 cursor-pointer">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                />
                <span>{color.toUpperCase()}</span>
              </label>
            </div>
          </div>

          {/* Fecha y peso del examen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="subj-exam-date"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Fecha del examen *
              </label>
              <input
                id="subj-exam-date"
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="subj-weight"
                  className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Peso del examen en nota final
                </label>
                <span className="text-xs font-mono font-semibold tabular-nums">
                  {examWeightPercent}%
                </span>
              </div>
              <input
                id="subj-weight"
                type="range"
                min={0}
                max={100}
                step={5}
                value={examWeightPercent}
                onChange={(e) => setExamWeightPercent(Number(e.target.value))}
                className="w-full accent-blue-500 cursor-pointer mt-1.5"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Footer acciones */}
          <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
            {isEditing ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Confirmar borrado
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-60 transition-colors"
              >
                {saving
                  ? 'Guardando...'
                  : isEditing
                  ? 'Guardar cambios'
                  : 'Crear asignatura'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
