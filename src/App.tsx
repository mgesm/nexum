import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Loader2,
  Moon,
  RefreshCw,
  Sun,
  Timer,
} from 'lucide-react';
import { AuthScreen } from './components/auth/AuthScreen';
import { NexumLogo } from './components/brand/NexumBrand';
import { MobileNav } from './components/layout/MobileNav';
import { Sidebar } from './components/layout/Sidebar';
import { SubjectModal } from './components/subjects/SubjectModal';
import { ZenModeOverlay } from './components/timer/ZenModeOverlay';
import { UcamImporterModal } from './components/ucam/UcamImporterModal';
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
  useSyncState,
} from './db/sync';
import { useHashRoute } from './hooks/useHashRoute';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { SchedulePage } from './pages/SchedulePage';
import { SettingsPage } from './pages/SettingsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import type { CanvasCredentialsStatus, Subject } from './types/study';
import {
  autoRelinkSubjectsWithCanvas,
  getCanvasStatus,
} from './utils/ucamClient';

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

  // Estado del modal CRUD de asignaturas e importador UCAM/Canvas
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [ucamImporterOpen, setUcamImporterOpen] = useState(false);
  const [ucamImporterTab, setUcamImporterTab] = useState<'catalog' | 'canvas'>('catalog');
  const [canvasStatus, setCanvasStatus] = useState<CanvasCredentialsStatus | null>(null);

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
    if (session?.access_token && navigator.onLine) {
      void getCanvasStatus()
        .then((status) => {
          if (!cancelled) setCanvasStatus(status);
        })
        .catch(() => {
          // silencioso si no hay conexión
        });
    }
    return () => {
      cancelled = true;
    };
  }, [effectiveUserId, session?.access_token]);

  // Re-vinculación silenciosa única por sesión si hay asignaturas sin canvasCourseId pero Canvas está conectado
  const [autoRelinkAttempted, setAutoRelinkAttempted] = useState(false);

  useEffect(() => {
    if (
      autoRelinkAttempted ||
      syncBootstrapping ||
      !canvasStatus?.configured ||
      subjects.length === 0 ||
      !navigator.onLine
    ) {
      return;
    }
    const missingLink = subjects.some((s) => !s.canvasCourseId);
    if (!missingLink) {
      setAutoRelinkAttempted(true);
      return;
    }
    setAutoRelinkAttempted(true);
    void autoRelinkSubjectsWithCanvas(subjects).catch(() => {
      // silencioso
    });
  }, [autoRelinkAttempted, syncBootstrapping, canvasStatus?.configured, subjects]);

  const handleOpenUcamImporter = (tab: 'catalog' | 'canvas' = 'catalog') => {
    setUcamImporterTab(tab);
    setUcamImporterOpen(true);
  };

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
              className="flex items-center focus:outline-none"
              aria-label="Ir al Command Center de Nexum"
            >
              <NexumLogo variant="mobile" />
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
                canvasStatus={canvasStatus}
                onNavigate={navigate}
                onCreateSubject={handleOpenCreateSubject}
                onEditSubject={handleOpenEditSubject}
                onOpenUcamImporter={handleOpenUcamImporter}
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
            ) : route.page === 'schedule' ? (
              <SchedulePage
                subjects={subjects}
                userConfig={userConfig}
                onNavigate={navigate}
              />
            ) : route.page === 'flashcards' ? (
              <FlashcardsPage
                subjects={subjects}
                topics={topics}
                flashcards={flashcards}
                userConfig={userConfig}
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
              <SettingsPage
                userConfig={userConfig}
                syncState={syncState}
                userEmail={session?.user.email}
                canvasStatus={canvasStatus}
                onCanvasStatusUpdated={setCanvasStatus}
                onOpenUcamImporter={handleOpenUcamImporter}
              />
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

        <UcamImporterModal
          isOpen={ucamImporterOpen}
          existingSubjects={subjects}
          initialTab={ucamImporterTab}
          onClose={() => setUcamImporterOpen(false)}
          onNavigate={navigate}
        />
      </div>
    </TimerProvider>
  );
};

export default App;
