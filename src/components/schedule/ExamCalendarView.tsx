import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import type { ExamCallKind, OfficialExamSlot } from '../../data/ucamExams2026';
import type { AppRoute, Subject } from '../../types/study';
import { toLocalDateString } from '../../utils/planner';

export type ExamCalendarGranularity = 'week' | 'month' | 'quarter' | 'year';

export interface CalendarExamItem {
  key: string;
  overrideKey: string;
  laureaCode: string;
  subjectName: string;
  taskTitle?: string;
  courseLabel: string;
  semester: 1 | 2;
  kind: ExamCallKind | 'custom' | 'task';
  kindLabel: string;
  slot: OfficialExamSlot;
  officialSlot?: OfficialExamSlot;
  isEdited?: boolean;
  daysLeft: number;
  linkedSubject?: Subject;
  externalUrl?: string | null;
  pointsPossible?: number | null;
}

interface ExamCalendarViewProps {
  exams: CalendarExamItem[];
  allExamsCount: number;
  isShowingOnlyUpcoming: boolean;
  onShowAllCourse: () => void;
  onNavigate: (route: AppRoute) => void;
  onUseExamForSubject: (exam: CalendarExamItem) => Promise<void> | void;
  onEditExam: (exam: CalendarExamItem) => void;
}

const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAY_MINI = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// Meses del curso académico 2026/27 (Oct 2026 – Jul 2027)
const ACADEMIC_YEAR_MONTHS: { year: number; month: number; shortLabel: string }[] = [
  { year: 2026, month: 9, shortLabel: 'Oct 26' },
  { year: 2026, month: 10, shortLabel: 'Nov 26' },
  { year: 2026, month: 11, shortLabel: 'Dic 26' },
  { year: 2027, month: 0, shortLabel: 'Ene 27' },
  { year: 2027, month: 1, shortLabel: 'Feb 27' },
  { year: 2027, month: 2, shortLabel: 'Mar 27' },
  { year: 2027, month: 3, shortLabel: 'Abr 27' },
  { year: 2027, month: 4, shortLabel: 'May 27' },
  { year: 2027, month: 5, shortLabel: 'Jun 27' },
  { year: 2027, month: 6, shortLabel: 'Jul 27' },
];

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getMonthGridDays(year: number, month: number): { dateStr: string; day: number; inMonth: boolean }[] {
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // 0 = Mon, 6 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: { dateStr: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const d = new Date(year, month, 1 - startOffset + i);
    cells.push({
      dateStr: toLocalDateString(d),
      day: d.getDate(),
      inMonth: d.getMonth() === month && d.getFullYear() === year,
    });
  }
  return cells;
}

function getKindColors(kind: CalendarExamItem['kind']) {
  if (kind === 'final') {
    return {
      pill: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25',
      dot: 'bg-blue-500',
      badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
    };
  }
  if (kind === 'parcial') {
    return {
      pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
      dot: 'bg-amber-500',
      badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    };
  }
  if (kind === 'recuperacion') {
    return {
      pill: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/25',
      dot: 'bg-purple-500',
      badge: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
    };
  }
  if (kind === 'task') {
    return {
      pill: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/30',
      dot: 'bg-cyan-500',
      badge: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    };
  }
  return {
    pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  };
}

function formatLongDate(dateStr: string): string {
  const d = parseDate(dateStr);
  return d.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatMonthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });
}

function shortStartHour(time: string): string {
  return time.split('-')[0]?.trim().slice(0, 5) || '';
}

