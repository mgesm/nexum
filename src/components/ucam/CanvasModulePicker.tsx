import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  ListChecks,
  Loader2,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  CanvasAssignment,
  CanvasModule,
  CanvasPageContent,
  Subject,
} from '../../types/study';
import {
  downloadCanvasFile,
  fetchCanvasCourseDetails,
  fetchCanvasPage,
  fetchCanvasPdfInMemory,
  triggerBrowserFileDownload,
  UcamProxyError,
} from '../../utils/ucamClient';
import {
  PdfReaderModal,
  type PdfReaderSource,
} from '../pdf/PdfReaderModal';

interface CanvasModulePickerProps {
  isOpen: boolean;
  subject: Subject;
  onClose: () => void;
  onPdfDownloaded: (file: File) => void;
  onPageImported?: (page: CanvasPageContent) => Promise<void> | void;
  onAddAssignmentAsSubTask?: (title: string) => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export const CanvasModulePicker: React.FC<CanvasModulePickerProps> = ({
  isOpen,
  subject,
  onClose,
  onPdfDownloaded,
  onPageImported,
  onAddAssignmentAsSubTask,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'modules' | 'assignments'>('modules');
  const [loading, setLoading] = useState(false);
  const [modules, setModules] = useState<CanvasModule[]>([]);
  const [assignments, setAssignments] = useState<CanvasAssignment[]>([]);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [importingPageId, setImportingPageId] = useState<string | null>(null);
  const [addedAssignmentIds, setAddedAssignmentIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<{ message: string; expired: boolean } | null>(null);
  const [pdfReaderSource, setPdfReaderSource] = useState<PdfReaderSource | null>(null);

  useEffect(() => {
    if (!isOpen || !subject.canvasCourseId) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchCanvasCourseDetails(subject.canvasCourseId!);
        if (cancelled) return;
        setModules(res.modules);
        setAssignments(res.assignments);
        // Abrir por defecto los 2 primeros módulos
        setExpandedModules(new Set(res.modules.slice(0, 2).map((m) => m.id)));
      } catch (err) {
        if (cancelled) return;
        const expired =
          err instanceof UcamProxyError &&
          (err.code === 'CANVAS_TOKEN_EXPIRED' ||
            err.code === 'CANVAS_NOT_CONFIGURED' ||
            err.status === 401);
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar los módulos de Canvas.',
          expired: Boolean(expired),
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, subject.canvasCourseId]);

  if (!isOpen) return null;

  const toggleModule = (id: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadPdf = async (fileId: string) => {
    setDownloadingFileId(fileId);
    setError(null);
    try {
      const file = await fetchCanvasPdfInMemory(fileId, subject.canvasCourseId);
      onPdfDownloaded(file);
      onClose();
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo descargar el PDF desde Canvas.',
        expired: err instanceof UcamProxyError && err.status === 401,
      });
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleDownloadOtherFile = async (fileId: string) => {
    setDownloadingFileId(fileId);
    setError(null);
    try {
      const file = await downloadCanvasFile(fileId, subject.canvasCourseId);
      triggerBrowserFileDownload(file);
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo descargar el archivo desde Canvas.',
        expired: err instanceof UcamProxyError && err.status === 401,
      });
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleImportPage = async (itemId: string, pageUrl: string) => {
    if (!subject.canvasCourseId || !onPageImported) return;
    setImportingPageId(itemId);
    setError(null);
    try {
      const page = await fetchCanvasPage(subject.canvasCourseId, pageUrl);
      await onPageImported(page);
      onClose();
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo leer la página desde Canvas.',
        expired: err instanceof UcamProxyError && err.status === 401,
      });
    } finally {
      setImportingPageId(null);
    }
  };

  const handleAddSubTask = async (a: CanvasAssignment) => {
    if (!onAddAssignmentAsSubTask) return;
    const dueLabel = a.dueAt
      ? ` (vence ${new Date(a.dueAt).toLocaleDateString('es-ES', {
          day: 'numeric',
          month: 'short',
        })})`
      : '';
    await onAddAssignmentAsSubTask(`[Canvas] ${a.name}${dueLabel}`);
    setAddedAssignmentIds((prev) => new Set(prev).add(a.id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Materiales y tareas de Canvas"
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">
              Canvas LMS — {subject.name}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Descarga PDFs de tus módulos directamente al editor para resumirlos con Gemini.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-2 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('modules')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 ${
              tab === 'modules'
                ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Módulos y PDFs ({modules.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('assignments')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 ${
              tab === 'assignments'
                ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>Tareas ({assignments.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500">
              <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
              <p className="text-xs">Cargando módulos de Canvas...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center space-y-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 mx-auto" />
              <p className="text-xs text-amber-700 dark:text-amber-300">{error.message}</p>
              {error.expired && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate({ page: 'settings' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Renovar token en Ajustes</span>
                </button>
              )}
            </div>
          ) : tab === 'modules' ? (
            modules.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8">
                No hay módulos publicados en esta asignatura todavía.
              </p>
            ) : (
              modules.map((mod) => {
                const expanded = expandedModules.has(mod.id);
                const files = mod.items.filter((i) => i.type === 'File' && i.fileId);
                return (
                  <div
                    key={mod.id}
                    className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleModule(mod.id)}
                      className="w-full px-3.5 py-2.5 bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-between gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold min-w-0">
                        {expanded ? (
                          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                        )}
                        <span className="truncate">{mod.name}</span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                        {files.length} archivos
                      </span>
                    </button>

                    {expanded && (
                      <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] bg-white dark:bg-[#18181B]">
                        {mod.items.length === 0 ? (
                          <p className="px-4 py-3 text-xs text-zinc-400">
                            Sin archivos descargables en este módulo.
                          </p>
                        ) : (
                          mod.items.map((item) => (
                            <div
                              key={item.id}
                              className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    item.type === 'File'
                                      ? 'text-blue-500'
                                      : 'text-zinc-400'
                                  }`}
                                />
                                <span className="truncate">{item.title}</span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.type === 'File' && item.fileId && item.isPdf ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPdfReaderSource({
                                          title: item.title,
                                          loadFile: () =>
                                            fetchCanvasPdfInMemory(
                                              item.fileId!,
                                              subject.canvasCourseId
                                            ),
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Leer</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={downloadingFileId !== null}
                                      onClick={() => void handleDownloadPdf(item.fileId!)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                                    >
                                      {downloadingFileId === item.fileId ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <CloudDownload className="w-3 h-3" />
                                      )}
                                      <span>Extraer PDF</span>
                                    </button>
                                  </>
                                ) : item.type === 'File' && item.fileId ? (
                                  <button
                                    type="button"
                                    disabled={downloadingFileId !== null}
                                    onClick={() => void handleDownloadOtherFile(item.fileId!)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 disabled:opacity-50"
                                  >
                                    {downloadingFileId === item.fileId ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span>
                                      Descargar{' '}
                                      {item.fileExtension
                                        ? `.${item.fileExtension}`
                                        : 'archivo'}
                                    </span>
                                  </button>
                                ) : item.type === 'Page' && item.pageUrl && onPageImported ? (
                                  <button
                                    type="button"
                                    disabled={importingPageId !== null}
                                    onClick={() =>
                                      void handleImportPage(item.id, item.pageUrl!)
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    {importingPageId === item.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <BookOpen className="w-3 h-3" />
                                    )}
                                    <span>Insertar página</span>
                                  </button>
                                ) : item.htmlUrl || item.externalUrl ? (
                                  <a
                                    href={item.externalUrl || item.htmlUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                  >
                                    <span>Abrir</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : assignments.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">
              No hay tareas registradas en esta asignatura en Canvas.
            </p>
          ) : (
            <div className="space-y-2">
              {assignments.map((a) => {
                const added = addedAssignmentIds.has(a.id);
                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{a.name}</p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-500">
                        <Calendar className="w-3 h-3" />
                        <span>
                          {a.dueAt
                            ? `Entrega: ${new Date(a.dueAt).toLocaleString('es-ES', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : 'Sin fecha límite publicada'}
                        </span>
                      </div>
                    </div>

                    {onAddAssignmentAsSubTask && (
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => void handleAddSubTask(a)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{added ? 'Añadida' : 'A checklist'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <PdfReaderModal
        source={pdfReaderSource}
        onClose={() => setPdfReaderSource(null)}
        onExtractToEditor={(file) => {
          onPdfDownloaded(file);
          onClose();
        }}
      />
    </div>
  );
};
