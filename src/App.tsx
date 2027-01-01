import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BookOpen,
  CheckCircle2,
  Cloud,
  Layers,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar } from './components/layout/Sidebar';
import {
  applyThemeToDom,
  db,
  saveUserConfig,
  useActiveFlashcards,
  useActiveStudySessions,
  useActiveSubjects,
  useActiveTopics,
  useUserConfig,
} from './db/database';
import { supabase } from './db/supabaseClient';
import {
  bootstrapUserSync,
  syncNow,
  teardownSyncAndSignOut,
  useSyncState,
} from './db/sync';
import { useHashRoute } from './hooks/useHashRoute';
import { APP_PUBLISHED_AT, APP_VERSION } from './types/study';

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [cachedOfflineUserId, setCachedOfflineUserId] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [syncBootstrapping, setSyncBootstrapping] = useState(false);
  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);

  const { route, navigate } = useHashRoute();
  const subjects = useActiveSubjects() ?? [];
  const topics = useActiveTopics() ?? [];
  const flashcards = useActiveFlashcards() ?? [];
  const studySessions = useActiveStudySessions() ?? [];
  const userConfig = useUserConfig();
  const syncState = useSyncState();

  useEffect(() => {
    applyThemeToDom(userConfig.theme);
  }, [userConfig.theme]);

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      try {
        const [{ data }, activeLocalUser] = await Promise.all([
          supabase.auth.getSession(),
          db.syncMeta.get('activeUserId'),
        ]);
        if (!mounted) return;
        setSession(data.session);
        if (!data.session && activeLocalUser?.value && !navigator.onLine) {
          setCachedOfflineUserId(activeLocalUser.value);
        }
      } finally {
        if (mounted) {
          setAuthChecking(false);
        }
      }
    };

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        setCachedOfflineUserId(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const effectiveUserId = session?.user.id ?? cachedOfflineUserId;

  useEffect(() => {
    if (!effectiveUserId) return;
    let cancelled = false;
    setSyncBootstrapping(true);
    bootstrapUserSync(effectiveUserId).finally(() => {
      if (!cancelled) {
        setSyncBootstrapping(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [effectiveUserId]);

  const handleToggleTheme = () => {
    const nextTheme = userConfig.theme === 'dark' ? 'light' : 'dark';
    void saveUserConfig({ theme: nextTheme });
  };

  const handleCreateSubjectPlaceholder = () => {
    setPhaseNotice(
      'El modal de creación y edición de asignaturas (SubjectModal.tsx) se habilita en la Fase 2.'
    );
    window.setTimeout(() => setPhaseNotice(null), 4000);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#09090B]">
        <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!effectiveUserId) {
    return <AuthScreen />;
  }

  const activeSubject =
    route.page === 'subject'
      ? subjects.find((s) => s.id === route.subjectId)
      : undefined;
  const activeSubjectTopics =
    route.page === 'subject'
      ? topics.filter((t) => t.subjectId === route.subjectId)
      : [];

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
      <Sidebar
        route={route}
        onNavigate={navigate}
        subjects={subjects}
        onCreateSubject={handleCreateSubjectPlaceholder}
        theme={userConfig.theme}
        onToggleTheme={handleToggleTheme}
        syncState={syncState}
        userEmail={session?.user.email}
      />

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Cabecera compacta móvil */}
        <header className="no-print md:hidden h-13 px-4 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] flex items-center justify-between sticky top-0 z-30">
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="flex items-baseline gap-0.5 font-bold tracking-tight text-lg"
          >
            <span>nexum</span>
            <span className="text-blue-500">.</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              title="Sincronizar con Supabase"
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RefreshCw
                className={`w-4 h-4 ${syncState.status === 'syncing' ? 'animate-spin text-blue-500' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Cambiar tema"
              className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {userConfig.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Contenido principal (Cimientos Fase 1 verificables en vivo) */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {phaseNotice && (
            <div className="mb-4 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-600 dark:text-blue-400">
              {phaseNotice}
            </div>
          )}

          {syncBootstrapping ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <p className="text-sm">Sincronizando espacio de estudio...</p>
            </div>
          ) : route.page === 'subject' ? (
            <div className="space-y-6">
              {activeSubject ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: activeSubject.color }}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h1 className="text-xl font-semibold tracking-tight">
                            {activeSubject.name}
                          </h1>
                          {activeSubject.code && (
                            <span className="px-2 py-0.5 text-xs font-mono rounded-md border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500">
                              {activeSubject.code}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Examen: {activeSubject.examDate} · Peso: {activeSubject.examWeightPercent}% ·{' '}
                          {activeSubject.type === 'quantitative'
                            ? 'Cuantitativa / Técnica'
                            : 'Teórica / Jurídica'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h2 className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                      Temas sincronizados en IndexedDB + Supabase ({activeSubjectTopics.length})
                    </h2>
                    {activeSubjectTopics.map((topic) => (
                      <div
                        key={topic.id}
                        className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{topic.title}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Estado: <span className="font-mono">{topic.status}</span> · Fórmulas:{' '}
                            {topic.keyFormulas.length} · Subtareas: {topic.subTasks.length}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-zinc-500">Asignatura no encontrada.</p>
              )}
            </div>
          ) : route.page === 'settings' ? (
            <div className="space-y-6 max-w-xl">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Ajustes y Sincronización</h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                  Estado base de la Fase 1 (la configuración completa de Gemini, Pomodoro y Backup JSON se completa en la Fase 5).
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                      Cuenta Supabase
                    </p>
                    <p className="text-sm font-medium mt-0.5">
                      {session?.user.email ?? 'Sesión local offline'}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <Cloud className="w-3.5 h-3.5" />
                    {syncState.status === 'syncing'
                      ? 'Sincronizando...'
                      : syncState.status === 'offline'
                      ? 'Offline'
                      : 'Conectado'}
                  </span>
                </div>

                <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1">
                  <p>
                    Última sincronización:{' '}
                    {syncState.lastSyncAt
                      ? new Date(syncState.lastSyncAt).toLocaleString('es-ES')
                      : 'Pendiente'}
                  </p>
                  <p>Cola pendiente: {syncState.pendingCount} operaciones</p>
                  <p>
                    Versión: <span className="font-mono">{APP_VERSION}</span> ({APP_PUBLISHED_AT})
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void syncNow()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncState.status === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>Sincronizar ahora</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void teardownSyncAndSignOut()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Fase 1 Completada · Arquitectura Local-First + Supabase</span>
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight">
                    {route.page === 'flashcards'
                      ? 'Flashcards & Repetición Espaciada'
                      : route.page === 'analytics'
                      ? 'Analítica & Temporizador Deep Work'
                      : 'Command Center · Nexum ADE'}
                  </h1>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    Persistencia Dexie.js, autenticación y sincronización en tiempo real con Supabase listas.
                  </p>
                </div>
              </div>

              {/* Resumen vivo de las tablas sembradas */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Asignaturas</p>
                  <p className="text-2xl font-semibold mt-1 tabular-nums">{subjects.length}</p>
                </div>
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Temas cargados</p>
                  <p className="text-2xl font-semibold mt-1 tabular-nums">{topics.length}</p>
                </div>
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Flashcards SM-2</p>
                  <p className="text-2xl font-semibold mt-1 tabular-nums">{flashcards.length}</p>
                </div>
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Sesiones registradas</p>
                  <p className="text-2xl font-semibold mt-1 tabular-nums">
                    {studySessions.length}
                  </p>
                </div>
              </div>

              {/* Tarjetas de las asignaturas semilla */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {subjects.map((subject) => {
                  const subjTopics = topics.filter((t) => t.subjectId === subject.id);
                  const subjCards = flashcards.filter((f) => f.subjectId === subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      onClick={() =>
                        navigate({ page: 'subject', subjectId: subject.id, tab: 'syllabus' })
                      }
                      className="text-left rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: subject.color }}
                        />
                        <span className="text-xs font-mono text-zinc-400">
                          Examen: {subject.examDate}
                        </span>
                      </div>
                      <h3 className="font-semibold text-base">{subject.name}</h3>
                      <div className="mt-3 flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5" />
                          {subjTopics.length} temas
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5" />
                          {subjCards.length} flashcards
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>

      <MobileNav
        route={route}
        onNavigate={navigate}
        subjects={subjects}
        onCreateSubject={handleCreateSubjectPlaceholder}
      />
    </div>
  );
};

export default App;
