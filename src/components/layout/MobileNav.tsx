import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Layers,
  LayoutDashboard,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { AppRoute, Subject } from '../../types/study';

interface MobileNavProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  subjects: Subject[];
  onCreateSubject: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  route,
  onNavigate,
  subjects,
  onCreateSubject,
}) => {
  const [subjectsSheetOpen, setSubjectsSheetOpen] = useState(false);

  return (
    <>
      {/* Drawer inferior de asignaturas para acceso rápido en iPhone */}
      {subjectsSheetOpen && (
        <div
          className="no-print md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end"
          onClick={() => setSubjectsSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Tus asignaturas</h3>
              <button
                type="button"
                onClick={() => setSubjectsSheetOpen(false)}
                aria-label="Cerrar selector de asignaturas"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1">
              {subjects.map((subj) => {
                const isActive = route.page === 'subject' && route.subjectId === subj.id;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    onClick={() => {
                      setSubjectsSheetOpen(false);
                      onNavigate({ page: 'subject', subjectId: subj.id, tab: 'syllabus' });
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                      isActive
                        ? 'bg-zinc-100 dark:bg-zinc-800 font-medium text-zinc-900 dark:text-zinc-50'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: subj.color }}
                    />
                    <span className="flex-1 text-left truncate">{subj.name}</span>
                    {subj.code && (
                      <span className="text-xs font-mono text-zinc-400">{subj.code}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setSubjectsSheetOpen(false);
                onCreateSubject();
              }}
              className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva asignatura</span>
            </button>
          </div>
        </div>
      )}

      {/* Barra inferior fija con soporte safe-area iPhone */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#E4E4E7] dark:border-[#27272A] bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-6 h-14">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'dashboard' })}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'dashboard'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => setSubjectsSheetOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'subject'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Materias</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'schedule' })}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'schedule'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'flashcards' })}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'flashcards'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Tarjetas</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'analytics' })}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'analytics'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Foco</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'settings' })}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              route.page === 'settings'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Ajustes</span>
          </button>
        </div>
      </nav>
    </>
  );
};
