export const APP_VERSION = '2027.01.01.1';
export const APP_PUBLISHED_AT = '2027-01-01 14:10 CET';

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

export interface UserConfig {
  id: 'default';
  geminiApiKey: string;          // Guardada solo en local (IndexedDB localSecrets)
  geminiModel: string;           // Default: "gemini-2.5-flash"
  pomodoroWorkMin: number;       // Default: 50
  pomodoroBreakMin: number;      // Default: 10
  dailyGoalMinutes: number;      // Default: 180
  theme: 'dark' | 'light';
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
  | { page: 'flashcards'; subjectId?: string }
  | { page: 'analytics' }
  | { page: 'settings' };
