import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderInput,
  Link2,
  Loader2,
  Square,
  X,
} from 'lucide-react';
import { normalizeAcademicText } from '../../data/ucamCatalog';
import { saveTopic } from '../../db/database';
import type {
  CanvasModule,
  CanvasModuleItem,
  Subject,
  Topic,
} from '../../types/study';
import { extractTextFromPdf } from '../../utils/pdfExtractor';
import {
  downloadCanvasPdfAsFile,
  fetchCanvasPage,
} from '../../utils/ucamClient';

interface CanvasBulkImporterModalProps {
  isOpen: boolean;
  subject: Subject;
  topics: Topic[];
  modules: CanvasModule[];
  onClose: () => void;
  onImported?: (summary: {
    importedCount: number;
    createdTopics: number;
    updatedTopics: number;
    skippedErrors: string[];
  }) => void;
}

type TypeFilter = 'all' | 'pdf' | 'page' | 'other';

function itemCategory(item: CanvasModuleItem): 'pdf' | 'page' | 'other' {
  if (item.type === 'File' && item.isPdf) return 'pdf';
  if (item.type === 'Page' && item.pageUrl) return 'page';
  return 'other';
}

function getItemBadge(item: CanvasModuleItem): { label: string; className: string } {
  if (item.type === 'File' && item.isPdf) {
    return {
      label: 'PDF · extrae texto',
      className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
    };
  }
  if (item.type === 'Page') {
    return {
      label: 'Página · importa texto',
      className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    };
  }
  if (item.type === 'File' && item.fileExtension) {
    return {
      label: `${item.fileExtension.toUpperCase()} · enlace + tarea`,
      className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    };
  }
  if (item.type === 'Assignment') {
    return {
      label: 'Tarea',
      className: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    };
  }
  return {
    label: item.type === 'ExternalUrl' ? 'Enlace' : item.type,
    className: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300',
  };
}

