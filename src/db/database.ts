import Dexie, { type Table } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import type {
  ExamOverride,
  Flashcard,
  LocalSecretEntry,
  StudySession,
  Subject,
  SyncEntityTable,
  SyncMetaEntry,
  SyncQueueItem,
  Topic,
  UserConfig,
} from '../types/study';

export const DEFAULT_USER_CONFIG: UserConfig = {
  id: 'default',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  pomodoroWorkMin: 50,
  pomodoroBreakMin: 10,
  dailyGoalMinutes: 180,
  theme: 'dark',
  examOverrides: {},
};

export class NexumDB extends Dexie {
  subjects!: Table<Subject, string>;
  topics!: Table<Topic, string>;
  flashcards!: Table<Flashcard, string>;
  studySessions!: Table<StudySession, string>;
  userConfig!: Table<Omit<UserConfig, 'geminiApiKey'>, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  syncMeta!: Table<SyncMetaEntry, string>;
  localSecrets!: Table<LocalSecretEntry, string>;

  constructor() {
    super('NexumStudyDB');
    this.version(1).stores({
      subjects: 'id, name, type, examDate, createdAt, deletedAt',
      topics: 'id, subjectId, order, status, lastReviewedAt, deletedAt',
      flashcards: 'id, subjectId, topicId, nextReviewDate, deletedAt',
      studySessions: 'id, subjectId, topicId, startedAt, completedAt, deletedAt',
      userConfig: 'id',
      syncQueue: 'id, table, updatedAt',
      syncMeta: 'key',
      localSecrets: 'key',
    });
  }
}

export const db = new NexumDB();

// Callback opcional registrado por sync.ts para disparar push inmediato sin dependencia circular
let onSyncEnqueuedCallback: (() => void) | null = null;

export function registerSyncTrigger(fn: () => void): void {
  onSyncEnqueuedCallback = fn;
}

export async function enqueueSyncItem(
  table: SyncEntityTable,
  recordId: string,
  updatedAt: string
): Promise<void> {
  await db.syncQueue.put({
    id: `${table}:${recordId}`,
    table,
    recordId,
    updatedAt,
    attempts: 0,
  });
}

function notifySync(): void {
  if (onSyncEnqueuedCallback) {
    onSyncEnqueuedCallback();
  }
}

export function applyThemeToDom(theme: 'dark' | 'light'): void {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  try {
    localStorage.setItem('nexum_theme', theme);
  } catch {
    // ignore storage quota errors
  }
}

// --- Helpers CRUD Transaccionales (Local-First + Encolado Sync) ---

export async function saveSubject(subject: Subject): Promise<void> {
  const nowIso = new Date().toISOString();
  const record: Subject = {
    ...subject,
    updatedAt: nowIso,
    deletedAt: subject.deletedAt ?? null,
  };
  await db.transaction('rw', db.subjects, db.syncQueue, async () => {
    await db.subjects.put(record);
    await enqueueSyncItem('subjects', record.id, nowIso);
  });
  notifySync();
}

