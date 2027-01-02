import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  List,
  ListChecks,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  StickyNote,
} from 'lucide-react';
import {
  ExamCalendarView,
  type CalendarExamItem,
} from '../components/schedule/ExamCalendarView';
import { ExamEditModal } from '../components/schedule/ExamEditModal';
import { UCAM_ADE_CATALOG } from '../data/ucamCatalog';
import {
  getCustomExamOverrideKey,
  getExamOverrideKey,
  getOfficialExamSchedule,
  resolveSubjectLaureaCode,
  UCAM_EXAMS_2026_27,
  UCAM_OFFICIAL_EXAM_PDFS,
  UCAM_OFFICIAL_SCHEDULE_LINKS,
  type ExamCallKind,
  type OfficialExamSlot,
} from '../data/ucamExams2026';
import {
  deleteExamOverride,
  saveSubject,
  upsertExamOverride,
} from '../db/database';
import type {
  AppRoute,
  CanvasAssignment,
  LaureaScheduleSession,
  Subject,
  UserConfig,
} from '../types/study';
import { getDaysUntilExam, toLocalDateString } from '../utils/planner';
import {
  applyOfficialExamDatesToSubjects,
  autoRelinkSubjectsWithCanvas,
  fetchAllCanvasAssignments,
  fetchLaureaWeeklySchedule,
  getCachedAssignments,
  UcamProxyError,
} from '../utils/ucamClient';

interface SchedulePageProps {
  subjects: Subject[];
  userConfig: UserConfig;
  onNavigate: (route: AppRoute) => void;
}

type ExamFilter =
  | 'upcoming'
  | 'all'
  | 'tasks'
  | 'final_1c'
  | 'parcial_2c'
  | 'final_2c'
  | 'recuperacion'
  | 'parcial_1c';

type ExamRowItem = CalendarExamItem;