export const ExamCalendarView: React.FC<ExamCalendarViewProps> = ({
  exams,
  allExamsCount,
  isShowingOnlyUpcoming,
  onShowAllCourse,
  onNavigate,
  onUseExamForSubject,
  onEditExam,
}) => {
  const todayStr = toLocalDateString(new Date());

  const [granularity, setGranularity] = useState<ExamCalendarGranularity>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => {
    const firstUpcoming = exams.find((e) => e.slot.date >= todayStr) ?? exams[0];
    return firstUpcoming ? parseDate(firstUpcoming.slot.date) : new Date();
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(() => {
    const firstUpcoming = exams.find((e) => e.slot.date >= todayStr) ?? exams[0];
    return firstUpcoming ? firstUpcoming.slot.date : todayStr;
  });

  // Agrupar exámenes por fecha YYYY-MM-DD
  const examsByDate = useMemo(() => {
    const map = new Map<string, CalendarExamItem[]>();
    for (const exam of exams) {
      const list = map.get(exam.slot.date);
      if (list) list.push(exam);
      else map.set(exam.slot.date, [exam]);
    }
    return map;
  }, [exams]);

  // Recuento por mes YYYY-MM para los saltos rápidos
  const examCountByMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const exam of exams) {
      const ym = exam.slot.date.slice(0, 7);
      map.set(ym, (map.get(ym) ?? 0) + 1);
    }
    return map;
  }, [exams]);

  // Si cambia el filtro de exámenes y la fecha actual ya no tiene exámenes en el periodo visible, saltar al primero del filtro
  useEffect(() => {
    if (exams.length === 0) return;
    if (selectedDate && examsByDate.has(selectedDate)) return;
    const nextTarget = exams.find((e) => e.slot.date >= todayStr) ?? exams[0];
    if (nextTarget) {
      setCursorDate(parseDate(nextTarget.slot.date));
      setSelectedDate(nextTarget.slot.date);
    }
  }, [exams, examsByDate, selectedDate, todayStr]);

  // Navegación anterior/siguiente según granularidad
  const shiftPeriod = (direction: -1 | 1) => {
    setCursorDate((prev) => {
      if (granularity === 'week') {
        return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
      }
      if (granularity === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
      }
      if (granularity === 'quarter') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction * 3, 1);
      }
      return new Date(prev.getFullYear() + direction, prev.getMonth(), 1);
    });
  };

  const jumpToDate = (dateStr: string, switchTo?: ExamCalendarGranularity) => {
    setCursorDate(parseDate(dateStr));
    setSelectedDate(dateStr);
    if (switchTo) setGranularity(switchTo);
  };

  const jumpToNearestExam = () => {
    const nearest = exams.find((e) => e.slot.date >= todayStr) ?? exams[0];
    if (nearest) {
      jumpToDate(nearest.slot.date);
    }
  };

  // Título del periodo activo
  const periodLabel = useMemo(() => {
    if (granularity === 'week') {
      const mon = getMonday(cursorDate);
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
      return `${mon.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
      })} – ${sun.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`;
    }
    if (granularity === 'month') {
      return formatMonthTitle(cursorDate.getFullYear(), cursorDate.getMonth());
    }
    if (granularity === 'quarter') {
      const start = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
      const end = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 2, 1);
      return `${start.toLocaleDateString('es-ES', {
        month: 'short',
        year: 'numeric',
      })} – ${end.toLocaleDateString('es-ES', {
        month: 'short',
        year: 'numeric',
      })}`;
    }
    return 'Curso Académico 2026 / 2027';
  }, [granularity, cursorDate]);

  // Días de la semana actual (vista semanal)
  const weekDays = useMemo(() => {
    const mon = getMonday(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      const dateStr = toLocalDateString(d);
      return {
        date: d,
        dateStr,
        weekday: WEEKDAY_SHORT[i],
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('es-ES', { month: 'short' }),
        isWeekend: i >= 5,
        isToday: dateStr === todayStr,
        items: examsByDate.get(dateStr) ?? [],
      };
    });
  }, [cursorDate, todayStr, examsByDate]);

  const weekExamsTotal = useMemo(
    () => weekDays.reduce((acc, d) => acc + d.items.length, 0),
    [weekDays]
  );

  // Días del mes actual (vista mensual)
  const monthDays = useMemo(
    () => getMonthGridDays(cursorDate.getFullYear(), cursorDate.getMonth()),
    [cursorDate]
  );

  // Meses del trimestre (vista trimestral: 3 meses consecutivos desde cursorDate)
  const quarterMonths = useMemo(() => {
    return [0, 1, 2].map((offset) => {
      const d = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + offset, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }, [cursorDate]);

  // Exámenes del día seleccionado (panel de detalle inferior)
  const selectedDayExams = useMemo(
    () => (selectedDate ? examsByDate.get(selectedDate) ?? [] : []),
    [selectedDate, examsByDate]
  );

  // Meses con al menos 1 examen (para saltos rápidos en barra superior)
  const activeExamMonths = useMemo(() => {
    const keys = [...examCountByMonth.keys()].sort();
    return keys.map((ym) => {
      const [y, m] = ym.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString('es-ES', {
        month: 'short',
      });
      const firstExamInMonth = exams.find((e) => e.slot.date.startsWith(ym));
      return {
        ym,
        year: y,
        month: m - 1,
        label: `${label.charAt(0).toUpperCase()}${label.slice(1).replace('.', '')}`,
        count: examCountByMonth.get(ym) ?? 0,
        firstDate: firstExamInMonth?.slot.date ?? `${ym}-01`,
      };
    });
  }, [examCountByMonth, exams]);

  // Renderizador reutilizable de mini-mes (usado en Trimestral y Curso 26/27)
  const renderMiniMonth = (year: number, month: number, compact: boolean) => {
    const cells = getMonthGridDays(year, month);
    const ym = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthCount = examCountByMonth.get(ym) ?? 0;

    return (
      <div
        key={ym}
        className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3 flex flex-col"
      >
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={() => {
              setCursorDate(new Date(year, month, 1));
              setGranularity('month');
            }}
            className="text-xs font-semibold capitalize hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            title="Abrir vista mensual de este mes"
          >
            {formatMonthTitle(year, month)}
          </button>
          {monthCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-400 tabular-nums">
              {monthCount}
            </span>
          )}
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
          {WEEKDAY_MINI.map((w, idx) => (
            <span
              key={`${ym}-w-${idx}`}
              className={`text-[10px] font-medium ${
                idx >= 5 ? 'text-zinc-400' : 'text-zinc-400/80'
              }`}
            >
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((cell) => {
            const items = cell.inMonth ? examsByDate.get(cell.dateStr) ?? [] : [];
            const hasExams = items.length > 0;
            const isSelected = selectedDate === cell.dateStr && cell.inMonth;
            const isToday = cell.dateStr === todayStr && cell.inMonth;

            // Determinar el tipo principal para colorear el día
            const hasFinal = items.some((e) => e.kind === 'final');
            const hasParcial = items.some((e) => e.kind === 'parcial');
            const hasRecup = items.some((e) => e.kind === 'recuperacion');
            const hasTask = items.some((e) => e.kind === 'task');

            let dayBg = '';
            if (hasExams) {
              if (hasFinal) {
                dayBg = 'bg-blue-500/20 text-blue-700 dark:text-blue-300 font-semibold';
              } else if (hasParcial) {
                dayBg = 'bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold';
              } else if (hasRecup) {
                dayBg = 'bg-purple-500/20 text-purple-700 dark:text-purple-300 font-semibold';
              } else if (hasTask) {
                dayBg = 'bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 font-semibold';
              } else {
                dayBg = 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold';
              }
            }

            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={!cell.inMonth}
                onClick={() => {
                  if (!cell.inMonth) return;
                  setSelectedDate(cell.dateStr);
                }}
                title={
                  hasExams
                    ? `${items.length} ${items.length === 1 ? 'examen' : 'exámenes'}: ${items
                        .map((i) => i.subjectName)
                        .join(', ')}`
                    : undefined
                }
                className={`relative flex flex-col items-center justify-center rounded-md transition-colors ${
                  compact ? 'h-7 text-[11px]' : 'h-8 text-xs'
                } ${
                  !cell.inMonth
                    ? 'opacity-20 cursor-default'
                    : isSelected
                    ? 'ring-2 ring-blue-500 bg-blue-500 text-white font-semibold'
                    : hasExams
                    ? `${dayBg} hover:brightness-95 dark:hover:brightness-110`
                    : isToday
                    ? 'ring-1 ring-blue-500/60 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="leading-none tabular-nums">{cell.day}</span>
                {hasExams && !isSelected && (
                  <span className="flex items-center gap-0.5 mt-0.5">
                    {items.slice(0, 3).map((item) => {
                      const dotColors = getKindColors(item.kind);
                      return (
                        <span
                          key={item.key}
                          className={`w-1 h-1 rounded-full ${
                            item.linkedSubject?.color ? '' : dotColors.dot
                          }`}
                          style={
                            item.linkedSubject?.color
                              ? { backgroundColor: item.linkedSubject.color }
                              : undefined
                          }
                        />
                      );
                    })}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Barra superior del calendario: Granularidad + Navegación */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Selector Semanal / Mensual / Trimestral / Curso 26/27 */}
          <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] self-start">
            {(
              [
                { id: 'week', label: 'Semanal' },
                { id: 'month', label: 'Mensual' },
                { id: 'quarter', label: 'Trimestral' },
                { id: 'year', label: 'Curso 26/27' },
              ] as { id: ExamCalendarGranularity; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setGranularity(mode.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  granularity === mode.id
                    ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-50 shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Controles de periodo */}
          <div className="flex flex-wrap items-center gap-2">
            {granularity !== 'year' && (
              <>
                <button
                  type="button"
                  onClick={() => shiftPeriod(-1)}
                  aria-label="Periodo anterior"
                  className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs sm:text-sm font-semibold capitalize min-w-[155px] text-center">
                  {periodLabel}
                </span>
                <button
                  type="button"
                  onClick={() => shiftPeriod(1)}
                  aria-label="Periodo siguiente"
                  className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            {granularity === 'year' && (
              <span className="text-xs sm:text-sm font-semibold px-2">
                {periodLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => jumpToDate(todayStr)}
              className="px-2.5 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Hoy
            </button>

            {exams.length > 0 && (
              <button
                type="button"
                onClick={jumpToNearestExam}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                <span>Próximo examen</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de saltos rápidos a meses con exámenes + leyenda */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 mr-1">Meses con exámenes:</span>
            {activeExamMonths.length === 0 ? (
              <span className="text-[11px] text-zinc-500">Ninguno en este filtro</span>
            ) : (
              activeExamMonths.map((m) => {
                const isCurrentMonth =
                  granularity === 'month' &&
                  cursorDate.getFullYear() === m.year &&
                  cursorDate.getMonth() === m.month;
                return (
                  <button
                    key={m.ym}
                    type="button"
                    onClick={() =>
                      jumpToDate(m.firstDate, granularity === 'year' ? 'month' : undefined)
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                      isCurrentMonth
                        ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>{m.label}</span>
                    <span className="text-[10px] font-mono text-zinc-400">{m.count}</span>
                  </button>
                );
              })
            )}

            {isShowingOnlyUpcoming && allExamsCount > exams.length && (
              <button
                type="button"
                onClick={onShowAllCourse}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline ml-1"
              >
                Ver también exámenes pasados ({allExamsCount})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Parcial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              Final
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-purple-500" />
              Recuperación
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-cyan-500" />
              Tarea Canvas
            </span>
          </div>
        </div>
      </div>

      {/* === VISTA MENSUAL === */}
      {granularity === 'month' && (
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B]">
            {WEEKDAY_SHORT.map((day, idx) => (
              <div
                key={day}
                className={`py-2 text-center text-[11px] font-semibold uppercase tracking-wider ${
                  idx >= 5 ? 'text-blue-600/80 dark:text-blue-400/80' : 'text-zinc-400'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {monthDays.map((cell) => {
              const items = examsByDate.get(cell.dateStr) ?? [];
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[68px] sm:min-h-[104px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors ${
                    !cell.inMonth
                      ? 'bg-zinc-50/70 dark:bg-zinc-950/40 text-zinc-400'
                      : isSelected
                      ? 'bg-blue-500/10 dark:bg-blue-500/15'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-mono tabular-nums ${
                        isToday
                          ? 'bg-blue-600 text-white font-semibold'
                          : isSelected
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold'
                          : cell.inMonth
                          ? 'text-zinc-700 dark:text-zinc-200 font-medium'
                          : 'text-zinc-400'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {items.length > 0 && (
                      <span className="text-[10px] font-mono font-semibold text-blue-600 dark:text-blue-400 sm:hidden">
                        {items.length}
                      </span>
                    )}
                  </div>

                  {/* Móvil: puntos de color */}
                  {items.length > 0 && (
                    <div className="flex sm:hidden flex-wrap gap-1 mt-0.5">
                      {items.slice(0, 4).map((item) => {
                        const colors = getKindColors(item.kind);
                        return (
                          <span
                            key={item.key}
                            className={`w-2 h-2 rounded-full ${colors.dot}`}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Desktop/Tablet: chips compactos (pinchar edita el examen) */}
                  <div className="hidden sm:flex flex-col gap-1 w-full overflow-hidden">
                    {items.slice(0, 3).map((item) => {
                      const colors = getKindColors(item.kind);
                      return (
                        <div
                          key={item.key}
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(cell.dateStr);
                            onEditExam(item);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              setSelectedDate(cell.dateStr);
                              onEditExam(item);
                            }
                          }}
                          className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight truncate flex items-center gap-1 hover:brightness-95 dark:hover:brightness-110 transition-all ${colors.pill}`}
                          title={`Pulsa para editar · ${item.subjectName} · ${item.kindLabel} · ${item.slot.time}${
                            item.slot.room ? ` · Aula ${item.slot.room}` : ''
                          }${item.isEdited ? ' (Editado)' : ''}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              item.linkedSubject?.color ? '' : colors.dot
                            }`}
                            style={
                              item.linkedSubject?.color
                                ? { backgroundColor: item.linkedSubject.color }
                                : undefined
                            }
                          />
                          <span className="font-mono opacity-80 shrink-0">
                            {shortStartHour(item.slot.time)}
                          </span>
                          <span className="truncate font-medium">
                            {item.taskTitle ?? item.subjectName}
                          </span>
                          {item.isEdited && (
                            <Pencil className="w-2.5 h-2.5 shrink-0 opacity-80 ml-auto" />
                          )}
                        </div>
                      );
                    })}
                    {items.length > 3 && (
                      <span className="text-[10px] font-medium text-zinc-500 pl-1">
                        +{items.length - 3} más
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* === VISTA SEMANAL === */}
      {granularity === 'week' && (
        <div className="space-y-3">
          {weekExamsTotal === 0 && exams.length > 0 && (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span>No hay exámenes programados en esta semana.</span>
              <button
                type="button"
                onClick={jumpToNearestExam}
                className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Ir a la semana del próximo examen →
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-2.5">
            {weekDays.map((day) => {
              const isSelected = selectedDate === day.dateStr;
              return (
                <div
                  key={day.dateStr}
                  onClick={() => setSelectedDate(day.dateStr)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedDate(day.dateStr);
                    }
                  }}
                  className={`rounded-xl border p-3 flex flex-col gap-2 min-h-[120px] lg:min-h-[260px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-blue-500 bg-blue-500/5 dark:bg-blue-500/10'
                      : day.isWeekend
                      ? 'border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141417]'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B]'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[#E4E4E7] dark:border-[#27272A] pb-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        day.isWeekend
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {day.weekday}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-mono tabular-nums ${
                        day.isToday
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-zinc-700 dark:text-zinc-200 font-semibold'
                      }`}
                    >
                      {day.dayNum} {day.monthShort}
                    </span>
                  </div>

                  {day.items.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-[11px] text-zinc-400/70">
                      Sin exámenes
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {day.items.map((item) => {
                        const colors = getKindColors(item.kind);
                        const isActive =
                          item.linkedSubject && item.linkedSubject.examDate === item.slot.date;
                        return (
                          <div
                            key={item.key}
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(day.dateStr);
                              onEditExam(item);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                setSelectedDate(day.dateStr);
                                onEditExam(item);
                              }
                            }}
                            title="Pulsa para editar fecha, hora o aula"
                            className={`rounded-lg border p-2 text-xs space-y-1 hover:brightness-95 dark:hover:brightness-110 transition-all cursor-pointer ${colors.pill}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[10px] font-semibold">
                                {item.slot.time}
                              </span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                {item.isEdited && <Pencil className="w-2.5 h-2.5 opacity-80" />}
                                {isActive && <Check className="w-3 h-3 text-emerald-500" />}
                              </span>
                            </div>
                            <p className="font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                              {item.taskTitle ?? item.subjectName}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] opacity-85">
                              <span>
                                {item.kind === 'task' ? item.subjectName : item.kindLabel}
                              </span>
                              {item.slot.room && <span>· {item.slot.room}</span>}
                            </div>
                            {item.slot.note && (
                              <p className="text-[10px] text-amber-700 dark:text-amber-300 truncate">
                                {item.slot.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === VISTA TRIMESTRAL (3 meses) === */}
      {granularity === 'quarter' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quarterMonths.map((m) => renderMiniMonth(m.year, m.month, false))}
        </div>
      )}

      {/* === VISTA CURSO 2026/27 (10 meses) === */}
      {granularity === 'year' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {ACADEMIC_YEAR_MONTHS.map((m) => renderMiniMonth(m.year, m.month, true))}
        </div>
      )}

      {/* Panel de detalle del día seleccionado */}
      {selectedDate && (
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
          <div className="px-4 py-3 bg-[#FAFAFA] dark:bg-[#09090B] border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-blue-500" />
              <h3 className="text-xs sm:text-sm font-semibold capitalize">
                {formatLongDate(selectedDate)}
              </h3>
            </div>
            <span className="text-xs text-zinc-500 font-mono">
              {selectedDayExams.length}{' '}
              {selectedDayExams.length === 1 ? 'evento' : 'eventos'}
            </span>
          </div>

          {selectedDayExams.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              No hay exámenes en este día dentro del filtro activo. Pulsa cualquier día resaltado en el calendario para ver sus detalles.
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {selectedDayExams.map((row) => {
                const colors = getKindColors(row.kind);
                const isActiveInPlanner =
                  row.linkedSubject && row.linkedSubject.examDate === row.slot.date;
                const isSoon = row.daysLeft >= 0 && row.daysLeft <= 15;

                return (
                  <div
                    key={row.key}
                    onClick={() => onEditExam(row)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onEditExam(row);
                      }
                    }}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                        style={{
                          backgroundColor: row.linkedSubject?.color ?? '#71717A',
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {row.taskTitle ? (
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {row.taskTitle}
                            </span>
                          ) : row.linkedSubject ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigate({
                                  page: 'subject',
                                  subjectId: row.linkedSubject!.id,
                                  tab: 'syllabus',
                                });
                              }}
                              className="text-sm font-semibold hover:text-blue-600 dark:hover:text-blue-400 text-left"
                            >
                              {row.subjectName}
                            </button>
                          ) : (
                            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                              {row.subjectName}
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${colors.badge}`}
                          >
                            {row.kindLabel}
                          </span>
                          {row.isEdited && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              Editado
                            </span>
                          )}
                          <span className="text-[11px] text-zinc-400">
                            {row.taskTitle ? row.subjectName : row.courseLabel}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1 font-mono text-zinc-700 dark:text-zinc-200">
                            <Clock className="w-3 h-3" />
                            {row.slot.time}
                          </span>
                          {row.slot.room && (
                            <span className="inline-flex items-center gap-1 font-mono text-zinc-600 dark:text-zinc-300">
                              <MapPin className="w-3 h-3 text-blue-500" />
                              Aula {row.slot.room}
                            </span>
                          )}
                        </div>

                        {row.slot.note && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                            <StickyNote className="w-3 h-3 shrink-0" />
                            <span>{row.slot.note}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-5 sm:pl-0">
                      <span
                        className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                          row.daysLeft < 0
                            ? 'text-zinc-400 bg-zinc-100 dark:bg-zinc-800/70'
                            : isSoon
                            ? 'text-red-600 dark:text-red-400 bg-red-500/10'
                            : 'text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800'
                        }`}
                      >
                        {row.daysLeft < 0
                          ? 'Pasado'
                          : row.daysLeft === 0
                          ? '¡Hoy!'
                          : `en ${row.daysLeft}d`}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditExam(row);
                        }}
                        title="Editar fecha, hora o aula"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar</span>
                      </button>

                      {row.kind === 'task' ? (
                        row.externalUrl ? (
                          <a
                            href={row.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15 transition-colors"
                          >
                            <span>Abrir en Canvas</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : null
                      ) : (
                        row.linkedSubject &&
                        (isActiveInPlanner ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <Check className="w-3 h-3" />
                            En planificador
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onUseExamForSubject(row);
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Usar en planificador
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
