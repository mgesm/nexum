export const APP_VERSION = '2027.01.01.12';
export const APP_PUBLISHED_AT = '2027-01-01 18:38 CET';

export type SubjectType = 'quantitative' | 'theoretical';
export type TopicStatus = 'not_started' | 'reading' | 'reviewing' | 'mastered';

export interface KeyFormula {
  id: string;
  name: string;        // Ej: "Estimador MCO"
  latex: string;       // Ej: "\\hat{\\beta} = (X'X)^{-1}X'y"
  notes?: string;      // Interpretación breve
}

export interface SubTask {
  id: string;
  title: string;       // Ej: "Hacer relación de ejercicios 2"
  completed: boolean;
}

export interface Topic {
  id: string;
  subjectId: string;
  order: number;
  title: string;
  status: TopicStatus;
  lastReviewedAt: string | null; // ISO Date string
  summaryMarkdown: string;       // Soporta Markdown + $...$ y $$...$$
  keyFormulas: KeyFormula[];
  subTasks: SubTask[];
  canvasModuleId?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface Subject {
  id: string;
  name: string;                  // Ej: "Econometría"
  code?: string;                 // Ej: "ADE-304"
  type: SubjectType;
  color: string;                 // Hex color (ej: "#3B82F6")
  examDate: string;              // YYYY-MM-DD
  examWeightPercent: number;     // Ej: 60
  createdAt: string;
  laureaCode?: string;           // Ej: "11918" (Guía docente Laurea UCAM)
  canvasCourseId?: string;       // Ej: "21675" (Curso en canvas.ucam.edu)
  calendarIcsUrl?: string;       // Feed iCalendar .ics del curso
  guideImportedAt?: string | null;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface Flashcard {
  id: string;
  subjectId: string;
  topicId: string;
  front: string;                 // Soporta Markdown + LaTeX
  back: string;                  // Soporta Markdown + LaTeX
  easeFactor: number;            // Default: 2.5
  intervalDays: number;          // Default: 0
  repetitions: number;           // Default: 0
  nextReviewDate: string;        // YYYY-MM-DD
  updatedAt?: string;
  deletedAt?: string | null;
}

export type StudyMode = 'pomodoro_25' | 'block_50' | 'stopwatch';

export interface StudySession {
  id: string;
  subjectId: string;
  topicId?: string;
  durationMinutes: number;
  mode: StudyMode;
  startedAt: string;             // ISO Date
  completedAt: string;           // ISO Date
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface ExamOverride {
  date: string;       // YYYY-MM-DD
  time: string;       // Ej: "11:00 - 14:00"
  room?: string;      // Ej: "P8_1_A02"
  note?: string;      // Motivo o incidencia
  updatedAt?: string; // ISO
}

export interface UserConfig {
  id: 'default';
  geminiApiKey: string;          // Guardada solo en local (IndexedDB localSecrets)
  geminiModel: string;           // Default: "gemini-2.5-flash"
  pomodoroWorkMin: number;       // Default: 50
  pomodoroBreakMin: number;      // Default: 10
  dailyGoalMinutes: number;      // Default: 180
  theme: 'dark' | 'light';
  examOverrides?: Record<string, ExamOverride>;
  updatedAt?: string;
}

// --- Tipos de Sincronización y Navegación ---

export type SyncEntityTable =
  | 'subjects'
  | 'topics'
  | 'flashcards'
  | 'studySessions'
  | 'userConfig';

export interface SyncQueueItem {
  id: string;                    // "${table}:${recordId}" para deduplicación automática
  table: SyncEntityTable;
  recordId: string;
  updatedAt: string;
  attempts: number;
  lastError?: string;
}

export interface SyncMetaEntry {
  key: string;
  value: string;
}

export interface LocalSecretEntry {
  key: string;
  value: string;
}

export interface SyncState {
  status: 'idle' | 'syncing' | 'offline' | 'error';
  lastSyncAt: string | null;
  pendingCount: number;
  errorMessage: string | null;
}

export type SubjectDetailTab = 'syllabus' | 'editor' | 'cheatsheet';

export type AppRoute =
  | { page: 'dashboard' }
  | { page: 'subject'; subjectId: string; tab: SubjectDetailTab; topicId?: string }
  | { page: 'schedule' }
  | { page: 'flashcards'; subjectId?: string }
  | { page: 'analytics' }
  | { page: 'settings' };

export interface LaureaScheduleSession {
  id: string;
  course: number;
  laureaCode: string;
  title: string;
  dayOfWeek: string;
  start: string;
  end: string;
  room: string;
  type: string;
}

// --- Tipos UCAM Laurea & Canvas LMS ---

export interface ParsedLaureaTopic {
  order: number;
  title: string;
  subItems: string[];
}

export interface ParsedLaureaGuide {
  laureaCode: string;
  academicYear: number;
  title: string;
  examWeightPercent: number;
  evaluationSummary: string;
  topics: ParsedLaureaTopic[];
  bibliography: string[];
  sourceUrl: string;
}

export interface CanvasCredentialsStatus {
  configured: boolean;
  tokenPreview: string | null;
  expiresAt: string | null;
  icsUrl: string | null;
  baseUrl: string;
  updatedAt?: string | null;
}

export interface CanvasCourse {
  id: string;
  name: string;
  courseCode: string;
  termName: string;
  calendarIcs: string | null;
  isInstitutional: boolean;
}

export interface CanvasModuleItem {
  id: string;
  title: string;
  type: 'File' | 'Page' | 'Assignment' | 'ExternalUrl' | 'Quiz' | 'Discussion' | string;
  fileId?: string;
  fileExtension?: string;
  isPdf?: boolean;
  isDownloadable?: boolean;
  pageUrl?: string;
  htmlUrl: string | null;
  externalUrl: string | null;
}

export interface CanvasModule {
  id: string;
  name: string;
  position: number;
  items: CanvasModuleItem[];
}

export interface CanvasPageContent {
  title: string;
  markdown: string;
  htmlUrl: string | null;
  updatedAt: string | null;
}

export interface CanvasAssignment {
  id: string;
  courseId?: string;
  name: string;
  dueAt: string | null;
  pointsPossible: number | null;
  htmlUrl: string | null;
  descriptionSnippet?: string;
}

export interface ParsedIcsEvent {
  uid: string;
  summary: string;
  startDate: string;
  startIso: string;
  description?: string;
}