function truncateText(text: string, maxChars = 18000): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars)}\n\n_[Texto recortado automáticamente a ${maxChars.toLocaleString('es-ES')} caracteres para mantener los apuntes ágiles]_`;
}

export const CanvasBulkImporterModal: React.FC<CanvasBulkImporterModalProps> = ({
  isOpen,
  subject,
  topics,
  modules,
  onClose,
  onImported,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [targetMode, setTargetMode] = useState<'by_module' | 'single_topic'>('by_module');
  const [targetTopicId, setTargetTopicId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    createdTopics: number;
    updatedTopics: number;
    skippedErrors: string[];
  } | null>(null);

  const importableModules = useMemo(
    () => modules.filter((m) => m.items.length > 0),
    [modules]
  );

  // Inicializar selección: marcar PDFs y Páginas por defecto (y expandir todos los módulos)
  useEffect(() => {
    if (!isOpen) return;
    const defaults = new Set<string>();
    const expanded = new Set<string>();
    for (const mod of importableModules) {
      expanded.add(mod.id);
      for (const item of mod.items) {
        if (item.type !== 'Assignment') {
          defaults.add(item.id);
        }
      }
    }
    setSelectedIds(defaults);
    setExpandedModules(expanded);
    setTypeFilter('all');
    setTargetMode('by_module');
    setTargetTopicId(topics[0]?.id ?? '');
    setResult(null);
    setProgress(null);
  }, [isOpen, importableModules, topics]);

  if (!isOpen) return null;

  const filteredModules = importableModules
    .map((m) => ({
      ...m,
      items: m.items.filter((it) =>
        typeFilter === 'all' ? true : itemCategory(it) === typeFilter
      ),
    }))
    .filter((m) => m.items.length > 0);

  const allVisibleItemIds = filteredModules.flatMap((m) => m.items.map((it) => it.id));
  const selectedVisibleCount = allVisibleItemIds.filter((id) => selectedIds.has(id)).length;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModuleAll = (mod: CanvasModule) => {
    const ids = mod.items.map((i) => i.id);
    const allChecked = ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (allChecked) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of allVisibleItemIds) next.add(id);
      return next;
    });
  };

  const clearAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of allVisibleItemIds) next.delete(id);
      return next;
    });
  };

  const handleRunImport = async () => {
    const selectedEntries: { mod: CanvasModule; item: CanvasModuleItem }[] = [];
    for (const mod of importableModules) {
      for (const item of mod.items) {
        if (selectedIds.has(item.id)) {
          selectedEntries.push({ mod, item });
        }
      }
    }
    if (selectedEntries.length === 0) return;

    setImporting(true);
    setResult(null);

    const workingTopics = [...topics];
    let maxOrder = workingTopics.reduce((max, t) => Math.max(max, t.order), 0);
    const createdTopicIds = new Set<string>();
    const updatedTopicIds = new Set<string>();
    const skippedErrors: string[] = [];
    let importedCount = 0;

    // Agrupar por módulo para procesar y guardar ordenadamente
    const byModule = new Map<string, { mod: CanvasModule; items: CanvasModuleItem[] }>();
    for (const entry of selectedEntries) {
      const existing = byModule.get(entry.mod.id);
      if (existing) existing.items.push(entry.item);
      else byModule.set(entry.mod.id, { mod: entry.mod, items: [entry.item] });
    }

    let stepIndex = 0;
    const totalSteps = selectedEntries.length;

    try {
      for (const { mod, items } of byModule.values()) {
        // Determinar tema destino
        let topic: Topic | undefined;
        if (targetMode === 'single_topic' && targetTopicId) {
          topic = workingTopics.find((t) => t.id === targetTopicId);
        }

        if (!topic) {
          const normModName = normalizeAcademicText(mod.name);
          topic = workingTopics.find(
            (t) =>
              t.canvasModuleId === mod.id ||
              normalizeAcademicText(t.title) === normModName
          );
        }

        if (!topic) {
          maxOrder += 1;
          topic = {
            id: crypto.randomUUID(),
            subjectId: subject.id,
            order: maxOrder,
            title: mod.name,
            status: 'not_started',
            lastReviewedAt: null,
            summaryMarkdown: '',
            keyFormulas: [],
            subTasks: [],
            canvasModuleId: mod.id,
            deletedAt: null,
          };
          workingTopics.push(topic);
          createdTopicIds.add(topic.id);
        }

        const appendedMarkdownBlocks: string[] = [];
        const newSubTasks = [...topic.subTasks];
        const existingSubTitles = new Set(
          newSubTasks.map((st) => normalizeAcademicText(st.title))
        );

        for (const item of items) {
          stepIndex += 1;
          setProgress({
            current: stepIndex,
            total: totalSteps,
            label: `${mod.name} · ${item.title}`,
          });

          const sectionMarker = `### ${item.title}`;
          const alreadyInMarkdown = topic.summaryMarkdown.includes(sectionMarker);

          try {
            if (item.type === 'File' && item.fileId && item.isPdf) {
              if (!alreadyInMarkdown) {
                const file = await downloadCanvasPdfAsFile(
                  item.fileId,
                  subject.canvasCourseId
                );
                const extracted = await extractTextFromPdf(file);
                const bodyText = extracted.text.trim()
                  ? truncateText(extracted.text)
                  : '_PDF escaneado sin texto seleccionable. Puedes descargarlo desde el panel de Materiales Canvas._';
                appendedMarkdownBlocks.push(
                  `${sectionMarker}\n\n> Fuente Canvas (${extracted.pageCount} págs.)\n\n${bodyText}`
                );
              }
              if (!existingSubTitles.has(normalizeAcademicText(`Revisar ${item.title}`))) {
                newSubTasks.push({
                  id: crypto.randomUUID(),
                  title: `Revisar ${item.title}`,
                  completed: false,
                });
                existingSubTitles.add(normalizeAcademicText(`Revisar ${item.title}`));
              }
              importedCount += 1;
            } else if (item.type === 'Page' && item.pageUrl && subject.canvasCourseId) {
              if (!alreadyInMarkdown) {
                const page = await fetchCanvasPage(subject.canvasCourseId, item.pageUrl);
                const mdBody = page.markdown.trim()
                  ? truncateText(page.markdown)
                  : '_Página sin contenido textual._';
                const linkLine = page.htmlUrl
                  ? `\n\n[Abrir página original en Canvas](${page.htmlUrl})`
                  : '';
                appendedMarkdownBlocks.push(`${sectionMarker}\n\n${mdBody}${linkLine}`);
              }
              importedCount += 1;
            } else {
              // Otros formatos (.docx, .pptx, .xlsx, enlaces externos, quizzes, tareas)
              const url = item.externalUrl || item.htmlUrl;
              const extBadge = item.fileExtension
                ? ` (${item.fileExtension.toUpperCase()})`
                : '';
              const resourceLine = url
                ? `- [${item.title}${extBadge}](${url})`
                : `- ${item.title}${extBadge}`;
              if (!topic.summaryMarkdown.includes(item.title)) {
                appendedMarkdownBlocks.push(
                  `${sectionMarker}\n\nRecurso del Aula Virtual Canvas:\n${resourceLine}`
                );
              }
              const taskTitle = `[Canvas] ${item.title}`;
              if (!existingSubTitles.has(normalizeAcademicText(taskTitle))) {
                newSubTasks.push({
                  id: crypto.randomUUID(),
                  title: taskTitle,
                  completed: false,
                });
                existingSubTitles.add(normalizeAcademicText(taskTitle));
              }
              importedCount += 1;
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error desconocido';
            skippedErrors.push(`${item.title}: ${msg}`);
          }
        }

        const nextMarkdown =
          appendedMarkdownBlocks.length > 0
            ? [topic.summaryMarkdown.trim(), ...appendedMarkdownBlocks]
                .filter(Boolean)
                .join('\n\n---\n\n')
            : topic.summaryMarkdown;

        const updatedTopic: Topic = {
          ...topic,
          canvasModuleId: topic.canvasModuleId || mod.id,
          summaryMarkdown: nextMarkdown,
          subTasks: newSubTasks,
        };

        await saveTopic(updatedTopic);
        const idx = workingTopics.findIndex((t) => t.id === updatedTopic.id);
        if (idx >= 0) workingTopics[idx] = updatedTopic;
        if (!createdTopicIds.has(updatedTopic.id)) {
          updatedTopicIds.add(updatedTopic.id);
        }
      }

      const summary = {
        importedCount,
        createdTopics: createdTopicIds.size,
        updatedTopics: updatedTopicIds.size,
        skippedErrors,
      };
      setResult(summary);
      onImported?.(summary);
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={importing ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Importar contenidos del Aula Virtual Canvas"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
              <FolderInput className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="truncate">Importar contenidos de Canvas</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {subject.name} · Elige qué módulos, PDFs, páginas y archivos quieres incorporar a tus temas.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controles de destino y filtros */}
        <div className="px-5 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pdf', label: 'PDFs' },
                  { id: 'page', label: 'Páginas' },
                  { id: 'other', label: 'Otros / Enlaces' },
                ] as { id: TypeFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={importing}
                  onClick={() => setTypeFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    typeFilter === f.id
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                disabled={importing}
                onClick={selectAllVisible}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                Marcar todos
              </button>
              <span className="text-zinc-400">·</span>
              <button
                type="button"
                disabled={importing}
                onClick={clearAllVisible}
                className="text-zinc-500 hover:underline"
              >
                Ninguno
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <span className="text-zinc-500 shrink-0">Destino:</span>
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="canvas-import-target"
                  checked={targetMode === 'by_module'}
                  disabled={importing}
                  onChange={() => setTargetMode('by_module')}
                  className="accent-blue-600"
                />
                <span>Un tema por módulo (sin duplicar)</span>
              </label>

              {topics.length > 0 && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="canvas-import-target"
                    checked={targetMode === 'single_topic'}
                    disabled={importing}
                    onChange={() => setTargetMode('single_topic')}
                    className="accent-blue-600"
                  />
                  <span>En tema existente:</span>
                </label>
              )}

              {targetMode === 'single_topic' && topics.length > 0 && (
                <select
                  value={targetTopicId}
                  disabled={importing}
                  onChange={(e) => setTargetTopicId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-xs max-w-[240px]"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Lista seleccionable por módulos */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {result && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-300 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Importación completada: {result.importedCount}{' '}
                  {result.importedCount === 1 ? 'contenido importado' : 'contenidos importados'}{' '}
                  ({result.createdTopics} temas nuevos, {result.updatedTopics} actualizados).
                </span>
              </div>
              {result.skippedErrors.length > 0 && (
                <div className="pt-1 text-amber-700 dark:text-amber-300 space-y-0.5">
                  <p className="font-medium flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    No se pudieron procesar {result.skippedErrors.length} archivos:
                  </p>
                  {result.skippedErrors.map((err, i) => (
                    <p key={i} className="pl-5 text-[11px]">
                      • {err}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {progress && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-blue-700 dark:text-blue-300">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate font-medium">{progress.label}</span>
                </span>
                <span className="font-mono font-semibold shrink-0 ml-2">
                  {progress.current}/{progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-blue-500/20 overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{
                    width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {filteredModules.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">
              No hay contenidos en este filtro para esta asignatura.
            </p>
          ) : (
            filteredModules.map((mod) => {
              const expanded = expandedModules.has(mod.id);
              const modSelectedCount = mod.items.filter((i) =>
                selectedIds.has(i.id)
              ).length;
              const allModSelected =
                mod.items.length > 0 && modSelectedCount === mod.items.length;

              return (
                <div
                  key={mod.id}
                  className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => toggleModuleAll(mod)}
                        aria-label={`Seleccionar módulo ${mod.name}`}
                        className="text-blue-600 dark:text-blue-400 shrink-0"
                      >
                        {allModSelected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-zinc-400" />
                        )}
                      </button>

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
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-left min-w-0 flex-1"
                      >
                        {expanded ? (
                          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                        )}
                        <span className="truncate">{mod.name}</span>
                      </button>
                    </div>

                    <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                      {modSelectedCount}/{mod.items.length}
                    </span>
                  </div>

                  {expanded && (
                    <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] bg-white dark:bg-[#18181B]">
                      {mod.items.map((item) => {
                        const checked = selectedIds.has(item.id);
                        const badge = getItemBadge(item);
                        return (
                          <label
                            key={item.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={importing}
                                onChange={() => toggleItem(item.id)}
                                className="rounded accent-blue-600 shrink-0"
                              />
                              {item.type === 'Page' ? (
                                <BookOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : item.type === 'ExternalUrl' ? (
                                <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              ) : item.fileExtension === 'xlsx' ||
                                item.fileExtension === 'xls' ||
                                item.fileExtension === 'csv' ? (
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : item.type === 'File' && !item.isPdf ? (
                                <FileCode2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              )}
                              <span className="truncate">{item.title}</span>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pie con acción principal */}
        <div className="px-5 py-3.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">
            <strong className="text-zinc-800 dark:text-zinc-200 font-mono">
              {selectedIds.size}
            </strong>{' '}
            {selectedIds.size === 1 ? 'contenido seleccionado' : 'contenidos seleccionados'}
            {selectedVisibleCount !== selectedIds.size && ` (${selectedVisibleCount} visibles)`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              {result ? 'Cerrar' : 'Cancelar'}
            </button>
            <button
              type="button"
              disabled={importing || selectedIds.size === 0}
              onClick={() => void handleRunImport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importando...</span>
                </>
              ) : result ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Importar de nuevo</span>
                </>
              ) : (
                <>
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>Importar seleccionados ({selectedIds.size})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
