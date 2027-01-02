import {
  matchCanvasCourseToCatalog,
  normalizeAcademicText,
  type UcamCatalogEntry,
} from '../data/ucamCatalog';
import {
  getNextOfficialExamSlot,
  resolveSubjectLaureaCode,
} from '../data/ucamExams2026';
import { db, saveSubject, saveTopic } from '../db/database';
import { supabase } from '../db/supabaseClient';
import type {
  CanvasAssignment,
  CanvasCourse,
  CanvasCredentialsStatus,
  CanvasModule,
  CanvasPageContent,
  LaureaScheduleSession,
  ParsedIcsEvent,
  ParsedLaureaGuide,
  Subject,
  Topic,
} from '../types/study';
import { toLocalDateString } from './planner';

export class UcamProxyError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'UcamProxyError';
    this.code = code;
    this.status = status;
  }
}

async function invokeUcamProxy<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('nexum-ucam-proxy', {
    body,
  });

  if (error) {
    // Intentar extraer mensaje JSON devuelto por la Edge Function
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const errPayload = (await ctx.json()) as { error?: string; code?: string };
        throw new UcamProxyError(
          errPayload.error || error.message,
          errPayload.code,
          ctx.status
        );
      } catch (inner) {
        if (inner instanceof UcamProxyError) throw inner;
      }
    }
    throw new UcamProxyError(error.message || 'Error al conectar con nexum-ucam-proxy');
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    const errObj = data as { error: string; code?: string };
    throw new UcamProxyError(errObj.error, errObj.code);
  }

  return data as T;
}

// --- API pública del proxy ---

export async function fetchLaureaGuide(
  laureaCode: string,
  academicYear = 2026
): Promise<ParsedLaureaGuide> {
  const res = await invokeUcamProxy<{ guide: ParsedLaureaGuide }>({
    action: 'laurea-guide',
    laureaCode,
    academicYear,
  });
  return res.guide;
}

export async function fetchLaureaWeeklySchedule(
  course: 'all' | 1 | 2 | 3 | 4,
  weekStart: string
): Promise<LaureaScheduleSession[]> {
  const res = await invokeUcamProxy<{ sessions: LaureaScheduleSession[] }>({
    action: 'laurea-schedule',
    course: String(course),
    weekStart,
  });
  return res.sessions ?? [];
}

