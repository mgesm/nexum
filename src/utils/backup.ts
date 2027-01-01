import {
  DEFAULT_USER_CONFIG,
  applyThemeToDom,
  db,
  enqueueSyncItem,
} from '../db/database';
import { syncNow } from '../db/sync';
import type {
  Flashcard,
  StudySession,
  Subject,
  Topic,
  UserConfig,
} from '../types/study';
import { toLocalDateString } from './planner';

export interface NexumBackupPayload {
  app: 'nexum';
  version: 1;
  exportedAt: string;
  data: {
    subjects: Subject[];
    topics: Topic[];
    flashcards: Flashcard[];
    studySessions: StudySession[];
    userConfig: Omit<UserConfig, 'geminiApiKey'>;
  };
}

export interface BackupPreview {
  exportedAt: string;
  subjectsCount: number;
  topicsCount: number;
  flashcardsCount: number;
  sessionsCount: number;
  payload: NexumBackupPayload;
}

/**
 * Exporta todas las colecciones de Dexie en un JSON descargable.
 * Por seguridad, `geminiApiKey` se excluye siempre del archivo de backup.
 */
export async function exportBackupJson(): Promise<{ fileName: string; totalRecords: number }> {
  const [subjects, topics, flashcards, studySessions, storedConfig] = await Promise.all([
    db.subjects.toArray(),
    db.topics.toArray(),
    db.flashcards.toArray(),
    db.studySessions.toArray(),
    db.userConfig.get('default'),
  ]);

  const { geminiApiKey: _excluded, ...defaultSyncable } = DEFAULT_USER_CONFIG;
  const userConfig: Omit<UserConfig, 'geminiApiKey'> = {
    ...defaultSyncable,
    ...storedConfig,
    id: 'default',
  };

  const payload: NexumBackupPayload = {
    app: 'nexum',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      subjects: subjects.filter((s) => !s.deletedAt),
      topics: topics.filter((t) => !t.deletedAt),
      flashcards: flashcards.filter((f) => !f.deletedAt),
      studySessions: studySessions.filter((sess) => !sess.deletedAt),
      userConfig,
    },
  };

  const fileName = `nexum-backup-${toLocalDateString(new Date())}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  const totalRecords =
    payload.data.subjects.length +
    payload.data.topics.length +
    payload.data.flashcards.length +
    payload.data.studySessions.length;

  return { fileName, totalRecords };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Lee y valida estrictamente un archivo JSON de backup antes de tocar IndexedDB.
 */
export async function parseAndValidateBackupFile(file: File): Promise<BackupPreview> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('El archivo de backup es demasiado grande (máx. 20 MB).');
  }

  const rawText = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('El archivo seleccionado no es un JSON válido.');
  }

  if (!isObject(parsed)) {
    throw new Error('Estructura de backup inválida.');
  }

  const rawData = isObject(parsed.data) ? parsed.data : parsed;

  const subjects = Array.isArray(rawData.subjects) ? rawData.subjects : null;
  const topics = Array.isArray(rawData.topics) ? rawData.topics : null;
  const flashcards = Array.isArray(rawData.flashcards) ? rawData.flashcards : null;
  const studySessions = Array.isArray(rawData.studySessions)
    ? rawData.studySessions
    : [];

  if (!subjects || !topics || !flashcards) {
    throw new Error(
      'El archivo JSON no contiene las colecciones requeridas (subjects, topics, flashcards).'
    );
  }

  // Validación mínima de integridad de registros
  for (const s of subjects) {
    if (!isObject(s) || typeof s.id !== 'string' || typeof s.name !== 'string') {
      throw new Error('Se detectó una asignatura inválida en el backup.');
    }
  }
  for (const t of topics) {
    if (
      !isObject(t) ||
      typeof t.id !== 'string' ||
      typeof t.subjectId !== 'string' ||
      typeof t.title !== 'string'
    ) {
      throw new Error('Se detectó un tema inválido en el backup.');
    }
  }
  for (const f of flashcards) {
    if (
      !isObject(f) ||
      typeof f.id !== 'string' ||
      typeof f.front !== 'string' ||
      typeof f.back !== 'string'
    ) {
      throw new Error('Se detectó una flashcard inválida en el backup.');
    }
  }
  for (const sess of studySessions) {
    if (
      !isObject(sess) ||
      typeof sess.id !== 'string' ||
      typeof sess.subjectId !== 'string'
    ) {
      throw new Error('Se detectó una sesión de estudio inválida en el backup.');
    }
  }

  const { geminiApiKey: _ignored, ...defaultSyncable } = DEFAULT_USER_CONFIG;
  const incomingConfig = isObject(rawData.userConfig) ? rawData.userConfig : {};

  // Nunca permitir que un backup sobrescriba geminiApiKey local
  const sanitizedConfig: Omit<UserConfig, 'geminiApiKey'> = {
    ...defaultSyncable,
    geminiModel:
      typeof incomingConfig.geminiModel === 'string' && incomingConfig.geminiModel.trim()
        ? incomingConfig.geminiModel.trim()
        : defaultSyncable.geminiModel,
    pomodoroWorkMin:
      typeof incomingConfig.pomodoroWorkMin === 'number' &&
      incomingConfig.pomodoroWorkMin > 0
        ? Math.round(incomingConfig.pomodoroWorkMin)
        : defaultSyncable.pomodoroWorkMin,
    pomodoroBreakMin:
      typeof incomingConfig.pomodoroBreakMin === 'number' &&
      incomingConfig.pomodoroBreakMin >= 0
        ? Math.round(incomingConfig.pomodoroBreakMin)
        : defaultSyncable.pomodoroBreakMin,
    dailyGoalMinutes:
      typeof incomingConfig.dailyGoalMinutes === 'number' &&
      incomingConfig.dailyGoalMinutes > 0
        ? Math.round(incomingConfig.dailyGoalMinutes)
        : defaultSyncable.dailyGoalMinutes,
    theme: incomingConfig.theme === 'light' ? 'light' : 'dark',
    examOverrides: isObject(incomingConfig.examOverrides)
      ? (incomingConfig.examOverrides as UserConfig['examOverrides'])
      : {},
    id: 'default',
  };

  const payload: NexumBackupPayload = {
    app: 'nexum',
    version: 1,
    exportedAt:
      typeof parsed.exportedAt === 'string'
        ? parsed.exportedAt
        : new Date().toISOString(),
    data: {
      subjects: subjects as Subject[],
      topics: topics as Topic[],
      flashcards: flashcards as Flashcard[],
      studySessions: studySessions as StudySession[],
      userConfig: sanitizedConfig,
    },
  };

  return {
    exportedAt: payload.exportedAt,
    subjectsCount: payload.data.subjects.length,
    topicsCount: payload.data.topics.length,
    flashcardsCount: payload.data.flashcards.length,
    sessionsCount: payload.data.studySessions.length,
    payload,
  };
}

/**
 * Restaura atómicamente el backup en Dexie.
 * Los registros existentes que no estén en el backup se marcan como borrado lógico (`deletedAt`)
 * para que la eliminación también se propague a otros dispositivos vía Supabase.
 */
export async function applyBackupPayload(payload: NexumBackupPayload): Promise<void> {
  const nowIso = new Date().toISOString();

  await db.transaction(
    'rw',
    [
      db.subjects,
      db.topics,
      db.flashcards,
      db.studySessions,
      db.userConfig,
      db.syncQueue,
    ],
    async () => {
      const incomingSubjectIds = new Set(payload.data.subjects.map((s) => s.id));
      const incomingTopicIds = new Set(payload.data.topics.map((t) => t.id));
      const incomingCardIds = new Set(payload.data.flashcards.map((f) => f.id));
      const incomingSessionIds = new Set(payload.data.studySessions.map((s) => s.id));

      // Borrado lógico de registros ausentes en el backup para propagar a Supabase
      const existingSubjects = await db.subjects.toArray();
      for (const s of existingSubjects) {
        if (!incomingSubjectIds.has(s.id) && !s.deletedAt) {
          await db.subjects.put({ ...s, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('subjects', s.id, nowIso);
        }
      }

      const existingTopics = await db.topics.toArray();
      for (const t of existingTopics) {
        if (!incomingTopicIds.has(t.id) && !t.deletedAt) {
          await db.topics.put({ ...t, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('topics', t.id, nowIso);
        }
      }

      const existingCards = await db.flashcards.toArray();
      for (const f of existingCards) {
        if (!incomingCardIds.has(f.id) && !f.deletedAt) {
          await db.flashcards.put({ ...f, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('flashcards', f.id, nowIso);
        }
      }

      const existingSessions = await db.studySessions.toArray();
      for (const sess of existingSessions) {
        if (!incomingSessionIds.has(sess.id) && !sess.deletedAt) {
          await db.studySessions.put({ ...sess, updatedAt: nowIso, deletedAt: nowIso });
          await enqueueSyncItem('studySessions', sess.id, nowIso);
        }
      }

      // Restaurar todos los registros del backup
      for (const s of payload.data.subjects) {
        await db.subjects.put({
          ...s,
          updatedAt: nowIso,
          deletedAt: null,
        });
        await enqueueSyncItem('subjects', s.id, nowIso);
      }

      for (const t of payload.data.topics) {
        await db.topics.put({
          ...t,
          keyFormulas: Array.isArray(t.keyFormulas) ? t.keyFormulas : [],
          subTasks: Array.isArray(t.subTasks) ? t.subTasks : [],
          updatedAt: nowIso,
          deletedAt: null,
        });
        await enqueueSyncItem('topics', t.id, nowIso);
      }

      for (const f of payload.data.flashcards) {
        await db.flashcards.put({
          ...f,
          updatedAt: nowIso,
          deletedAt: null,
        });
        await enqueueSyncItem('flashcards', f.id, nowIso);
      }

      for (const sess of payload.data.studySessions) {
        await db.studySessions.put({
          ...sess,
          updatedAt: nowIso,
          deletedAt: null,
        });
        await enqueueSyncItem('studySessions', sess.id, nowIso);
      }

      const restoredConfig: Omit<UserConfig, 'geminiApiKey'> = {
        ...payload.data.userConfig,
        id: 'default',
        updatedAt: nowIso,
      };
      await db.userConfig.put(restoredConfig);
      await enqueueSyncItem('userConfig', 'default', nowIso);
      applyThemeToDom(restoredConfig.theme);
    }
  );

  // Propagar de inmediato a Supabase si hay conexión
  void syncNow();
}
