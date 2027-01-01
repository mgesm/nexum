import { useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  ExamOverride,
  Flashcard,
  KeyFormula,
  StudyMode,
  StudySession,
  SubTask,
  Subject,
  SubjectType,
  SyncEntityTable,
  SyncState,
  Topic,
  TopicStatus,
  UserConfig,
} from '../types/study';
import {
  DEFAULT_USER_CONFIG,
  applyThemeToDom,
  db,
  enqueueSyncItem,
  registerSyncTrigger,
} from './database';
import { createInitialSeedData } from './seedData';
import { isSupabaseConfigured, supabase } from './supabaseClient';

// --- Tipos de filas remotas Postgres (nexum_*) ---

interface RemoteSubjectRow {
  id: string;
  user_id: string;
  name: string;
  code: string | null;
  type: SubjectType;
  color: string;
  exam_date: string;
  exam_weight_percent: number | string;
  created_at: string;
  laurea_code?: string | null;
  canvas_course_id?: string | null;
  calendar_ics_url?: string | null;
  guide_imported_at?: string | null;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteTopicRow {
  id: string;
  user_id: string;
  subject_id: string;
  order_index: number;
  title: string;
  status: TopicStatus;
  last_reviewed_at: string | null;
  summary_markdown: string;
  key_formulas: KeyFormula[] | null;
  sub_tasks: SubTask[] | null;
  canvas_module_id?: string | null;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteFlashcardRow {
  id: string;
  user_id: string;
  subject_id: string;
  topic_id: string;
  front: string;
  back: string;
  ease_factor: number | string;
  interval_days: number;
  repetitions: number;
  next_review_date: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteStudySessionRow {
  id: string;
  user_id: string;
  subject_id: string;
  topic_id: string | null;
  duration_minutes: number;
  mode: StudyMode;
  started_at: string;
  completed_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteUserConfigRow {
  user_id: string;
  gemini_model: string;
  pomodoro_work_min: number;
  pomodoro_break_min: number;
  daily_goal_minutes: number;
  theme: 'dark' | 'light';
  exam_overrides?: Record<string, ExamOverride> | null;
  updated_at: string;
}

// --- Mapeadores Local <-> Remoto ---

function toRemoteSubject(s: Subject, userId: string): Omit<RemoteSubjectRow, 'updated_at'> {
  return {
    id: s.id,
    user_id: userId,
    name: s.name,
    code: s.code ?? null,
    type: s.type,
    color: s.color,
    exam_date: s.examDate,
    exam_weight_percent: s.examWeightPercent,
    created_at: s.createdAt,
    laurea_code: s.laureaCode ?? null,
    canvas_course_id: s.canvasCourseId ?? null,
    calendar_ics_url: s.calendarIcsUrl ?? null,
    guide_imported_at: s.guideImportedAt ?? null,
    deleted_at: s.deletedAt ?? null,
  };
}

function fromRemoteSubject(r: RemoteSubjectRow): Subject {
  return {
    id: r.id,
    name: r.name,
    code: r.code ?? undefined,
    type: r.type,
    color: r.color,
    examDate: r.exam_date,
    examWeightPercent: Number(r.exam_weight_percent),
    createdAt: r.created_at,
    laureaCode: r.laurea_code ?? undefined,
    canvasCourseId: r.canvas_course_id ?? undefined,
    calendarIcsUrl: r.calendar_ics_url ?? undefined,
    guideImportedAt: r.guide_imported_at ?? null,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  };
}

function toRemoteTopic(t: Topic, userId: string): Omit<RemoteTopicRow, 'updated_at'> {
  return {
    id: t.id,
    user_id: userId,
    subject_id: t.subjectId,
    order_index: t.order,
    title: t.title,
    status: t.status,
    last_reviewed_at: t.lastReviewedAt,
    summary_markdown: t.summaryMarkdown,
    key_formulas: t.keyFormulas ?? [],
    sub_tasks: t.subTasks ?? [],
    canvas_module_id: t.canvasModuleId ?? null,
    deleted_at: t.deletedAt ?? null,
  };
}

function fromRemoteTopic(r: RemoteTopicRow): Topic {
  return {
    id: r.id,
    subjectId: r.subject_id,
    order: r.order_index,
    title: r.title,
    status: r.status,
    lastReviewedAt: r.last_reviewed_at,
    summaryMarkdown: r.summary_markdown,
    keyFormulas: Array.isArray(r.key_formulas) ? r.key_formulas : [],
    subTasks: Array.isArray(r.sub_tasks) ? r.sub_tasks : [],
    canvasModuleId: r.canvas_module_id ?? undefined,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  };
}

function toRemoteFlashcard(f: Flashcard, userId: string): Omit<RemoteFlashcardRow, 'updated_at'> {
  return {
    id: f.id,
    user_id: userId,
    subject_id: f.subjectId,
    topic_id: f.topicId,
    front: f.front,
    back: f.back,
    ease_factor: f.easeFactor,
    interval_days: f.intervalDays,
    repetitions: f.repetitions,
    next_review_date: f.nextReviewDate,
    deleted_at: f.deletedAt ?? null,
  };
}

function fromRemoteFlashcard(r: RemoteFlashcardRow): Flashcard {
  return {
    id: r.id,
    subjectId: r.subject_id,
    topicId: r.topic_id,
    front: r.front,
    back: r.back,
    easeFactor: Number(r.ease_factor),
    intervalDays: r.interval_days,
    repetitions: r.repetitions,
    nextReviewDate: r.next_review_date,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  };
}

function toRemoteStudySession(
  s: StudySession,
  userId: string
): Omit<RemoteStudySessionRow, 'updated_at'> {
  return {
    id: s.id,
    user_id: userId,
    subject_id: s.subjectId,
    topic_id: s.topicId ?? null,
    duration_minutes: s.durationMinutes,
    mode: s.mode,
    started_at: s.startedAt,
    completed_at: s.completedAt,
    deleted_at: s.deletedAt ?? null,
  };
}

function fromRemoteStudySession(r: RemoteStudySessionRow): StudySession {
  return {
    id: r.id,
    subjectId: r.subject_id,
    topicId: r.topic_id ?? undefined,
    durationMinutes: r.duration_minutes,
    mode: r.mode,
    startedAt: r.started_at,
    completedAt: r.completed_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  };
}

function toRemoteUserConfig(
  c: Omit<UserConfig, 'geminiApiKey'>,
  userId: string
): Omit<RemoteUserConfigRow, 'updated_at'> {
  return {
    user_id: userId,
    gemini_model: c.geminiModel,
    pomodoro_work_min: c.pomodoroWorkMin,
    pomodoro_break_min: c.pomodoroBreakMin,
    daily_goal_minutes: c.dailyGoalMinutes,
    theme: c.theme,
    exam_overrides: c.examOverrides ?? {},
  };
}

function fromRemoteUserConfig(r: RemoteUserConfigRow): Omit<UserConfig, 'geminiApiKey'> {
  return {
    id: 'default',
    geminiModel: r.gemini_model,
    pomodoroWorkMin: r.pomodoro_work_min,
    pomodoroBreakMin: r.pomodoro_break_min,
    dailyGoalMinutes: r.daily_goal_minutes,
    theme: r.theme,
    examOverrides:
      r.exam_overrides && typeof r.exam_overrides === 'object' ? r.exam_overrides : {},
    updatedAt: r.updated_at,
  };
}

// --- Store Reactivo del Estado de Sincronización ---

let syncState: SyncState = {
  status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  lastSyncAt: null,
  pendingCount: 0,
  errorMessage: null,
};

const listeners = new Set<() => void>();

function setSyncState(patch: Partial<SyncState>): void {
  syncState = { ...syncState, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => syncState
  );
}

// --- Variables internas de coordinación ---

let currentUserId: string | null = null;
let isSyncRunning = false;
let syncScheduledTimer: number | null = null;
let retryTimer: number | null = null;
let realtimeChannel: RealtimeChannel | null = null;
let bootstrapPromise: Promise<void> | null = null;

async function refreshPendingCount(): Promise<number> {
  const count = await db.syncQueue.count();
  setSyncState({ pendingCount: count });
  return count;
}

function isNewerOrEqual(remoteUpdatedAt: string, localUpdatedAt?: string): boolean {
  if (!localUpdatedAt) return true;
  return new Date(remoteUpdatedAt).getTime() >= new Date(localUpdatedAt).getTime();
}

// Orden estricto de FK al hacer Push: userConfig -> subjects -> topics -> flashcards -> studySessions
const PUSH_TABLE_ORDER: SyncEntityTable[] = [
  'userConfig',
  'subjects',
  'topics',
  'flashcards',
  'studySessions',
];

async function pushSyncQueue(userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;
  const allItems = await db.syncQueue.toArray();
  if (allItems.length === 0) return;

  for (const table of PUSH_TABLE_ORDER) {
    const items = allItems.filter((i) => i.table === table);
    for (const item of items) {
      try {
        if (table === 'userConfig') {
          const local = await db.userConfig.get('default');
          if (local) {
            const { data, error } = await supabase
              .from('nexum_user_config')
              .upsert(toRemoteUserConfig(local, userId), { onConflict: 'user_id' })
              .select('updated_at')
              .single();
            if (error) throw error;
            if (data?.updated_at) {
              await db.userConfig.update('default', { updatedAt: data.updated_at });
            }
          }
        } else if (table === 'subjects') {
          const local = await db.subjects.get(item.recordId);
          if (local) {
            const { data, error } = await supabase
              .from('nexum_subjects')
              .upsert(toRemoteSubject(local, userId), { onConflict: 'id' })
              .select('updated_at')
              .single();
            if (error) throw error;
            if (data?.updated_at) {
              await db.subjects.update(local.id, { updatedAt: data.updated_at });
            }
          }
        } else if (table === 'topics') {
          const local = await db.topics.get(item.recordId);
          if (local) {
            const { data, error } = await supabase
              .from('nexum_topics')
              .upsert(toRemoteTopic(local, userId), { onConflict: 'id' })
              .select('updated_at')
              .single();
            if (error) throw error;
            if (data?.updated_at) {
              await db.topics.update(local.id, { updatedAt: data.updated_at });
            }
          }
        } else if (table === 'flashcards') {
          const local = await db.flashcards.get(item.recordId);
          if (local) {
            const { data, error } = await supabase
              .from('nexum_flashcards')
              .upsert(toRemoteFlashcard(local, userId), { onConflict: 'id' })
              .select('updated_at')
              .single();
            if (error) throw error;
            if (data?.updated_at) {
              await db.flashcards.update(local.id, { updatedAt: data.updated_at });
            }
          }
        } else if (table === 'studySessions') {
          const local = await db.studySessions.get(item.recordId);
          if (local) {
            const { data, error } = await supabase
              .from('nexum_study_sessions')
              .upsert(toRemoteStudySession(local, userId), { onConflict: 'id' })
              .select('updated_at')
              .single();
            if (error) throw error;
            if (data?.updated_at) {
              await db.studySessions.update(local.id, { updatedAt: data.updated_at });
            }
          }
        }

        await db.syncQueue.delete(item.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error de sincronización';
        await db.syncQueue.update(item.id, {
          attempts: item.attempts + 1,
          lastError: message,
        });
        throw err;
      }
    }
  }
}

async function pullFromSupabase(userId: string): Promise<void> {
  if (!isSupabaseConfigured) return;

  const cursorEntry = await db.syncMeta.get('lastSyncAt');
  const since = cursorEntry?.value ?? null;

  const buildQuery = (tableName: string) => {
    let q = supabase.from(tableName).select('*').eq('user_id', userId);
    if (since) {
      q = q.gt('updated_at', since);
    }
    return q;
  };

  const [subjRes, topicRes, cardRes, sessRes, cfgRes] = await Promise.all([
    buildQuery('nexum_subjects'),
    buildQuery('nexum_topics'),
    buildQuery('nexum_flashcards'),
    buildQuery('nexum_study_sessions'),
    buildQuery('nexum_user_config'),
  ]);

  if (subjRes.error) throw subjRes.error;
  if (topicRes.error) throw topicRes.error;
  if (cardRes.error) throw cardRes.error;
  if (sessRes.error) throw sessRes.error;
  if (cfgRes.error) throw cfgRes.error;

  const pendingKeys = new Set((await db.syncQueue.toArray()).map((q) => q.id));
  let maxServerUpdatedAt = since ?? '';

  const trackMax = (ts: string) => {
    if (!maxServerUpdatedAt || ts > maxServerUpdatedAt) {
      maxServerUpdatedAt = ts;
    }
  };

  await db.transaction(
    'rw',
    [db.subjects, db.topics, db.flashcards, db.studySessions, db.userConfig, db.syncMeta],
    async () => {
      for (const row of (subjRes.data ?? []) as RemoteSubjectRow[]) {
        trackMax(row.updated_at);
        if (pendingKeys.has(`subjects:${row.id}`)) continue;
        const existing = await db.subjects.get(row.id);
        if (isNewerOrEqual(row.updated_at, existing?.updatedAt)) {
          await db.subjects.put(fromRemoteSubject(row));
        }
      }

      for (const row of (topicRes.data ?? []) as RemoteTopicRow[]) {
        trackMax(row.updated_at);
        if (pendingKeys.has(`topics:${row.id}`)) continue;
        const existing = await db.topics.get(row.id);
        if (isNewerOrEqual(row.updated_at, existing?.updatedAt)) {
          await db.topics.put(fromRemoteTopic(row));
        }
      }

      for (const row of (cardRes.data ?? []) as RemoteFlashcardRow[]) {
        trackMax(row.updated_at);
        if (pendingKeys.has(`flashcards:${row.id}`)) continue;
        const existing = await db.flashcards.get(row.id);
        if (isNewerOrEqual(row.updated_at, existing?.updatedAt)) {
          await db.flashcards.put(fromRemoteFlashcard(row));
        }
      }

      for (const row of (sessRes.data ?? []) as RemoteStudySessionRow[]) {
        trackMax(row.updated_at);
        if (pendingKeys.has(`studySessions:${row.id}`)) continue;
        const existing = await db.studySessions.get(row.id);
        if (isNewerOrEqual(row.updated_at, existing?.updatedAt)) {
          await db.studySessions.put(fromRemoteStudySession(row));
        }
      }

      for (const row of (cfgRes.data ?? []) as RemoteUserConfigRow[]) {
        trackMax(row.updated_at);
        if (pendingKeys.has('userConfig:default')) continue;
        const existing = await db.userConfig.get('default');
        if (isNewerOrEqual(row.updated_at, existing?.updatedAt)) {
          const mapped = fromRemoteUserConfig(row);
          await db.userConfig.put(mapped);
          applyThemeToDom(mapped.theme);
        }
      }

      const finalCursor = maxServerUpdatedAt || new Date().toISOString();
      await db.syncMeta.put({ key: 'lastSyncAt', value: finalCursor });
      setSyncState({ lastSyncAt: finalCursor });
    }
  );
}

async function seedIfAccountCompletelyEmpty(userId: string): Promise<void> {
  const [seededFlag, subjectCount, configExists] = await Promise.all([
    db.syncMeta.get('seededForUser'),
    db.subjects.count(),
    db.userConfig.get('default'),
  ]);

  if (!configExists) {
    const nowIso = new Date().toISOString();
    const { geminiApiKey: _ignored, ...defaultSyncable } = DEFAULT_USER_CONFIG;
    await db.userConfig.put({ ...defaultSyncable, updatedAt: nowIso });
    await enqueueSyncItem('userConfig', 'default', nowIso);
  }

  if (seededFlag?.value === userId || subjectCount > 0) {
    await db.syncMeta.put({ key: 'seededForUser', value: userId });
    return;
  }

  const seed = createInitialSeedData();
  const nowIso = new Date().toISOString();

  await db.transaction(
    'rw',
    [db.subjects, db.topics, db.flashcards, db.studySessions, db.syncQueue, db.syncMeta],
    async () => {
      for (const s of seed.subjects) {
        await db.subjects.put(s);
        await enqueueSyncItem('subjects', s.id, nowIso);
      }
      for (const t of seed.topics) {
        await db.topics.put(t);
        await enqueueSyncItem('topics', t.id, nowIso);
      }
      for (const f of seed.flashcards) {
        await db.flashcards.put(f);
        await enqueueSyncItem('flashcards', f.id, nowIso);
      }
      for (const sess of seed.studySessions) {
        await db.studySessions.put(sess);
        await enqueueSyncItem('studySessions', sess.id, nowIso);
      }
      await db.syncMeta.put({ key: 'seededForUser', value: userId });
    }
  );
}

export async function syncNow(): Promise<void> {
  if (!currentUserId || !isSupabaseConfigured) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await refreshPendingCount();
    setSyncState({ status: 'offline' });
    return;
  }
  if (isSyncRunning) return;

  isSyncRunning = true;
  setSyncState({ status: 'syncing', errorMessage: null });

  try {
    await pushSyncQueue(currentUserId);
    await pullFromSupabase(currentUserId);
    const remaining = await refreshPendingCount();
    const cursor = await db.syncMeta.get('lastSyncAt');
    setSyncState({
      status: 'idle',
      pendingCount: remaining,
      lastSyncAt: cursor?.value ?? new Date().toISOString(),
      errorMessage: null,
    });
    if (retryTimer) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo sincronizar';
    const remaining = await refreshPendingCount();
    setSyncState({
      status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
      pendingCount: remaining,
      errorMessage: message,
    });
    scheduleRetry();
  } finally {
    isSyncRunning = false;
  }
}

function scheduleDebouncedPush(): void {
  void refreshPendingCount();
  if (syncScheduledTimer) {
    window.clearTimeout(syncScheduledTimer);
  }
  syncScheduledTimer = window.setTimeout(() => {
    syncScheduledTimer = null;
    void syncNow();
  }, 450);
}

function scheduleRetry(): void {
  if (retryTimer) return;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void syncNow();
  }, 8_000);
}

function startRealtimeSubscription(userId: string): void {
  stopRealtimeSubscription();
  if (!isSupabaseConfigured) return;

  realtimeChannel = supabase
    .channel(`nexum_realtime_${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nexum_subjects', filter: `user_id=eq.${userId}` },
      () => void syncNow()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nexum_topics', filter: `user_id=eq.${userId}` },
      () => void syncNow()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nexum_flashcards', filter: `user_id=eq.${userId}` },
      () => void syncNow()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'nexum_study_sessions',
        filter: `user_id=eq.${userId}`,
      },
      () => void syncNow()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'nexum_user_config', filter: `user_id=eq.${userId}` },
      () => void syncNow()
    )
    .subscribe();
}

function stopRealtimeSubscription(): void {
  if (realtimeChannel) {
    void supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

export async function bootstrapUserSync(userId: string): Promise<void> {
  if (currentUserId === userId && bootstrapPromise) {
    return bootstrapPromise;
  }

  currentUserId = userId;
  bootstrapPromise = (async () => {
    const previousUser = await db.syncMeta.get('activeUserId');
    if (previousUser && previousUser.value !== userId) {
      // Aislamiento estricto si otra cuenta había iniciado sesión en el mismo navegador
      await clearUserTablesOnly();
    }
    await db.syncMeta.put({ key: 'activeUserId', value: userId });

    const lastSync = await db.syncMeta.get('lastSyncAt');
    await refreshPendingCount();
    setSyncState({ lastSyncAt: lastSync?.value ?? null });

    if (typeof navigator === 'undefined' || navigator.onLine) {
      setSyncState({ status: 'syncing', errorMessage: null });
      try {
        await pushSyncQueue(userId);
        await pullFromSupabase(userId);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error inicial de sincronización';
        setSyncState({ status: 'error', errorMessage: message });
      }
    } else {
      setSyncState({ status: 'offline' });
    }

    // Solo siembra los datos ADE si tras el Pull la cuenta está vacía en remoto y local
    await seedIfAccountCompletelyEmpty(userId);

    const pendingAfterSeed = await refreshPendingCount();
    if (pendingAfterSeed > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
      await syncNow();
    } else if (syncState.status === 'syncing') {
      setSyncState({ status: 'idle' });
    }

    const cfg = await db.userConfig.get('default');
    if (cfg?.theme) {
      applyThemeToDom(cfg.theme);
    }

    startRealtimeSubscription(userId);
  })();

  return bootstrapPromise;
}

async function clearUserTablesOnly(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.subjects,
      db.topics,
      db.flashcards,
      db.studySessions,
      db.userConfig,
      db.syncQueue,
      db.syncMeta,
    ],
    async () => {
      await db.subjects.clear();
      await db.topics.clear();
      await db.flashcards.clear();
      await db.studySessions.clear();
      await db.userConfig.clear();
      await db.syncQueue.clear();
      await db.syncMeta.clear();
    }
  );
}

export async function teardownSyncAndSignOut(): Promise<void> {
  stopRealtimeSubscription();
  currentUserId = null;
  bootstrapPromise = null;
  if (syncScheduledTimer) {
    window.clearTimeout(syncScheduledTimer);
    syncScheduledTimer = null;
  }
  if (retryTimer) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
  await clearUserTablesOnly();
  setSyncState({
    status: 'idle',
    lastSyncAt: null,
    pendingCount: 0,
    errorMessage: null,
  });
  await supabase.auth.signOut();
}

// Conectar el trigger automático de database.ts y eventos globales de red/visibilidad
registerSyncTrigger(scheduleDebouncedPush);

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    setSyncState({ status: 'idle' });
    void syncNow();
  });
  window.addEventListener('offline', () => {
    setSyncState({ status: 'offline' });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void syncNow();
    }
  });
}