export async function applyOfficialExamDatesToSubjects(
  subjects: Subject[],
  now: Date = new Date()
): Promise<number> {
  const cfg = await db.userConfig.get('default');
  const overrides = cfg?.examOverrides;
  let updatedCount = 0;
  for (const subj of subjects) {
    const code = resolveSubjectLaureaCode(subj);
    if (!code) continue;
    const nextExam = getNextOfficialExamSlot(code, now, overrides);
    if (!nextExam) continue;

    if (subj.examDate !== nextExam.slot.date || subj.laureaCode !== code) {
      await saveSubject({
        ...subj,
        laureaCode: subj.laureaCode || code,
        examDate: nextExam.slot.date,
      });
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function getCanvasStatus(): Promise<CanvasCredentialsStatus> {
  return invokeUcamProxy<CanvasCredentialsStatus>({ action: 'canvas-status' });
}

export async function saveCanvasCredentials(params: {
  canvasToken?: string;
  expiresAt?: string;
  icsUrl?: string;
  baseUrl?: string;
}): Promise<CanvasCredentialsStatus> {
  return invokeUcamProxy<CanvasCredentialsStatus>({
    action: 'canvas-save-credentials',
    ...params,
  });
}

export async function clearCanvasCredentials(): Promise<void> {
  await invokeUcamProxy<{ ok: boolean }>({ action: 'canvas-clear-credentials' });
}

export async function testCanvasConnection(
  canvasToken?: string,
  baseUrl?: string
): Promise<{ ok: boolean; expired: boolean; userName?: string; message: string }> {
  return invokeUcamProxy({
    action: 'canvas-test',
    canvasToken,
    baseUrl,
  });
}

export async function fetchCanvasCourses(): Promise<CanvasCourse[]> {
  const res = await invokeUcamProxy<{ courses: CanvasCourse[] }>({
    action: 'canvas-courses',
  });
  return res.courses;
}

export async function fetchCanvasCourseDetails(courseId: string): Promise<{
  modules: CanvasModule[];
  assignments: CanvasAssignment[];
}> {
  const res = await invokeUcamProxy<{
    modules: CanvasModule[];
    assignments: CanvasAssignment[];
  }>({
    action: 'canvas-course-details',
    courseId,
  });
  saveCachedCourseDetails(courseId, res);
  return res;
}

export async function fetchCanvasPage(
  courseId: string,
  pageUrl: string
): Promise<CanvasPageContent> {
  const res = await invokeUcamProxy<{ page: CanvasPageContent }>({
    action: 'canvas-page',
    courseId,
    pageUrl,
  });
  return res.page;
}

export async function fetchAllCanvasAssignments(
  courseIds: string[]
): Promise<CanvasAssignment[]> {
  if (courseIds.length === 0) return [];
  const res = await invokeUcamProxy<{ assignments: CanvasAssignment[] }>({
    action: 'canvas-all-assignments',
    courseIds,
  });
  const list = res.assignments ?? [];
  saveCachedAssignments(list);
  return list;
}

/**
 * Re-vincula automáticamente `canvasCourseId` y `laureaCode` en las asignaturas del usuario
 * comparándolas contra sus cursos activos de Canvas LMS (por código Laurea o nombre normalizado).
 * Devuelve el número de asignaturas actualizadas y la lista completa de `canvasCourseId` vinculados.
 */
export async function autoRelinkSubjectsWithCanvas(
  subjects: Subject[]
): Promise<{ relinkedCount: number; linkedCourseIds: string[] }> {
  const courses = await fetchCanvasCourses();
  const activeCourses = courses.filter((c) => !c.isInstitutional);

  // Construir índices de cursos de Canvas por laureaCode y por nombre normalizado
  const courseByLaurea = new Map<string, CanvasCourse>();
  const courseByNormName = new Map<string, CanvasCourse>();

  for (const c of activeCourses) {
    const cleanName = c.name.split('-G ADE')[0].trim();
    courseByNormName.set(normalizeAcademicText(cleanName), c);
    courseByNormName.set(normalizeAcademicText(c.name), c);
    const catalog = matchCanvasCourseToCatalog(c.name, c.courseCode);
    if (catalog) {
      courseByLaurea.set(catalog.laureaCode, c);
      courseByNormName.set(normalizeAcademicText(catalog.name), c);
      for (const alias of catalog.canvasAliases ?? []) {
        courseByNormName.set(normalizeAcademicText(alias), c);
      }
    }
  }

  let relinkedCount = 0;
  const linkedIds = new Set<string>();

  for (const subj of subjects) {
    if (subj.canvasCourseId) {
      linkedIds.add(subj.canvasCourseId);
    }

    const detectedLaurea =
      subj.laureaCode ||
      subj.code?.match(/^UCAM-(\d{4,6})$/)?.[1] ||
      resolveSubjectLaureaCode(subj) ||
      undefined;

    const matchedCourse =
      (subj.canvasCourseId
        ? activeCourses.find((c) => c.id === subj.canvasCourseId)
        : undefined) ||
      (detectedLaurea ? courseByLaurea.get(detectedLaurea) : undefined) ||
      courseByNormName.get(normalizeAcademicText(subj.name));

    const nextCanvasId = subj.canvasCourseId || matchedCourse?.id;
    const nextLaurea = subj.laureaCode || detectedLaurea;
    const nextIcs = subj.calendarIcsUrl || matchedCourse?.calendarIcs || undefined;

    if (nextCanvasId) {
      linkedIds.add(nextCanvasId);
    }

    if (
      nextCanvasId !== subj.canvasCourseId ||
      nextLaurea !== subj.laureaCode ||
      nextIcs !== subj.calendarIcsUrl
    ) {
      await saveSubject({
        ...subj,
        canvasCourseId: nextCanvasId,
        laureaCode: nextLaurea,
        calendarIcsUrl: nextIcs,
      });
      relinkedCount += 1;
    }
  }

  return { relinkedCount, linkedCourseIds: [...linkedIds] };
}

const ASSIGNMENTS_CACHE_KEY = 'nexum_canvas_assignments_cache_v1';
const COURSE_DETAILS_CACHE_PREFIX = 'nexum_canvas_course_details_v1_';

export function getCachedAssignments(): {
  assignments: CanvasAssignment[];
  cachedAt: string | null;
} {
  try {
    const raw = localStorage.getItem(ASSIGNMENTS_CACHE_KEY);
    if (!raw) return { assignments: [], cachedAt: null };
    const parsed = JSON.parse(raw) as {
      assignments?: CanvasAssignment[];
      cachedAt?: string;
    };
    return {
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      cachedAt: parsed.cachedAt ?? null,
    };
  } catch {
    return { assignments: [], cachedAt: null };
  }
}

export function saveCachedAssignments(assignments: CanvasAssignment[]): void {
  try {
    localStorage.setItem(
      ASSIGNMENTS_CACHE_KEY,
      JSON.stringify({ assignments, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedCourseDetails(courseId: string): {
  modules: CanvasModule[];
  assignments: CanvasAssignment[];
  cachedAt: string | null;
} | null {
  try {
    const raw = localStorage.getItem(`${COURSE_DETAILS_CACHE_PREFIX}${courseId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      modules?: CanvasModule[];
      assignments?: CanvasAssignment[];
      cachedAt?: string;
    };
    if (!Array.isArray(parsed.modules)) return null;
    return {
      modules: parsed.modules,
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      cachedAt: parsed.cachedAt ?? null,
    };
  } catch {
    return null;
  }
}

export function saveCachedCourseDetails(
  courseId: string,
  details: { modules: CanvasModule[]; assignments: CanvasAssignment[] }
): void {
  try {
    localStorage.setItem(
      `${COURSE_DETAILS_CACHE_PREFIX}${courseId}`,
      JSON.stringify({ ...details, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchCanvasIcsEvents(icsUrl?: string): Promise<ParsedIcsEvent[]> {
  const res = await invokeUcamProxy<{ events: ParsedIcsEvent[] }>({
    action: 'canvas-calendar-ics',
    icsUrl,
  });
  return res.events;
}

/**
 * Descarga cualquier archivo de Canvas (PDF, DOCX, PPTX, XLSX, ZIP...) preservando su nombre y tipo MIME reales.
 */
export async function downloadCanvasFile(
  fileId: string,
  courseId?: string
): Promise<File> {
  const res = await invokeUcamProxy<{
    fileName: string;
    contentType: string;
    size: number;
    base64: string;
  }>({
    action: 'canvas-download-file',
    fileId,
    courseId,
  });

  const binary = atob(res.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], res.fileName || `canvas-${fileId}`, {
    type: res.contentType || 'application/octet-stream',
  });
}

export function triggerBrowserFileDownload(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Caché ligera en memoria (máx. 6 PDFs por sesión) para reabrir apuntes al instante
const pdfMemoryCache = new Map<string, File>();

export async function fetchCanvasPdfInMemory(
  fileId: string,
  courseId?: string
): Promise<File> {
  const key = `${courseId ?? ''}:${fileId}`;
  const hit = pdfMemoryCache.get(key);
  if (hit) {
    // Refrescar LRU
    pdfMemoryCache.delete(key);
    pdfMemoryCache.set(key, hit);
    return hit;
  }

  const file = await downloadCanvasPdfAsFile(fileId, courseId);
  if (pdfMemoryCache.size >= 6) {
    const oldestKey = pdfMemoryCache.keys().next().value;
    if (oldestKey) pdfMemoryCache.delete(oldestKey);
  }
  pdfMemoryCache.set(key, file);
  return file;
}

export async function downloadCanvasPdfAsFile(
  fileId: string,
  courseId?: string
): Promise<File> {
  const file = await downloadCanvasFile(fileId, courseId);
  if (file.name.toLowerCase().endsWith('.pdf')) {
    return file;
  }
  return new File([file], `${file.name}.pdf`, {
    type: file.type || 'application/pdf',
  });
}

// --- Helpers de caducidad del token de 30 días ---

export function getTokenDaysRemaining(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const [y, m, d] = expiresAt.split('-').map(Number);
  if (!y || !m || !d) return null;
  const exp = new Date(y, m - 1, d, 0, 0, 0, 0);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((exp.getTime() - todayStart.getTime()) / 86_400_000);
}

// --- Importador inteligente (sin duplicados y preservando apuntes existentes) ---

function getDefaultExamDateStr(daysFromNow = 45): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return toLocalDateString(d);
}

function buildTopicGuideMarkdown(
  guide: ParsedLaureaGuide,
  topicIndex: number,
  subItems: string[]
): string {
  const parts: string[] = [];
  if (subItems.length > 0) {
    parts.push('## Contenidos oficiales (Guía Docente UCAM)');
    parts.push(subItems.map((s) => `- ${s}`).join('\n'));
  }

  if (topicIndex === 0) {
    if (guide.evaluationSummary) {
      parts.push(`## Sistema de evaluación\n\n${guide.evaluationSummary}`);
    }
    if (guide.bibliography.length > 0) {
      parts.push(
        `## Bibliografía básica\n\n${guide.bibliography.map((b) => `- ${b}`).join('\n')}`
      );
    }
  }

  return parts.join('\n\n');
}

export async function applyLaureaGuideToSubject(
  subject: Subject,
  laureaCode: string
): Promise<{ subject: Subject; addedTopics: number; guide: ParsedLaureaGuide }> {
  const guide = await fetchLaureaGuide(laureaCode, 2026);
  const existingTopics = (
    await db.topics.where('subjectId').equals(subject.id).toArray()
  ).filter((t) => !t.deletedAt);

  const existingNormalizedTitles = new Set(
    existingTopics.map((t) => normalizeAcademicText(t.title))
  );

  let maxOrder = existingTopics.reduce((max, t) => Math.max(max, t.order), 0);
  let addedTopics = 0;

  for (let idx = 0; idx < guide.topics.length; idx += 1) {
    const gt = guide.topics[idx];
    const normTitle = normalizeAcademicText(gt.title);
    if (existingNormalizedTitles.has(normTitle)) continue;

    maxOrder += 1;
    const newTopic: Topic = {
      id: crypto.randomUUID(),
      subjectId: subject.id,
      order: maxOrder,
      title: gt.title,
      status: 'not_started',
      lastReviewedAt: null,
      summaryMarkdown: buildTopicGuideMarkdown(guide, idx, gt.subItems),
      keyFormulas: [],
      subTasks: gt.subItems.slice(0, 12).map((sub) => ({
        id: crypto.randomUUID(),
        title: sub,
        completed: false,
      })),
      deletedAt: null,
    };
    await saveTopic(newTopic);
    addedTopics += 1;
  }

  const updatedSubject: Subject = {
    ...subject,
    laureaCode,
    examWeightPercent: guide.examWeightPercent || subject.examWeightPercent,
    guideImportedAt: new Date().toISOString(),
  };
  await saveSubject(updatedSubject);

  return { subject: updatedSubject, addedTopics, guide };
}

export async function importCatalogOrCanvasSubject(params: {
  catalogEntry?: UcamCatalogEntry | null;
  canvasCourse?: CanvasCourse | null;
  importGuide: boolean;
  existingSubjects: Subject[];
}): Promise<{ subject: Subject; created: boolean; addedTopics: number; guideError?: string }> {
  const { catalogEntry, canvasCourse, importGuide, existingSubjects } = params;

  const targetName =
    catalogEntry?.name ||
    canvasCourse?.name.split('-G ADE')[0].trim() ||
    'Asignatura UCAM';
  const targetLaureaCode = catalogEntry?.laureaCode;
  const targetCanvasId = canvasCourse?.id;

  // Buscar coincidencia existente para vincular sin duplicar
  const matchedExisting = existingSubjects.find((s) => {
    if (targetCanvasId && s.canvasCourseId === targetCanvasId) return true;
    if (targetLaureaCode && s.laureaCode === targetLaureaCode) return true;
    const normS = normalizeAcademicText(s.name);
    if (normS === normalizeAcademicText(targetName)) return true;
    if (
      catalogEntry?.canvasAliases?.some(
        (alias) => normalizeAcademicText(alias) === normS
      )
    ) {
      return true;
    }
    return false;
  });

  let subject: Subject;
  let created = false;

  if (matchedExisting) {
    const officialNext = getNextOfficialExamSlot(
      matchedExisting.laureaCode || targetLaureaCode
    );
    subject = {
      ...matchedExisting,
      laureaCode: matchedExisting.laureaCode || targetLaureaCode,
      canvasCourseId: matchedExisting.canvasCourseId || targetCanvasId,
      calendarIcsUrl:
        matchedExisting.calendarIcsUrl || canvasCourse?.calendarIcs || undefined,
      examDate: officialNext?.slot.date || matchedExisting.examDate,
    };
    await saveSubject(subject);
  } else {
    created = true;
    const officialNext = getNextOfficialExamSlot(targetLaureaCode);
    subject = {
      id: crypto.randomUUID(),
      name: targetName,
      code: targetLaureaCode ? `UCAM-${targetLaureaCode}` : canvasCourse?.courseCode || undefined,
      type: catalogEntry?.suggestedType ?? 'theoretical',
      color: catalogEntry?.suggestedColor ?? '#3B82F6',
      examDate: officialNext?.slot.date ?? getDefaultExamDateStr(45),
      examWeightPercent: 60,
      createdAt: new Date().toISOString(),
      laureaCode: targetLaureaCode,
      canvasCourseId: targetCanvasId,
      calendarIcsUrl: canvasCourse?.calendarIcs || undefined,
      guideImportedAt: null,
      deletedAt: null,
    };
    await saveSubject(subject);
  }

  let addedTopics = 0;
  let guideError: string | undefined;

  if (importGuide && subject.laureaCode) {
    try {
      const res = await applyLaureaGuideToSubject(subject, subject.laureaCode);
      subject = res.subject;
      addedTopics = res.addedTopics;
    } catch (err) {
      guideError =
        err instanceof Error
          ? err.message
          : 'No se pudo descargar la guía docente de Laurea.';
    }
  }

  return { subject, created, addedTopics, guideError };
}