export async function softDeleteSubject(subjectId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction(
    'rw',
    [db.subjects, db.topics, db.flashcards, db.studySessions, db.syncQueue],
    async () => {
      const subject = await db.subjects.get(subjectId);
      if (!subject) return;

      await db.subjects.put({ ...subject, updatedAt: nowIso, deletedAt: nowIso });
      await enqueueSyncItem('subjects', subjectId, nowIso);

      const topics = await db.topics.where('subjectId').equals(subjectId).toArray();
      for (const topic of topics) {
        if (!topic.deletedAt) {
          await db.topics.put({ ...topic, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('topics', topic.id, nowIso);
        }
      }

      const cards = await db.flashcards.where('subjectId').equals(subjectId).toArray();
      for (const card of cards) {
        if (!card.deletedAt) {
          await db.flashcards.put({ ...card, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('flashcards', card.id, nowIso);
        }
      }

      const sessions = await db.studySessions.where('subjectId').equals(subjectId).toArray();
      for (const session of sessions) {
        if (!session.deletedAt) {
          await db.studySessions.put({ ...session, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('studySessions', session.id, nowIso);
        }
      }
    }
  );
  notifySync();
}

export async function saveTopic(topic: Topic): Promise<void> {
  const nowIso = new Date().toISOString();
  const record: Topic = {
    ...topic,
    updatedAt: nowIso,
    deletedAt: topic.deletedAt ?? null,
  };
  await db.transaction('rw', db.topics, db.syncQueue, async () => {
    await db.topics.put(record);
    await enqueueSyncItem('topics', record.id, nowIso);
  });
  notifySync();
}

export async function softDeleteTopic(topicId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', [db.topics, db.flashcards, db.syncQueue], async () => {
    const topic = await db.topics.get(topicId);
    if (!topic) return;

    await db.topics.put({ ...topic, updatedAt: nowIso, deletedAt: nowIso });
    await enqueueSyncItem('topics', topicId, nowIso);

    const cards = await db.flashcards.where('topicId').equals(topicId).toArray();
    for (const card of cards) {
      if (!card.deletedAt) {
        await db.flashcards.put({ ...card, updatedAt: nowIso, deletedAt: nowIso });
        await enqueueSyncItem('flashcards', card.id, nowIso);
      }
    }
  });
  notifySync();
}

export async function saveFlashcard(card: Flashcard): Promise<void> {
  const nowIso = new Date().toISOString();
  const record: Flashcard = {
    ...card,
    updatedAt: nowIso,
    deletedAt: card.deletedAt ?? null,
  };
  await db.transaction('rw', db.flashcards, db.syncQueue, async () => {
    await db.flashcards.put(record);
    await enqueueSyncItem('flashcards', record.id, nowIso);
  });
  notifySync();
}

export async function saveFlashcardsBatch(cards: Flashcard[]): Promise<void> {
  if (cards.length === 0) return;
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.flashcards, db.syncQueue, async () => {
    for (const card of cards) {
      const record: Flashcard = {
        ...card,
        updatedAt: nowIso,
        deletedAt: card.deletedAt ?? null,
      };
      await db.flashcards.put(record);
      await enqueueSyncItem('flashcards', record.id, nowIso);
    }
  });
  notifySync();
}

export async function softDeleteFlashcard(cardId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.flashcards, db.syncQueue, async () => {
    const card = await db.flashcards.get(cardId);
    if (!card) return;
    await db.flashcards.put({ ...card, updatedAt: nowIso, deletedAt: nowIso });
    await enqueueSyncItem('flashcards', cardId, nowIso);
  });
  notifySync();
}

export async function saveStudySession(session: StudySession): Promise<void> {
  const nowIso = new Date().toISOString();
  const record: StudySession = {
    ...session,
    updatedAt: nowIso,
    deletedAt: session.deletedAt ?? null,
  };
  await db.transaction('rw', db.studySessions, db.syncQueue, async () => {
    await db.studySessions.put(record);
    await enqueueSyncItem('studySessions', record.id, nowIso);
  });
  notifySync();
}

export async function getEffectiveUserConfig(): Promise<UserConfig> {
  const [stored, apiKeySecret] = await Promise.all([
    db.userConfig.get('default'),
    db.localSecrets.get('geminiApiKey'),
  ]);
  return {
    ...DEFAULT_USER_CONFIG,
    ...stored,
    id: 'default',
    geminiApiKey: apiKeySecret?.value ?? '',
  };
}

export async function saveUserConfig(patch: Partial<UserConfig>): Promise<void> {
  const nowIso = new Date().toISOString();
  const { geminiApiKey, ...syncablePatch } = patch;

  if (geminiApiKey !== undefined) {
    // ESTRICTAMENTE LOCAL: nunca entra en userConfig ni en syncQueue
    await db.localSecrets.put({ key: 'geminiApiKey', value: geminiApiKey.trim() });
  }

  if (Object.keys(syncablePatch).length > 0) {
    await db.transaction('rw', db.userConfig, db.syncQueue, async () => {
      const current = await db.userConfig.get('default');
      const { geminiApiKey: _ignored, ...defaultSyncable } = DEFAULT_USER_CONFIG;
      const updated = {
        ...defaultSyncable,
        ...current,
        ...syncablePatch,
        id: 'default' as const,
        updatedAt: nowIso,
      };
      await db.userConfig.put(updated);
      await enqueueSyncItem('userConfig', 'default', nowIso);
      if (updated.theme) {
        applyThemeToDom(updated.theme);
      }
    });
    notifySync();
  }
}

export async function upsertExamOverride(
  overrideKey: string,
  override: ExamOverride
): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.userConfig, db.syncQueue, async () => {
    const current = await db.userConfig.get('default');
    const { geminiApiKey: _ignored, ...defaultSyncable } = DEFAULT_USER_CONFIG;
    const prevMap = current?.examOverrides ?? {};
    const updated = {
      ...defaultSyncable,
      ...current,
      examOverrides: {
        ...prevMap,
        [overrideKey]: {
          ...override,
          updatedAt: nowIso,
        },
      },
      id: 'default' as const,
      updatedAt: nowIso,
    };
    await db.userConfig.put(updated);
    await enqueueSyncItem('userConfig', 'default', nowIso);
  });
  notifySync();
}

export async function deleteExamOverride(overrideKey: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', db.userConfig, db.syncQueue, async () => {
    const current = await db.userConfig.get('default');
    const { geminiApiKey: _ignored, ...defaultSyncable } = DEFAULT_USER_CONFIG;
    const nextMap = { ...(current?.examOverrides ?? {}) };
    delete nextMap[overrideKey];
    const updated = {
      ...defaultSyncable,
      ...current,
      examOverrides: nextMap,
      id: 'default' as const,
      updatedAt: nowIso,
    };
    await db.userConfig.put(updated);
    await enqueueSyncItem('userConfig', 'default', nowIso);
  });
  notifySync();
}

// --- Hooks Reactivos (filtrando borrados lógicos) ---

export function useActiveSubjects(): Subject[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.subjects.toArray();
    return all
      .filter((s) => !s.deletedAt)
      .sort((a, b) => a.examDate.localeCompare(b.examDate));
  }, []);
}

export function useActiveTopics(subjectId?: string): Topic[] | undefined {
  return useLiveQuery(async () => {
    const all = subjectId
      ? await db.topics.where('subjectId').equals(subjectId).toArray()
      : await db.topics.toArray();
    return all
      .filter((t) => !t.deletedAt)
      .sort((a, b) => a.order - b.order);
  }, [subjectId]);
}

export function useActiveFlashcards(subjectId?: string): Flashcard[] | undefined {
  return useLiveQuery(async () => {
    const all = subjectId
      ? await db.flashcards.where('subjectId').equals(subjectId).toArray()
      : await db.flashcards.toArray();
    return all.filter((f) => !f.deletedAt);
  }, [subjectId]);
}

export function useActiveStudySessions(): StudySession[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.studySessions.toArray();
    return all
      .filter((s) => !s.deletedAt)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }, []);
}

export function useUserConfig(): UserConfig {
  const result = useLiveQuery(async () => getEffectiveUserConfig(), []);
  return result ?? DEFAULT_USER_CONFIG;
}
