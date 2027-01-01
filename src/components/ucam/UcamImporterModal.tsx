import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  CloudDownload,
  GraduationCap,
  Loader2,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  matchCanvasCourseToCatalog,
  normalizeAcademicText,
  UCAM_ADE_CATALOG,
  UCAM_COURSE_GROUPS,
  type UcamCatalogEntry,
  type UcamCourseGroup,
} from '../../data/ucamCatalog';
import type { AppRoute, CanvasCourse, Subject } from '../../types/study';
import {
  fetchCanvasCourses,
  importCatalogOrCanvasSubject,
  UcamProxyError,
} from '../../utils/ucamClient';

interface UcamImporterModalProps {
  isOpen: boolean;
  existingSubjects: Subject[];
  initialTab?: 'catalog' | 'canvas';
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
}

export const UcamImporterModal: React.FC<UcamImporterModalProps> = ({
  isOpen,
  existingSubjects,
  initialTab = 'catalog',
  onClose,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'canvas'>(initialTab);
  const [selectedCourseGroup, setSelectedCourseGroup] = useState<UcamCourseGroup | 'all'>(
    '2º (Extinción)'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [importGuides, setImportGuides] = useState(true);

  // Selección catálogo UCAM (por laureaCode)
  const [selectedCatalogCodes, setSelectedCatalogCodes] = useState<Set<string>>(new Set());

  // Estado Canvas
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasCourses, setCanvasCourses] = useState<CanvasCourse[] | null>(null);
  const [canvasError, setCanvasError] = useState<{ message: string; needsSetup: boolean } | null>(
    null
  );
  const [showInstitutional, setShowInstitutional] = useState(false);
  const [selectedCanvasIds, setSelectedCanvasIds] = useState<Set<string>>(new Set());

  // Estado de ejecución de importación en lote
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<{
    created: number;
    linked: number;
    topicsAdded: number;
    warnings: string[];
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setResultSummary(null);
    setProgressText(null);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, importing, onClose]);

  const loadCanvasCourses = async () => {
    setCanvasLoading(true);
    setCanvasError(null);
    try {
      const list = await fetchCanvasCourses();
      setCanvasCourses(list);
      // Preseleccionar todas las asignaturas académicas no institucionales que aún no estén vinculadas
      const preselected = new Set<string>();
      for (const c of list) {
        if (!c.isInstitutional && !existingSubjects.some((s) => s.canvasCourseId === c.id)) {
          preselected.add(c.id);
        }
      }
      setSelectedCanvasIds(preselected);
    } catch (err) {
      const isSetupOrExpired =
        err instanceof UcamProxyError &&
        (err.code === 'CANVAS_NOT_CONFIGURED' ||
          err.code === 'CANVAS_TOKEN_EXPIRED' ||
          err.status === 401);
      setCanvasError({
        message:
          err instanceof Error ? err.message : 'No se pudieron cargar los cursos de Canvas.',
        needsSetup: Boolean(isSetupOrExpired),
      });
    } finally {
      setCanvasLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'canvas' && canvasCourses === null && !canvasLoading) {
      void loadCanvasCourses();
    }
  }, [isOpen, activeTab]);

  const filteredCatalog = useMemo(() => {
    const q = normalizeAcademicText(searchQuery);
    return UCAM_ADE_CATALOG.filter((entry) => {
      if (selectedCourseGroup !== 'all' && entry.course !== selectedCourseGroup) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeAcademicText(entry.name).includes(q) ||
        entry.laureaCode.includes(q) ||
        entry.course.toLowerCase().includes(q)
      );
    });
  }, [selectedCourseGroup, searchQuery]);

  const isCatalogEntryAlreadyInNexum = (entry: UcamCatalogEntry): boolean => {
    return existingSubjects.some(
      (s) =>
        s.laureaCode === entry.laureaCode ||
        normalizeAcademicText(s.name) === normalizeAcademicText(entry.name)
    );
  };

  const visibleCanvasCourses = useMemo(() => {
    if (!canvasCourses) return [];
    return canvasCourses.filter((c) => showInstitutional || !c.isInstitutional);
  }, [canvasCourses, showInstitutional]);

  if (!isOpen) return null;

  const toggleCatalogCode = (code: string) => {
    setSelectedCatalogCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleCanvasId = (id: string) => {
    setSelectedCanvasIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllFilteredCatalog = () => {
    setSelectedCatalogCodes((prev) => {
      const next = new Set(prev);
      for (const entry of filteredCatalog) {
        next.add(entry.laureaCode);
      }
      return next;
    });
  };

  const handleRunImport = async () => {
    setImporting(true);
    setResultSummary(null);

    let created = 0;
    let linked = 0;
    let topicsAdded = 0;
    const warnings: string[] = [];
    const workingSubjects = [...existingSubjects];

    try {
      if (activeTab === 'catalog') {
        const entries = UCAM_ADE_CATALOG.filter((e) =>
          selectedCatalogCodes.has(e.laureaCode)
        );
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i];
          setProgressText(
            `Importando ${i + 1}/${entries.length}: ${entry.name}${
              importGuides ? ' (descargando guía Laurea...)' : ''
            }`
          );
          const res = await importCatalogOrCanvasSubject({
            catalogEntry: entry,
            importGuide: importGuides,
            existingSubjects: workingSubjects,
          });
          if (res.created) {
            created += 1;
            workingSubjects.push(res.subject);
          } else {
            linked += 1;
          }
          topicsAdded += res.addedTopics;
          if (res.guideError) {
            warnings.push(`${entry.name}: ${res.guideError}`);
          }
        }
        setSelectedCatalogCodes(new Set());
      } else if (canvasCourses) {
        const chosen = canvasCourses.filter((c) => selectedCanvasIds.has(c.id));
        for (let i = 0; i < chosen.length; i += 1) {
          const course = chosen[i];
          const matchedEntry = matchCanvasCourseToCatalog(
            course.name,
            course.courseCode
          );
          setProgressText(
            `Importando ${i + 1}/${chosen.length}: ${
              matchedEntry?.name || course.name.split('-G ADE')[0].trim()
            }${importGuides && matchedEntry ? ' (guía Laurea...)' : ''}`
          );
          const res = await importCatalogOrCanvasSubject({
            catalogEntry: matchedEntry,
            canvasCourse: course,
            importGuide: importGuides && Boolean(matchedEntry),
            existingSubjects: workingSubjects,
          });
          if (res.created) {
            created += 1;
            workingSubjects.push(res.subject);
          } else {
            linked += 1;
          }
          topicsAdded += res.addedTopics;
          if (res.guideError) {
            warnings.push(`${course.courseCode || course.name}: ${res.guideError}`);
          }
        }
        setSelectedCanvasIds(new Set());
      }

      setResultSummary({ created, linked, topicsAdded, warnings });
    } finally {
      setImporting(false);
      setProgressText(null);
    }
  };

  const selectedCount =
    activeTab === 'catalog' ? selectedCatalogCodes.size : selectedCanvasIds.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => {
        if (!importing) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ucam-importer-title"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div>
              <h2 id="ucam-importer-title" className="text-base font-semibold tracking-tight">
                Importador UCAM ADE & Canvas LMS
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Plan en Extinción 2026/27, Guías Docentes de Laurea y cursos matriculados en Canvas.
              </p>
            </div>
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

        {/* Pestañas */}
        <div className="px-5 pt-3 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'catalog'
                ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Plan en Extinción UCAM ({UCAM_ADE_CATALOG.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('canvas')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
              activeTab === 'canvas'
                ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
            }`}
          >
            <CloudDownload className="w-3.5 h-3.5" />
            <span>Desde Canvas (canvas.ucam.edu)</span>
          </button>
        </div>

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {resultSummary && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2 text-xs text-emerald-700 dark:text-emerald-300">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Importación completada: +{resultSummary.created} asignaturas nuevas,{' '}
                  {resultSummary.linked} vinculadas/actualizadas y +{resultSummary.topicsAdded}{' '}
                  temas de guía docente.
                </span>
              </div>
              {resultSummary.warnings.length > 0 && (
                <ul className="list-disc pl-5 text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5">
                  {resultSummary.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'catalog' ? (
            <>
              {/* Filtros por curso + buscador */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCourseGroup('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    selectedCourseGroup === 'all'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  Todas
                </button>
                {UCAM_COURSE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setSelectedCourseGroup(group)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      selectedCourseGroup === group
                        ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar asignatura o código Laurea (ej. Econometría, 11918)..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSelectAllFilteredCatalog}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Seleccionar visibles ({filteredCatalog.length})
                </button>
              </div>

              {/* Lista de asignaturas del catálogo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredCatalog.map((entry) => {
                  const checked = selectedCatalogCodes.has(entry.laureaCode);
                  const exists = isCatalogEntryAlreadyInNexum(entry);
                  return (
                    <button
                      key={entry.laureaCode}
                      type="button"
                      onClick={() => toggleCatalogCode(entry.laureaCode)}
                      className={`text-left p-3 rounded-xl border transition-colors flex items-start gap-2.5 ${
                        checked
                          ? 'border-blue-500 bg-blue-500/10'
                          : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] hover:border-zinc-400 dark:hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-zinc-300 dark:border-zinc-700'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: entry.suggestedColor }}
                          />
                          <span className="text-xs font-medium truncate">
                            {entry.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-zinc-500">
                          <span className="font-mono">Laurea {entry.laureaCode}</span>
                          <span>·</span>
                          <span>
                            {entry.suggestedType === 'quantitative'
                              ? 'Cuantitativa'
                              : 'Teórica'}
                          </span>
                          {exists && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium">
                              Ya en Nexum
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* Pestaña Canvas */
            <div className="space-y-4">
              {canvasLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                  <p className="text-xs">Consultando tus asignaturas en canvas.ucam.edu...</p>
                </div>
              ) : canvasError ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-center space-y-3">
                  <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {canvasError.message}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {canvasError.needsSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigate({ page: 'settings' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>Configurar token en Ajustes</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadCanvasCourses()}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A]"
                    >
                      Reintentar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Se han detectado{' '}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {visibleCanvasCourses.length}
                      </strong>{' '}
                      cursos activos en Canvas.
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-500">
                      <input
                        type="checkbox"
                        checked={showInstitutional}
                        onChange={(e) => setShowInstitutional(e.target.checked)}
                        className="rounded accent-blue-600"
                      />
                      <span>Mostrar Secretaría / Tutor Online</span>
                    </label>
                  </div>

                  <div className="space-y-2">
                    {visibleCanvasCourses.map((course) => {
                      const checked = selectedCanvasIds.has(course.id);
                      const matched = matchCanvasCourseToCatalog(
                        course.name,
                        course.courseCode
                      );
                      const alreadyLinked = existingSubjects.some(
                        (s) => s.canvasCourseId === course.id
                      );
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => toggleCanvasId(course.id)}
                          className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                            checked
                              ? 'border-blue-500 bg-blue-500/10'
                              : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] hover:border-zinc-400 dark:hover:border-zinc-600'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold">
                                {matched?.name ?? course.name.split('-G ADE')[0].trim()}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400">
                                Canvas #{course.id}
                              </span>
                              {alreadyLinked && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                                  Vinculada
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span>{course.termName || 'Curso activo'}</span>
                              {matched ? (
                                <span className="text-blue-600 dark:text-blue-400">
                                  · Emparejada con Guía Laurea {matched.laureaCode} ({matched.course})
                                </span>
                              ) : (
                                <span className="text-zinc-400">· Sin guía Laurea automática</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer de acciones */}
        <div className="px-5 py-4 border-t border-[#E4E4E7] dark:border-[#27272A] bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={importGuides}
              disabled={importing}
              onChange={(e) => setImportGuides(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>Importar automáticamente Guía Docente de Laurea (temas, checklist y % examen)</span>
          </label>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {progressText && (
              <span className="text-[11px] text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5 mr-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="truncate max-w-[220px]">{progressText}</span>
              </span>
            )}
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={importing || selectedCount === 0}
              onClick={() => void handleRunImport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors"
            >
              {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                Importar ({selectedCount})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
