import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Cloud,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Timer,
} from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar } from './components/layout/Sidebar';
import { SubjectModal } from './components/subjects/SubjectModal';
import { ZenModeOverlay } from './components/timer/ZenModeOverlay';
import { formatTimerClock, TimerProvider, useTimer } from './context/TimerContext';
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
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import { APP_PUBLISHED_AT, APP_VERSION, type Subject } from './types/study';

const MobileTimerPill: React.FC = () => {
  const timer = useTimer();
  if (!timer.isRunning) return null;
  return (
    <button
      type="button"
      onClick={() => timer.setZenModeOpen(true)}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-mono font-semibold tabular-nums"
      title="Abrir Modo Zen"
    >
      <Timer className="w-3 h-3 animate-pulse" />
      <span>{formatTimerClock(timer.displaySeconds)}</span>
    </button>
  );
};

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [cachedOfflineUserId, setCachedOfflineUserId] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [syncBootstrapping, setSyncBootstrapping] = useState(false);

  // Estado del modal CRUD de asignaturas
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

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

  const handleOpenCreateSubject = () => {
    setEditingSubject(null);
    setSubjectModalOpen(true);
  };

  const handleOpenEditSubject = (subject: Subject) => {
    setEditingSubject(subject);
    setSubjectModalOpen(true);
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
  const activeSubjectCards =
    route.page === 'subject'
      ? flashcards.filter((f) => f.subjectId === route.subjectId)
      : [];

  return (
    <TimerProvider subjects={subjects} userConfig={userConfig}>
      <div className="min-h-screen flex bg-[#FAFAFA] text-[#09090B] dark:bg-[#09090B] dark:text-[#FAFAFA]">
        <Sidebar
          route={route}
          onNavigate={navigate}
          subjects={subjects}
          onCreateSubject={handleOpenCreateSubject}
          theme={userConfig.theme}
          onToggleTheme={handleToggleTheme}
          syncState={syncState}
          userEmail={session?.user.email}
        />

        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
          {/* Cabecera compacta móvil */}
          <header className="no-print md:hidden h-13 px-4 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] flex items-center justify-between gap-2 sticky top-0 z-30">
            <button
              type="button"
              onClick={() => navigate({ page: 'dashboard' })}
              className="flex items-baseline gap-0.5 font-bold tracking-tight text-lg"
            >
              <span>nexum</span>
              <span className="text-blue-500">.</span>
            </button>

            <div className="flex items-center gap-1.5">
              <MobileTimerPill />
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

          {/* Contenido principal */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {syncBootstrapping ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                <p className="text-sm">Sincronizando espacio de estudio...</p>
              </div>
            ) : route.page === 'dashboard' ? (
              <DashboardPage
                subjects={subjects}
                topics={topics}
                flashcards={flashcards}
                studySessions={studySessions}
                userConfig={userConfig}
                onNavigate={navigate}
                onCreateSubject={handleOpenCreateSubject}
                onEditSubject={handleOpenEditSubject}
              />
            ) : route.page === 'subject' ? (
              activeSubject ? (
                <SubjectDetailPage
                  subject={activeSubject}
                  topics={activeSubjectTopics}
                  flashcards={activeSubjectCards}
                  userConfig={userConfig}
                  activeTab={route.tab}
                  selectedTopicId={route.topicId}
                  onNavigate={navigate}
                  onEditSubject={handleOpenEditSubject}
                />
              ) : (
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-3">
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    La asignatura seleccionada no existe o ha sido eliminada.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dashboard' })}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    Volver al Command Center
                  </button>
                </div>
              )
            ) : route.page === 'flashcards' ? (
              <FlashcardsPage
                subjects={subjects}
                topics={topics}
                flashcards={flashcards}
                initialSubjectId={route.subjectId}
                onNavigate={navigate}
              />
            ) : route.page === 'analytics' ? (
              <AnalyticsPage
                subjects={subjects}
                topics={topics}
                studySessions={studySessions}
                theme={userConfig.theme}
              />
            ) : (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Ajustes y Sincronización</h1>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    La configuración completa de Gemini, tiempos Pomodoro y Backup JSON se activa en la Fase 5.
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
            )}
          </main>
        </div>

        <MobileNav
          route={route}
          onNavigate={navigate}
          subjects={subjects}
          onCreateSubject={handleOpenCreateSubject}
        />

        <ZenModeOverlay subjects={subjects} topics={topics} />

        <SubjectModal
          isOpen={subjectModalOpen}
          initialSubject={editingSubject}
          onClose={() => setSubjectModalOpen(false)}
          onSaved={(saved) => {
            if (!editingSubject) {
              navigate({ page: 'subject', subjectId: saved.id, tab: 'syllabus' });
            }
          }}
          onDeleted={(deletedId) => {
            if (route.page === 'subject' && route.subjectId === deletedId) {
              navigate({ page: 'dashboard' });
            }
          }}
        />
      </div>
    </TimerProvider>
  );
};

export default App;
