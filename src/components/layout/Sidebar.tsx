import React, { useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Cloud,
  CloudOff,
  Layers,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Timer,
} from 'lucide-react';
import { formatTimerClock, useTimer } from '../../context/TimerContext';
import type { AppRoute, Subject, SyncState } from '../../types/study';

interface SidebarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  subjects: Subject[];
  onCreateSubject: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  syncState: SyncState;
  userEmail?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  route,
  onNavigate,
  subjects,
  onCreateSubject,
  theme,
  onToggleTheme,
  syncState,
  userEmail,
}) => {
  const timer = useTimer();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nexum_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nexum_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const navItems: {
    id: AppRoute['page'];
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    target: AppRoute;
  }[] = [
    { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard, target: { page: 'dashboard' } },
    { id: 'schedule', label: 'Horarios y Exámenes', icon: CalendarDays, target: { page: 'schedule' } },
    { id: 'flashcards', label: 'Flashcards & Test', icon: Layers, target: { page: 'flashcards' } },
    { id: 'analytics', label: 'Analítica & Foco', icon: BarChart3, target: { page: 'analytics' } },
    { id: 'settings', label: 'Ajustes', icon: Settings, target: { page: 'settings' } },
  ];

  return (
    <aside
      className={`no-print hidden md:flex flex-col shrink-0 h-screen sticky top-0 border-r border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] transition-[width] duration-200 ${
        collapsed ? 'w-[68px]' : 'w-64'
      }`}
    >
      {/* Cabecera de marca */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#E4E4E7] dark:border-[#27272A]">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'dashboard' })}
          className="flex items-baseline gap-0.5 font-bold tracking-tight text-lg select-none focus:outline-none"
          title="Ir al Command Center"
        >
          <span>{collapsed ? 'n' : 'nexum'}</span>
          <span className="text-blue-500">.</span>
        </button>

        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Navegación principal */}
      <nav className="p-2.5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = route.page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.target)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800/90 dark:text-zinc-50'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800/40'
              } ${collapsed ? 'justify-center' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Lista de asignaturas */}
      <div className="mt-2 flex-1 overflow-y-auto px-2.5 pb-3">
        <div
          className={`flex items-center mb-1.5 px-2 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed && (
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Asignaturas
            </span>
          )}
          <button
            type="button"
            onClick={onCreateSubject}
            title="Nueva asignatura"
            aria-label="Nueva asignatura"
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-0.5">
          {subjects.map((subj) => {
            const isActive = route.page === 'subject' && route.subjectId === subj.id;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() =>
                  onNavigate({ page: 'subject', subjectId: subj.id, tab: 'syllabus' })
                }
                title={collapsed ? subj.name : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-zinc-100 text-zinc-900 font-medium dark:bg-zinc-800/90 dark:text-zinc-50'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800/40'
                } ${collapsed ? 'justify-center' : ''}`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: subj.color }}
                />
                {!collapsed && (
                  <>
                    <span className="truncate flex-1 text-left">{subj.name}</span>
                    {subj.code && (
                      <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
                        {subj.code}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}

          {subjects.length === 0 && !collapsed && (
            <p className="px-2 py-3 text-xs text-zinc-400 dark:text-zinc-500">
              Sin asignaturas todavía.
            </p>
          )}
        </div>
      </div>

      {/* Mini-indicador global de temporizador activo */}
      {timer.isRunning && (
        <div className="px-2.5 pb-2">
          <button
            type="button"
            onClick={() => timer.setZenModeOpen(true)}
            title="Abrir Modo Zen"
            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 transition-colors ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Timer className="w-3.5 h-3.5 shrink-0 animate-pulse" />
              {!collapsed && (
                <span className="text-[11px] font-medium truncate">
                  {timer.phase === 'break' ? 'Descanso' : 'Enfoque'}
                </span>
              )}
            </span>
            {!collapsed && (
              <span className="text-xs font-mono font-semibold tabular-nums shrink-0">
                {formatTimerClock(timer.displaySeconds)}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Pie con estado Sync y Tema */}
      <div className="p-2.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'settings' })}
          title={
            syncState.status === 'syncing'
              ? 'Sincronizando con Supabase...'
              : syncState.status === 'offline'
              ? `Modo offline (${syncState.pendingCount} pendientes)`
              : syncState.status === 'error'
              ? `Error sync: ${syncState.errorMessage ?? ''}`
              : `Sincronizado${userEmail ? ` · ${userEmail}` : ''}`
          }
          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors min-w-0 ${
            collapsed ? 'mx-auto' : 'flex-1'
          }`}
        >
          {syncState.status === 'syncing' ? (
            <RefreshCw className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0" />
          ) : syncState.status === 'offline' ? (
            <CloudOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <Cloud
              className={`w-3.5 h-3.5 shrink-0 ${
                syncState.status === 'error' ? 'text-red-500' : 'text-emerald-500'
              }`}
            />
          )}
          {!collapsed && (
            <span className="truncate">
              {userEmail ? userEmail.split('@')[0] : 'Sincronizado'}
              {syncState.pendingCount > 0 ? ` (${syncState.pendingCount})` : ''}
            </span>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro (papel)' : 'Modo oscuro'}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        )}
      </div>
    </aside>
  );
};
