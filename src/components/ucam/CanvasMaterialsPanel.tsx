import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderInput,
  FolderOpen,
  Link2,
  Loader2,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  CanvasModule,
  CanvasModuleItem,
  CanvasPageContent,
  Subject,
  Topic,
} from '../../types/study';
import {
  downloadCanvasFile,
  fetchCanvasCourseDetails,
  fetchCanvasPage,
  fetchCanvasPdfInMemory,
  getCachedCourseDetails,
  triggerBrowserFileDownload,
  UcamProxyError,
} from '../../utils/ucamClient';
import { MathMarkdown } from '../markdown/MathMarkdown';
import {
  PdfReaderModal,
  type PdfReaderSource,
} from '../pdf/PdfReaderModal';
import { CanvasBulkImporterModal } from './CanvasBulkImporterModal';

interface CanvasMaterialsPanelProps {
  subject: Subject;
  topics: Topic[];
  onNavigate: (route: AppRoute) => void;
  onImportCompleteNotice?: (message: string) => void;
}

function getBadgeForItem(item: CanvasModuleItem): string {
  if (item.type === 'Page') return 'Página';
  if (item.type === 'File') {
    return (item.fileExtension || (item.isPdf ? 'PDF' : 'Archivo')).toUpperCase();
  }
  if (item.type === 'ExternalUrl') return 'Enlace';
  if (item.type === 'Assignment') return 'Tarea';
  return item.type;
}