function getMondayOfWeek(base: Date): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatExamDateFull(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimeRange(start: string, end: string): string {
  const s = start.includes(' ') ? start.split(' ')[1].slice(0, 5) : start.slice(11, 16);
  const e = end.includes(' ') ? end.split(' ')[1].slice(0, 5) : end.slice(11, 16);
  return s && e ? `${s} – ${e}` : s || '';
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  subjects,
  userConfig,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'exams' | 'timetable'>('exams');
  const [examViewMode, setExamViewMode] = useState<'list' | 'calendar'>('list');
  const [onlyMySubjects, setOnlyMySubjects] = useState(true);
  const [examFilter, setExamFilter] = useState<ExamFilter>('upcoming');
  const [syncingDates, setSyncingDates] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [editingExam, setEditingExam] = useState<ExamRowItem | null>(null);

  // Estado Tareas de Canvas (sincronizadas para las asignaturas vinculadas)
  const [canvasAssignments, setCanvasAssignments] = useState<CanvasAssignment[]>(
    () => getCachedAssignments().assignments
  );
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const autoRelinkDoneRef = useRef(false);

  const examOverrides = userConfig.examOverrides ?? {};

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

  const loadCanvasAssignments = async (showNotice = false) => {
    if (subjects.length === 0) return;
    setTasksLoading(true);
    setTasksError(null);
    try {
      let targetCourseIds = linkedCanvasCourseIds;
      let relinkedCount = 0;

      // Si faltan vínculos Canvas en alguna asignatura (una sola vez en carga automática o siempre al pulsar el botón)
      const hasUnlinkedSubjects = subjects.some((s) => !s.canvasCourseId);
      if (showNotice || (hasUnlinkedSubjects && !autoRelinkDoneRef.current)) {
        autoRelinkDoneRef.current = true;
        const relink = await autoRelinkSubjectsWithCanvas(subjects);
        relinkedCount = relink.relinkedCount;
        if (relink.linkedCourseIds.length > 0) {
          targetCourseIds = relink.linkedCourseIds;
        }
      }

      if (targetCourseIds.length === 0) {
        if (showNotice) {
          setBanner(
            'No se encontraron asignaturas vinculadas a cursos activos de Canvas.'
          );
          window.setTimeout(() => setBanner(null), 4500);
        }
        return;
      }

      const list = await fetchAllCanvasAssignments(targetCourseIds);
      setCanvasAssignments(list);
      if (showNotice || relinkedCount > 0) {
        const withDue = list.filter((a) => Boolean(a.dueAt)).length;
        const relinkSuffix =
          relinkedCount > 0
            ? ` (${relinkedCount} asignaturas re-vinculadas con Canvas)`
            : '';
        setBanner(
          `Tareas de Canvas sincronizadas: ${list.length} encontradas (${withDue} con fecha límite)${relinkSuffix}.`
        );
        window.setTimeout(() => setBanner(null), 5000);
      }
    } catch (err) {
      const isNoToken =
        err instanceof UcamProxyError && err.code === 'CANVAS_NOT_CONFIGURED';
      if (!isNoToken) {
        setTasksError(
          err instanceof Error
            ? err.message
            : 'No se pudieron actualizar las tareas de Canvas.'
        );
      }
    } finally {
      setTasksLoading(false);
    }
  };

  useEffect(() => {
    if (subjects.length > 0 && navigator.onLine) {
      void loadCanvasAssignments(false);
    }
  }, [subjects.length, linkedCanvasCourseIds.join(',')]);

  // Estado Horario Semanal Laurea
  const [weekStart, setWeekStart] = useState<string>(() =>
    toLocalDateString(getMondayOfWeek(new Date()))
  );
  const [courseFilter, setCourseFilter] = useState<'mine' | 1 | 2 | 3 | 4>('mine');
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<LaureaScheduleSession[]>([]);

  // Mapeo de asignaturas actuales del usuario por laureaCode
  const userSubjectByCode = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const s of subjects) {
      const code = resolveSubjectLaureaCode(s);
      if (code) map.set(code, s);
    }
    return map;
  }, [subjects]);

  const catalogByCode = useMemo(() => {
    const map = new Map(UCAM_ADE_CATALOG.map((e) => [e.laureaCode, e]));
    return map;
  }, []);

  // Construir filas de exámenes oficiales 2026/27
  const examRows = useMemo<ExamRowItem[]>(() => {
    const rows: ExamRowItem[] = [];
    const now = new Date();

    for (const sched of Object.values(UCAM_EXAMS_2026_27)) {
      const catalog = catalogByCode.get(sched.laureaCode);
      const linked = userSubjectByCode.get(sched.laureaCode);
      const name = linked?.name ?? catalog?.name ?? `Asignatura ${sched.laureaCode}`;
      const courseLabel = catalog?.course ?? `${sched.semester}C`;

      const pushSlot = (kind: ExamCallKind, officialSlot?: OfficialExamSlot) => {
        if (!officialSlot) return;
        const overrideKey = getExamOverrideKey(sched.laureaCode, kind);
        const override = examOverrides[overrideKey];
        const effectiveSlot: OfficialExamSlot = override
          ? {
              date: override.date || officialSlot.date,
              time: override.time || officialSlot.time,
              room: override.room !== undefined ? override.room || undefined : officialSlot.room,
              note: override.note || undefined,
            }
          : officialSlot;
        const kindLabel =
          kind === 'parcial'
            ? `Parcial ${sched.semester}C`
            : kind === 'final'
            ? `Final ${sched.semester}C`
            : 'Recuperación';
        rows.push({
          key: `${sched.laureaCode}-${kind}`,
          overrideKey,
          laureaCode: sched.laureaCode,
          subjectName: name,
          courseLabel,
          semester: sched.semester,
          kind,
          kindLabel,
          slot: effectiveSlot,
          officialSlot,
          isEdited: Boolean(override),
          daysLeft: getDaysUntilExam(effectiveSlot.date, now),
          linkedSubject: linked,
        });
      };

      pushSlot('parcial', sched.parcial);
      pushSlot('final', sched.final);
      pushSlot('recuperacion', sched.recuperacion);
    }

    // Incluir también asignaturas creadas manualmente sin código Laurea oficial
    for (const subj of subjects) {
      const code = resolveSubjectLaureaCode(subj);
      if (code && UCAM_EXAMS_2026_27[code]) continue;
      if (!subj.examDate) continue;
      const overrideKey = getCustomExamOverrideKey(subj.id);
      const override = examOverrides[overrideKey];
      const effectiveDate = subj.examDate;
      rows.push({
        key: `custom-${subj.id}`,
        overrideKey,
        laureaCode: '',
        subjectName: subj.name,
        courseLabel: subj.code || 'Manual',
        semester: 1,
        kind: 'custom',
        kindLabel: 'Personal',
        slot: {
          date: effectiveDate,
          time: override?.time || 'Hora manual',
          room: override?.room || undefined,
          note: override?.note || undefined,
        },
        isEdited: Boolean(override),
        daysLeft: getDaysUntilExam(effectiveDate, now),
        linkedSubject: subj,
      });
    }

    // Incluir tareas de Canvas con fecha límite (respetando ediciones en examOverrides)
    for (const asgn of canvasAssignments) {
      if (!asgn.dueAt || !asgn.courseId) continue;
      const linked = subjectByCanvasCourseId.get(asgn.courseId);
      if (!linked) continue;

      const dueDateObj = new Date(asgn.dueAt);
      if (Number.isNaN(dueDateObj.getTime())) continue;

      const officialDate = toLocalDateString(dueDateObj);
      const officialTime = dueDateObj.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const officialSlot: OfficialExamSlot = {
        date: officialDate,
        time: `Entrega ${officialTime}`,
      };
      const overrideKey = `task:${asgn.id}`;
      const override = examOverrides[overrideKey];
      const effectiveSlot: OfficialExamSlot = override
        ? {
            date: override.date || officialSlot.date,
            time: override.time || officialSlot.time,
            room: override.room || undefined,
            note: override.note || undefined,
          }
        : officialSlot;

      rows.push({
        key: `task-${asgn.id}`,
        overrideKey,
        laureaCode: linked.laureaCode ?? '',
        subjectName: linked.name,
        taskTitle: asgn.name,
        courseLabel: linked.code || 'Canvas',
        semester: 1,
        kind: 'task',
        kindLabel: 'Tarea Canvas',
        slot: effectiveSlot,
        officialSlot,
        isEdited: Boolean(override),
        daysLeft: getDaysUntilExam(effectiveSlot.date, now),
        linkedSubject: linked,
        externalUrl: asgn.htmlUrl,
        pointsPossible: asgn.pointsPossible,
      });
    }

    return rows.sort((a, b) => {
      const d = a.slot.date.localeCompare(b.slot.date);
      if (d !== 0) return d;
      return a.slot.time.localeCompare(b.slot.time);
    });
  }, [
    catalogByCode,
    userSubjectByCode,
    subjects,
    examOverrides,
    canvasAssignments,
    subjectByCanvasCourseId,
  ]);

  const undatedCanvasTasks = useMemo(() => {
    return canvasAssignments
      .filter((a) => !a.dueAt && a.courseId && subjectByCanvasCourseId.has(a.courseId))
      .map((a) => ({
        assignment: a,
        subject: subjectByCanvasCourseId.get(a.courseId!)!,
      }));
  }, [canvasAssignments, subjectByCanvasCourseId]);

  const canvasTasksWithDateCount = useMemo(
    () => examRows.filter((r) => r.kind === 'task').length,
    [examRows]
  );

  const userScopedExamRows = useMemo(() => {
    if (!onlyMySubjects || (userSubjectByCode.size === 0 && !subjects.some((s) => Boolean(s.examDate)))) {
      return examRows;
    }
    return examRows.filter((row) => Boolean(row.linkedSubject));
  }, [examRows, onlyMySubjects, userSubjectByCode.size, subjects]);

  const filteredExamRows = useMemo(() => {
    return userScopedExamRows.filter((row) => {
      if (examFilter === 'all') return true;
      if (examFilter === 'upcoming') return row.daysLeft >= 0;
      if (examFilter === 'tasks') return row.kind === 'task';
      if (examFilter === 'final_1c') return row.kind === 'final' && row.semester === 1;
      if (examFilter === 'parcial_1c') return row.kind === 'parcial' && row.semester === 1;
      if (examFilter === 'parcial_2c') return row.kind === 'parcial' && row.semester === 2;
      if (examFilter === 'final_2c') return row.kind === 'final' && row.semester === 2;
      if (examFilter === 'recuperacion') return row.kind === 'recuperacion';
      return true;
    });
  }, [userScopedExamRows, examFilter]);

  const handleApplyAllOfficialDates = async () => {
    setSyncingDates(true);
    try {
      const updated = await applyOfficialExamDatesToSubjects(subjects);
      setBanner(
        updated > 0
          ? `Se actualizaron ${updated} ${
              updated === 1 ? 'asignatura' : 'asignaturas'
            } con su próxima fecha oficial 2026/27.`
          : 'Todas tus asignaturas ya tenían la próxima fecha oficial 2026/27 asignada.'
      );
      window.setTimeout(() => setBanner(null), 5000);
    } finally {
      setSyncingDates(false);
    }
  };

  const handleUseExamForSubject = async (row: ExamRowItem) => {
    if (!row.linkedSubject) return;
    await saveSubject({
      ...row.linkedSubject,
      laureaCode: row.linkedSubject.laureaCode || row.laureaCode,
      examDate: row.slot.date,
    });
    setBanner(
      `Planificador actualizado: ${row.linkedSubject.name} apunta ahora a ${row.kindLabel} (${row.slot.date}).`
    );
    window.setTimeout(() => setBanner(null), 4000);
  };

  const handleSaveExamEdit = async (
    exam: ExamRowItem,
    values: {
      date: string;
      time: string;
      room: string;
      note: string;
      syncToPlanner: boolean;
    }
  ) => {
    await upsertExamOverride(exam.overrideKey, {
      date: values.date,
      time: values.time,
      room: values.room || undefined,
      note: values.note || undefined,
    });

    if (exam.linkedSubject && (values.syncToPlanner || exam.kind === 'custom')) {
      await saveSubject({
        ...exam.linkedSubject,
        laureaCode: exam.linkedSubject.laureaCode || exam.laureaCode || undefined,
        examDate: values.date,
      });
    }

    setBanner(
      `Examen actualizado (${exam.subjectName} · ${values.date}${
        values.room ? ` · Aula ${values.room}` : ''
      }) y sincronizado.`
    );
    window.setTimeout(() => setBanner(null), 5000);
  };

  const handleRestoreOfficialExam = async (exam: ExamRowItem) => {
    await deleteExamOverride(exam.overrideKey);

    if (
      exam.linkedSubject &&
      exam.officialSlot &&
      exam.linkedSubject.examDate === exam.slot.date
    ) {
      await saveSubject({
        ...exam.linkedSubject,
        examDate: exam.officialSlot.date,
      });
    }

    setBanner(
      `Restaurada la fecha oficial UCAM para ${exam.subjectName} (${
        exam.officialSlot?.date ?? ''
      }).`
    );
    window.setTimeout(() => setBanner(null), 5000);
  };

  // Cargar horario semanal en vivo desde Laurea PDS
  const loadWeeklySchedule = async () => {
    setScheduleLoading(true);
    setScheduleError(null);
    try {
      const targetCourse = courseFilter === 'mine' ? 'all' : courseFilter;
      const list = await fetchLaureaWeeklySchedule(targetCourse, weekStart);
      setSessions(list);
    } catch (err) {
      setScheduleError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el horario semanal desde Laurea.'
      );
    } finally {
      setScheduleLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'timetable') {
      void loadWeeklySchedule();
    }
  }, [activeTab, weekStart, courseFilter]);

  const visibleSessions = useMemo(() => {
    if (courseFilter !== 'mine' || userSubjectByCode.size === 0) return sessions;
    return sessions.filter((s) => userSubjectByCode.has(s.laureaCode));
  }, [sessions, courseFilter, userSubjectByCode]);

  const sessionsByDay = useMemo(() => {
    const groups = new Map<string, { label: string; items: LaureaScheduleSession[] }>();
    for (const s of visibleSessions) {
      const dateKey = s.start.slice(0, 10);
      const existing = groups.get(dateKey);
      if (existing) {
        existing.items.push(s);
      } else {
        const label = `${s.dayOfWeek || ''} · ${formatExamDateFull(dateKey)}`.replace(
          /^ · /,
          ''
        );
        groups.set(dateKey, { label, items: [s] });
      }
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visibleSessions]);

  const shiftWeek = (deltaDays: number) => {
    const [y, m, d] = weekStart.split('-').map(Number);
    const next = new Date(y, m - 1, d + deltaDays);
    setWeekStart(toLocalDateString(next));
  };

  const weekRangeLabel = useMemo(() => {
    const [y, m, d] = weekStart.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date(y, m - 1, d + 6);
    return `${start.toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'short',
    })} – ${end.toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`;
  }, [weekStart]);

  const matchedUserSubjectsCount = useMemo(() => {
    let count = 0;
    for (const s of subjects) {
      if (getOfficialExamSchedule(resolveSubjectLaureaCode(s))) count += 1;
    }
    return count;
  }, [subjects]);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Exámenes, Tareas y Horarios · UCAM 2026/27
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Calendario oficial de exámenes ADE Online, entregas de Canvas LMS y horario semanal en vivo desde Laurea.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {subjects.length > 0 && (
            <button
              type="button"
              disabled={tasksLoading}
              onClick={() => void loadCanvasAssignments(true)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50 transition-colors"
            >
              {tasksLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ListChecks className="w-3.5 h-3.5" />
              )}
              <span>Sincronizar tareas Canvas</span>
            </button>
          )}

          {matchedUserSubjectsCount > 0 && (
            <button
              type="button"
              disabled={syncingDates}
              onClick={() => void handleApplyAllOfficialDates()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
            >
              {syncingDates ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Aplicar fechas oficiales ({matchedUserSubjectsCount})</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {tasksError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{tasksError}</span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'settings' })}
            className="font-medium underline shrink-0"
          >
            Revisar en Ajustes
          </button>
        </div>
      )}

      {/* Pestañas principales */}
      <div className="flex items-center gap-1 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <button
          type="button"
          onClick={() => setActiveTab('exams')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'exams'
              ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Exámenes y Tareas</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('timetable')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'timetable'
              ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Horario Semanal (Laurea)</span>
        </button>
      </div>

      {activeTab === 'exams' ? (
        <div className="space-y-5">
          {/* Controles de filtro + selector Lista / Calendario */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'upcoming', label: 'Próximos' },
                  { id: 'all', label: 'Todo el curso' },
                  {
                    id: 'tasks',
                    label:
                      canvasTasksWithDateCount + undatedCanvasTasks.length > 0
                        ? `Tareas Canvas (${canvasTasksWithDateCount + undatedCanvasTasks.length})`
                        : 'Tareas Canvas',
                  },
                  { id: 'final_1c', label: 'Finales 1C (Ene)' },
                  { id: 'parcial_2c', label: 'Parciales 2C (Mar–Abr)' },
                  { id: 'final_2c', label: 'Finales 2C (May–Jun)' },
                  { id: 'recuperacion', label: 'Recuperación (Jul)' },
                  { id: 'parcial_1c', label: 'Parciales 1C (Nov)' },
                ] as { id: ExamFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExamFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    examFilter === f.id
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
              {subjects.length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyMySubjects}
                    onChange={(e) => setOnlyMySubjects(e.target.checked)}
                    className="rounded accent-blue-600"
                  />
                  <span>Solo mis asignaturas ({subjects.length})</span>
                </label>
              )}

              {/* Selector Lista vs Calendario */}
              <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setExamViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    examViewMode === 'list'
                      ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Lista</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExamViewMode('calendar')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    examViewMode === 'calendar'
                      ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Calendario</span>
                </button>
              </div>
            </div>
          </div>

          {/* Vista Calendario vs Vista Lista */}
          {examViewMode === 'calendar' ? (
            <ExamCalendarView
              exams={filteredExamRows}
              allExamsCount={userScopedExamRows.length}
              isShowingOnlyUpcoming={examFilter === 'upcoming'}
              onShowAllCourse={() => setExamFilter('all')}
              onNavigate={onNavigate}
              onUseExamForSubject={handleUseExamForSubject}
              onEditExam={setEditingExam}
            />
          ) : filteredExamRows.length === 0 ? (
            tasksLoading && examFilter === 'tasks' ? (
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin text-cyan-500" />
                <span>Sincronizando tareas desde Canvas...</span>
              </div>
            ) : examFilter === 'tasks' && undatedCanvasTasks.length > 0 ? null : (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center text-xs text-zinc-500">
                {examFilter === 'tasks'
                  ? 'No se han encontrado tareas con fecha en tus asignaturas de Canvas. Pulsa "Sincronizar tareas Canvas" para volver a consultarlas.'
                  : 'No hay exámenes en este filtro. Prueba a desmarcar "Solo mis asignaturas" o cambiar de convocatoria.'}
              </div>
            )
          ) : (
            <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {filteredExamRows.map((row) => {
                const isActiveInPlanner =
                  row.linkedSubject && row.linkedSubject.examDate === row.slot.date;
                const isSoon = row.daysLeft >= 0 && row.daysLeft <= 15;
                return (
                  <div
                    key={row.key}
                    onClick={() => setEditingExam(row)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setEditingExam(row);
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
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              row.kind === 'final'
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                : row.kind === 'parcial'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                : row.kind === 'recuperacion'
                                ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                                : row.kind === 'task'
                                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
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
                          <span className="font-medium text-zinc-800 dark:text-zinc-200 capitalize">
                            {formatExamDateFull(row.slot.date)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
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
                          setEditingExam(row);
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
                              void handleUseExamForSubject(row);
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

          {/* Tareas de Canvas sin fecha límite publicada (visibles bajo el filtro Tareas Canvas) */}
          {examFilter === 'tasks' && undatedCanvasTasks.length > 0 && (
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FAFAFA] dark:bg-[#09090B] border-b border-[#E4E4E7] dark:border-[#27272A]">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Tareas de Canvas sin fecha límite publicada ({undatedCanvasTasks.length})
                </p>
              </div>
              <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {undatedCanvasTasks.map(({ assignment, subject }) => (
                  <div
                    key={assignment.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: subject.color }}
                      />
                      <div className="min-w-0">
                        <p className="font-medium truncate">{assignment.name}</p>
                        <p className="text-[11px] text-zinc-500">{subject.name}</p>
                      </div>
                    </div>
                    {assignment.htmlUrl && (
                      <a
                        href={assignment.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                      >
                        <span>Canvas</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Enlaces directos a los 5 PDFs oficiales de la UCAM */}
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              PDFs oficiales de exámenes UCAM (Curso 2026/27)
            </p>
            <div className="flex flex-wrap gap-2">
              {UCAM_OFFICIAL_EXAM_PDFS.map((pdf) => (
                <a
                  key={pdf.id}
                  href={pdf.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  <span>{pdf.label}</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Pestaña 2: Horario Semanal Laurea en vivo */
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filtro de curso / mis asignaturas */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'mine', label: 'Mis asignaturas' },
                  { id: 1, label: '1º Curso' },
                  { id: 2, label: '2º Curso' },
                  { id: 3, label: '3º Curso' },
                  { id: 4, label: '4º Curso' },
                ] as { id: 'mine' | 1 | 2 | 3 | 4; label: string }[]
              ).map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => setCourseFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    courseFilter === opt.id
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Navegador de semanas */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => shiftWeek(-7)}
                aria-label="Semana anterior"
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium min-w-[165px] text-center">
                {weekRangeLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftWeek(7)}
                aria-label="Semana siguiente"
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setWeekStart(toLocalDateString(getMondayOfWeek(new Date())))}
                className="px-2.5 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setWeekStart('2027-02-15')}
                className="px-2.5 py-1.5 rounded-lg text-xs border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15"
              >
                Semana 2º Cuatrimestre
              </button>
            </div>
          </div>

          {scheduleLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <p className="text-xs">Consultando horario oficial en Laurea UCAM...</p>
            </div>
          ) : scheduleError ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-400">
              {scheduleError}
            </div>
          ) : sessionsByDay.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-2">
              <p className="text-sm font-medium">
                No hay sesiones lectivas programadas en Laurea para esta semana.
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Durante las semanas de exámenes o periodos no lectivos no hay clases; pulsa{' '}
                <strong>"Semana 2º Cuatrimestre"</strong> o navega a otra semana para ver tu horario lectivo.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {sessionsByDay.map(([dateKey, group]) => (
                <div
                  key={dateKey}
                  className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#FAFAFA] dark:bg-[#09090B] border-b border-[#E4E4E7] dark:border-[#27272A]">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 capitalize">
                      {group.label}
                    </h3>
                  </div>
                  <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                    {group.items.map((sess) => {
                      const linked = userSubjectByCode.get(sess.laureaCode);
                      return (
                        <div
                          key={sess.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                              style={{ backgroundColor: linked?.color ?? '#3B82F6' }}
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {linked ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNavigate({
                                        page: 'subject',
                                        subjectId: linked.id,
                                        tab: 'syllabus',
                                      })
                                    }
                                    className="text-sm font-semibold hover:text-blue-600 dark:hover:text-blue-400 text-left"
                                  >
                                    {sess.title}
                                  </button>
                                ) : (
                                  <span className="text-sm font-medium">{sess.title}</span>
                                )}
                                {sess.type && (
                                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-500 dark:text-zinc-400">
                                    {sess.type}
                                  </span>
                                )}
                              </div>
                              {sess.room && (
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  <span>{sess.room}</span>
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-mono font-semibold tabular-nums shrink-0">
                            <Clock className="w-3.5 h-3.5 text-blue-500" />
                            <span>{formatTimeRange(sess.start, sess.end)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Enlaces directos a Laurea PDS */}
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Abrir calendario completo en Laurea PDS
            </p>
            <div className="flex flex-wrap gap-2">
              {UCAM_OFFICIAL_SCHEDULE_LINKS.map((link) => (
                <a
                  key={link.course}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                  <span>{link.label}</span>
                  <ExternalLink className="w-3 h-3 text-zinc-400" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <ExamEditModal
        exam={editingExam}
        onClose={() => setEditingExam(null)}
        onSave={handleSaveExamEdit}
        onRestoreOfficial={handleRestoreOfficialExam}
      />
    </div>
  );
};