export const CanvasMaterialsPanel: React.FC<CanvasMaterialsPanelProps> = ({
  subject,
  topics,
  onNavigate,
  onImportCompleteNotice,
}) => {
  const [modules, setModules] = useState<CanvasModule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; expired: boolean } | null>(null);
  const [panelExpanded, setPanelExpanded] = useState(true);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [bulkImporterOpen, setBulkImporterOpen] = useState(false);

  // Vista previa de una Página de Canvas y Lector PDF interno
  const [pagePreviewLoading, setPagePreviewLoading] = useState(false);
  const [pagePreview, setPagePreview] = useState<CanvasPageContent | null>(null);
  const [pdfReaderSource, setPdfReaderSource] = useState<PdfReaderSource | null>(null);

  const loadMaterials = async (forceRemote = false) => {
    if (!subject.canvasCourseId) return;

    if (!forceRemote) {
      const cached = getCachedCourseDetails(subject.canvasCourseId);
      if (cached && cached.modules.length > 0) {
        setModules(cached.modules);
        setExpandedModules(new Set(cached.modules.slice(0, 2).map((m) => m.id)));
      }
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetchCanvasCourseDetails(subject.canvasCourseId);
      setModules(res.modules);
      setExpandedModules((prev) =>
        prev.size > 0 ? prev : new Set(res.modules.slice(0, 2).map((m) => m.id))
      );
    } catch (err) {
      const expired =
        err instanceof UcamProxyError &&
        (err.code === 'CANVAS_TOKEN_EXPIRED' ||
          err.code === 'CANVAS_NOT_CONFIGURED' ||
          err.status === 401);
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los materiales de Canvas.',
        expired: Boolean(expired),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setModules([]);
    setExpandedModules(new Set());
    setError(null);
    if (subject.canvasCourseId) {
      void loadMaterials(false);
    }
  }, [subject.canvasCourseId]);

  const totalItemsCount = useMemo(
    () =>
      modules.reduce(
        (sum, m) => sum + m.items.filter((it) => it.type !== 'Assignment').length,
        0
      ),
    [modules]
  );

  if (!subject.canvasCourseId) {
    return null;
  }

  const handleDownloadAnyFile = async (item: CanvasModuleItem) => {
    if (!item.fileId) return;
    setDownloadingId(item.id);
    setError(null);
    try {
      const file = await downloadCanvasFile(item.fileId, subject.canvasCourseId);
      triggerBrowserFileDownload(file);
    } catch (err) {
      setError({
        message:
          err instanceof Error ? err.message : 'No se pudo descargar el archivo.',
        expired: err instanceof UcamProxyError && err.status === 401,
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenPagePreview = async (item: CanvasModuleItem) => {
    if (!item.pageUrl || !subject.canvasCourseId) return;
    setPagePreviewLoading(true);
    setError(null);
    try {
      const page = await fetchCanvasPage(subject.canvasCourseId, item.pageUrl);
      setPagePreview(page);
    } catch (err) {
      setError({
        message:
          err instanceof Error ? err.message : 'No se pudo leer la página de Canvas.',
        expired: err instanceof UcamProxyError && err.status === 401,
      });
    } finally {
      setPagePreviewLoading(false);
    }
  };

  return (
    <>
      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
        {/* Cabecera del panel de materiales */}
        <div className="px-4 py-3 bg-[#FAFAFA] dark:bg-[#09090B] border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setPanelExpanded((v) => !v)}
            className="inline-flex items-center gap-2 text-left min-w-0"
          >
            {panelExpanded ? (
              <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
            )}
            <FolderOpen className="w-4 h-4 text-blue-500 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">
              Materiales del Aula Virtual (Canvas)
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-blue-500/15 text-blue-600 dark:text-blue-400 tabular-nums">
              {totalItemsCount}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMaterials(true)}
              title="Actualizar materiales desde Canvas"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>

            <button
              type="button"
              disabled={loading || modules.length === 0}
              onClick={() => setBulkImporterOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <FolderInput className="w-3.5 h-3.5" />
              <span>Importar contenidos de Canvas</span>
            </button>
          </div>
        </div>

        {panelExpanded && (
          <div className="p-4 space-y-2.5">
            {loading && modules.length === 0 ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                <span>Cargando contenidos subidos en Canvas...</span>
              </div>
            ) : error ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error.message}</span>
                </span>
                {error.expired && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'settings' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-medium"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Renovar en Ajustes</span>
                  </button>
                )}
              </div>
            ) : totalItemsCount === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-4">
                No hay archivos ni páginas publicadas en los módulos de esta asignatura en Canvas todavía.
              </p>
            ) : (
              <div className="space-y-2">
                {modules.map((mod) => {
                  const materialItems = mod.items.filter(
                    (it) => it.type !== 'Assignment'
                  );
                  if (materialItems.length === 0) return null;
                  const expanded = expandedModules.has(mod.id);
                  return (
                    <div
                      key={mod.id}
                      className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedModules((prev) => {
                            const next = new Set(prev);
                            if (next.has(mod.id)) next.delete(mod.id);
                            else next.add(mod.id);
                            return next;
                          })
                        }
                        className="w-full px-3 py-2 bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-between gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold min-w-0">
                          {expanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          )}
                          <span className="truncate">{mod.name}</span>
                        </span>
                        <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                          {materialItems.length}
                        </span>
                      </button>

                      {expanded && (
                        <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                          {materialItems.map((item) => (
                            <div
                              key={item.id}
                              className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {item.type === 'Page' ? (
                                  <BookOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                ) : item.type === 'ExternalUrl' ? (
                                  <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                ) : item.fileExtension === 'xlsx' ||
                                  item.fileExtension === 'xls' ? (
                                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : (
                                  <FileText
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      item.isPdf ? 'text-blue-500' : 'text-amber-500'
                                    }`}
                                  />
                                )}
                                {item.type === 'File' && item.fileId && item.isPdf ? (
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
                                    className="truncate text-left font-medium hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                    title="Abrir en el lector PDF interno"
                                  >
                                    {item.title}
                                  </button>
                                ) : (
                                  <span className="truncate">{item.title}</span>
                                )}
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 shrink-0">
                                  {getBadgeForItem(item)}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.type === 'File' && item.fileId && item.isPdf && (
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
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Leer</span>
                                  </button>
                                )}

                                {item.type === 'Page' && item.pageUrl && (
                                  <button
                                    type="button"
                                    disabled={pagePreviewLoading}
                                    onClick={() => void handleOpenPagePreview(item)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15"
                                  >
                                    <BookOpen className="w-3 h-3" />
                                    <span>Leer página</span>
                                  </button>
                                )}

                                {item.isDownloadable && item.fileId && (
                                  <button
                                    type="button"
                                    disabled={downloadingId !== null}
                                    onClick={() => void handleDownloadAnyFile(item)}
                                    title="Descargar copia al dispositivo"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                                  >
                                    {downloadingId === item.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    {!item.isPdf && <span>Descargar</span>}
                                  </button>
                                )}

                                {(item.externalUrl || item.htmlUrl) && (
                                  <a
                                    href={item.externalUrl || item.htmlUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Abrir en Canvas"
                                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal de importación masiva selectiva */}
      <CanvasBulkImporterModal
        isOpen={bulkImporterOpen}
        subject={subject}
        topics={topics}
        modules={modules}
        onClose={() => setBulkImporterOpen(false)}
        onImported={(summary) => {
          onImportCompleteNotice?.(
            `Contenidos de Canvas importados: ${summary.importedCount} elementos (${summary.createdTopics} temas nuevos, ${summary.updatedTopics} actualizados).`
          );
        }}
      />

      {/* Modal de vista previa de página de texto de Canvas */}
      {pagePreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setPagePreview(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold truncate">{pagePreview.title}</h3>
                <p className="text-[11px] text-zinc-500">Página de texto de Canvas</p>
              </div>
              <div className="flex items-center gap-1.5">
                {pagePreview.htmlUrl && (
                  <a
                    href={pagePreview.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <span>Canvas</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPagePreview(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {pagePreview.markdown ? (
                <MathMarkdown content={pagePreview.markdown} />
              ) : (
                <p className="text-xs text-zinc-500">Esta página no contiene texto.</p>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#E4E4E7] dark:border-[#27272A] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPagePreview(null);
                  setBulkImporterOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>Importar a apuntes</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Lector PDF interno (sin descarga) */}
      <PdfReaderModal
        source={pdfReaderSource}
        onClose={() => setPdfReaderSource(null)}
      />
    </>
  );
};
