import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Settings,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { saveFlashcardsBatch, saveTopic } from '../../db/database';
import type {
  AppRoute,
  CanvasModule,
  CanvasModuleItem,
  Flashcard,
  Subject,
  Topic,
  UserConfig,
} from '../../types/study';
import {
  generateExamDeckFromPdfs,
  type GeneratedQuizQuestion,
} from '../../utils/geminiClient';
import { extractTextFromPdf } from '../../utils/pdfExtractor';
import { generateLocalExamDeckFromPdfs } from '../../utils/pdfQuestionGenerator';
import { toLocalDateString } from '../../utils/planner';
import {
  fetchCanvasCourseDetails,
  fetchCanvasPdfInMemory,
  getCachedCourseDetails,
  UcamProxyError,
} from '../../utils/ucamClient';

export interface GeneratedStudyOutput {
  subjectId: string;
  flashcardsAdded: number;
  quizQuestions: GeneratedQuizQuestion[];
  engineUsed: 'gemini' | 'local';
  sourcesUsed: string[];
  targetTab: 'study' | 'quiz';
}

interface CanvasPdfStudyGeneratorModalProps {
  isOpen: boolean;
  subjects: Subject[];
  topics: Topic[];
  userConfig: UserConfig;
  initialSubjectId?: string;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onGenerated: (output: GeneratedStudyOutput) => void;
}

type GenerationGoal = 'both' | 'quiz' | 'flashcards';

export const CanvasPdfStudyGeneratorModal: React.FC<
  CanvasPdfStudyGeneratorModalProps
> = ({
  isOpen,
  subjects,
  topics,
  userConfig,
  initialSubjectId,
  onClose,
  onNavigate,
  onGenerated,
}) => {
  const defaultSubjectId = useMemo(() => {
    if (initialSubjectId && initialSubjectId !== 'all') return initialSubjectId;
    const withCanvas = subjects.find((s) => Boolean(s.canvasCourseId));
    return withCanvas?.id ?? subjects[0]?.id ?? '';
  }, [initialSubjectId, subjects]);

  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId);
  const [modules, setModules] = useState<CanvasModule[]>([]);
  const [loadingModules, setLoadingModules] = useState(false);
  const [modulesError, setModulesError] = useState<{
    message: string;
    expired: boolean;
  } | null>(null);

  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [selectedPdfIds, setSelectedPdfIds] = useState<Set<string>>(new Set());
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(new Set());
  const [localPdfFiles, setLocalPdfFiles] = useState<File[]>([]);

  const [goal, setGoal] = useState<GenerationGoal>('both');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const hasGeminiKey = Boolean(userConfig.geminiApiKey.trim());
  const [useAiEngine, setUseAiEngine] = useState<boolean>(hasGeminiKey);

  const [generating, setGenerating] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) ?? null,
    [subjects, subjectId]
  );

  const subjectTopicsWithNotes = useMemo(
    () =>
      topics
        .filter(
          (t) =>
            t.subjectId === subjectId && t.summaryMarkdown.trim().length >= 80
        )
        .sort((a, b) => a.order - b.order),
    [topics, subjectId]
  );

  // Al abrir el modal, sincronizar asignatura inicial y motor
  useEffect(() => {
    if (!isOpen) return;
    setSubjectId(defaultSubjectId);
    setUseAiEngine(Boolean(userConfig.geminiApiKey.trim()));
    setGenError(null);
    setProgressText(null);
    setLocalPdfFiles([]);
  }, [isOpen, defaultSubjectId, userConfig.geminiApiKey]);

  // Cargar módulos PDF de Canvas al cambiar de asignatura
  useEffect(() => {
    if (!isOpen || !activeSubject) return;
    setSelectedPdfIds(new Set());
    setSelectedTopicIds(new Set());
    setModulesError(null);
    setGenError(null);

    if (!activeSubject.canvasCourseId) {
      setModules([]);
      return;
    }

    let cancelled = false;
    const courseId = activeSubject.canvasCourseId;

    const cached = getCachedCourseDetails(courseId);
    if (cached && cached.modules.length > 0) {
      setModules(cached.modules);
      setExpandedModules(new Set(cached.modules.map((m) => m.id)));
    } else {
      setModules([]);
    }

    setLoadingModules(true);
    void fetchCanvasCourseDetails(courseId)
      .then((res) => {
        if (cancelled) return;
        setModules(res.modules);
        setExpandedModules(new Set(res.modules.map((m) => m.id)));
      })
      .catch((err) => {
        if (cancelled) return;
        const expired =
          err instanceof UcamProxyError &&
          (err.code === 'CANVAS_TOKEN_EXPIRED' ||
            err.code === 'CANVAS_NOT_CONFIGURED' ||
            err.status === 401);
        setModulesError({
          message:
            err instanceof Error
              ? err.message
              : 'No se pudieron cargar los PDFs de Canvas.',
          expired: Boolean(expired),
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingModules(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeSubject?.id, activeSubject?.canvasCourseId]);

  const pdfModules = useMemo(
    () =>
      modules
        .map((m) => ({
          ...m,
          pdfItems: m.items.filter((it) => it.type === 'File' && it.fileId && it.isPdf),
        }))
        .filter((m) => m.pdfItems.length > 0),
    [modules]
  );

  const allPdfItems = useMemo(
    () => pdfModules.flatMap((m) => m.pdfItems),
    [pdfModules]
  );

  if (!isOpen) return null;

  const totalSelectedSources =
    selectedPdfIds.size + selectedTopicIds.size + localPdfFiles.length;

  const togglePdfItem = (id: string) => {
    setSelectedPdfIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModulePdfs = (items: CanvasModuleItem[]) => {
    const ids = items.map((i) => i.id);
    const allChecked = ids.every((id) => selectedPdfIds.has(id));
    setSelectedPdfIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (allChecked) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleTopicSource = (id: string) => {
    setSelectedTopicIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleLocalFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) =>
      f.name.toLowerCase().endsWith('.pdf')
    );
    e.target.value = '';
    if (picked.length > 0) {
      setLocalPdfFiles((prev) => [...prev, ...picked]);
    }
  };

  const handleGenerate = async () => {
    if (!activeSubject || totalSelectedSources === 0) return;

    setGenerating(true);
    setGenError(null);

    try {
      const extractedSources: { name: string; text: string }[] = [];
      const selectedCanvasPdfs = allPdfItems.filter((it) =>
        selectedPdfIds.has(it.id)
      );

      let step = 0;
      const totalDocs =
        selectedCanvasPdfs.length + localPdfFiles.length + selectedTopicIds.size;

      // 1. Extraer texto de PDFs seleccionados de Canvas (en memoria, sin descargar al dispositivo)
      for (const pdfItem of selectedCanvasPdfs) {
        step += 1;
        setProgressText(
          `Leyendo PDF de Canvas (${step}/${totalDocs}): ${pdfItem.title}...`
        );
        const file = await fetchCanvasPdfInMemory(
          pdfItem.fileId!,
          activeSubject.canvasCourseId
        );
        const res = await extractTextFromPdf(file);
        if (res.text.trim().length >= 30) {
          extractedSources.push({ name: pdfItem.title, text: res.text });
        }
      }

      // 2. Extraer texto de PDFs locales añadidos manualmente (opcional)
      for (const localFile of localPdfFiles) {
        step += 1;
        setProgressText(
          `Leyendo PDF local (${step}/${totalDocs}): ${localFile.name}...`
        );
        const res = await extractTextFromPdf(localFile);
        if (res.text.trim().length >= 30) {
          extractedSources.push({ name: localFile.name, text: res.text });
        }
      }

      // 3. Incluir apuntes de temas seleccionados (opcional)
      for (const topic of subjectTopicsWithNotes) {
        if (!selectedTopicIds.has(topic.id)) continue;
        step += 1;
        setProgressText(`Cargando apuntes (${step}/${totalDocs}): ${topic.title}...`);
        extractedSources.push({
          name: topic.title,
          text: topic.summaryMarkdown,
        });
      }

      if (extractedSources.length === 0) {
        throw new Error(
          'Los PDFs seleccionados no contienen texto seleccionable (pueden estar escaneados como imagen). Prueba con otro PDF del temario.'
        );
      }

      const includeFlashcards = goal === 'both' || goal === 'flashcards';
      const includeQuiz = goal === 'both' || goal === 'quiz';

      let engineUsed: 'gemini' | 'local' = 'local';
      let generatedCards: { front: string; back: string }[] = [];
      let generatedQuizDrafts: Omit<GeneratedQuizQuestion, 'id' | 'subjectId'>[] = [];

      if (useAiEngine && userConfig.geminiApiKey.trim()) {
        engineUsed = 'gemini';
        setProgressText(
          `Generando ${questionCount} preguntas de examen con Gemini IA (${extractedSources.length} documentos)...`
        );
        const aiOut = await generateExamDeckFromPdfs({
          apiKey: userConfig.geminiApiKey,
          model: userConfig.geminiModel || 'gemini-2.5-flash',
          subjectType: activeSubject.type,
          subjectName: activeSubject.name,
          sources: extractedSources,
          questionCount,
          includeFlashcards,
          includeQuiz,
        });
        generatedCards = aiOut.flashcards;
        generatedQuizDrafts = aiOut.quizQuestions;
      } else {
        engineUsed = 'local';
        setProgressText(
          `Extrayendo ${questionCount} preguntas de examen desde tus PDFs...`
        );
        const localOut = generateLocalExamDeckFromPdfs({
          sources: extractedSources,
          questionCount,
          includeFlashcards,
          includeQuiz,
        });
        generatedCards = localOut.flashcards;
        generatedQuizDrafts = localOut.quizQuestions;
      }

      // Guardar flashcards en Dexie + Supabase si procede
      let flashcardsAdded = 0;
      if (includeFlashcards && generatedCards.length > 0) {
        setProgressText('Guardando flashcards en tu mazo y sincronizando...');
        const subjectTopics = topics
          .filter((t) => t.subjectId === activeSubject.id)
          .sort((a, b) => a.order - b.order);

        let targetTopicId = subjectTopics[0]?.id;
        if (!targetTopicId) {
          const createdTopic: Topic = {
            id: crypto.randomUUID(),
            subjectId: activeSubject.id,
            order: 1,
            title: `Repaso PDFs · ${activeSubject.name}`,
            status: 'reading',
            lastReviewedAt: new Date().toISOString(),
            summaryMarkdown: '',
            keyFormulas: [],
            subTasks: [],
            deletedAt: null,
          };
          await saveTopic(createdTopic);
          targetTopicId = createdTopic.id;
        }

        const today = toLocalDateString(new Date());
        const newCards: Flashcard[] = generatedCards.map((c) => ({
          id: crypto.randomUUID(),
          subjectId: activeSubject.id,
          topicId: targetTopicId!,
          front: c.front,
          back: c.back,
          easeFactor: 2.5,
          intervalDays: 0,
          repetitions: 0,
          nextReviewDate: today,
          deletedAt: null,
        }));
        await saveFlashcardsBatch(newCards);
        flashcardsAdded = newCards.length;
      }

      const quizQuestions: GeneratedQuizQuestion[] = generatedQuizDrafts.map((q) => ({
        ...q,
        id: crypto.randomUUID(),
        subjectId: activeSubject.id,
      }));

      onGenerated({
        subjectId: activeSubject.id,
        flashcardsAdded,
        quizQuestions,
        engineUsed,
        sourcesUsed: extractedSources.map((s) => s.name),
        targetTab: includeQuiz && quizQuestions.length > 0 ? 'quiz' : 'study',
      });
      onClose();
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'No se pudieron generar las preguntas desde los PDFs.'
      );
    } finally {
      setGenerating(false);
      setProgressText(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={generating ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Generar Flashcards y Test desde PDFs del Aula Virtual"
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-500 shrink-0" />
              <span>Generar preguntas desde tus PDFs</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Elige los PDFs reales de tu Aula Virtual (Canvas) y crea un test de examen y flashcards SM-2 sobre tu temario.
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selector de asignatura y opciones */}
        <div className="px-5 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Asignatura
              </label>
              <select
                value={subjectId}
                disabled={generating}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B]"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.canvasCourseId ? '· Canvas' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Qué generar
              </label>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                {(
                  [
                    { id: 'both', label: 'Ambos' },
                    { id: 'quiz', label: 'Solo Test' },
                    { id: 'flashcards', label: 'Tarjetas' },
                  ] as { id: GenerationGoal; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={generating}
                    onClick={() => setGoal(opt.id)}
                    className={`py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                      goal === opt.id
                        ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-50 shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-500">Cantidad:</span>
              {[8, 10, 15].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={generating}
                  onClick={() => setQuestionCount(n)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium border transition-colors ${
                    questionCount === n
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-500'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {hasGeminiKey ? (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAiEngine}
                    disabled={generating}
                    onChange={(e) => setUseAiEngine(e.target.checked)}
                    className="rounded accent-blue-600"
                  />
                  <span>Usar Gemini IA ({userConfig.geminiModel || '2.5-flash'})</span>
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate({ page: 'settings' });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Settings className="w-3 h-3" />
                  <span>Motor local activo · Añadir Gemini IA en Ajustes</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Selección de PDFs del Aula Virtual */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {genError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{genError}</span>
            </div>
          )}

          {progressText && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span className="font-medium">{progressText}</span>
            </div>
          )}

          {/* Bloque 1: PDFs subidos en Canvas */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                <span>PDFs del Aula Virtual (Canvas)</span>
              </h3>
              {allPdfItems.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() =>
                      setSelectedPdfIds(new Set(allPdfItems.map((i) => i.id)))
                    }
                    className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                  >
                    Todos ({allPdfItems.length})
                  </button>
                  <span className="text-zinc-400">·</span>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setSelectedPdfIds(new Set())}
                    className="text-zinc-500 hover:underline"
                  >
                    Ninguno
                  </button>
                </div>
              )}
            </div>

            {!activeSubject?.canvasCourseId ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-4 text-xs text-zinc-500">
                Esta asignatura no está vinculada a un curso de Canvas. Puedes subir PDFs locales abajo o usar tus apuntes guardados.
              </div>
            ) : loadingModules && pdfModules.length === 0 ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                <span>Cargando PDFs de Canvas...</span>
              </div>
            ) : modulesError ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                <span>{modulesError.message}</span>
                {modulesError.expired && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate({ page: 'settings' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-medium shrink-0"
                  >
                    Ajustes
                  </button>
                )}
              </div>
            ) : pdfModules.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-4 text-xs text-zinc-500">
                No se encontraron archivos PDF publicados en los módulos de esta asignatura en Canvas.
              </div>
            ) : (
              <div className="space-y-2">
                {pdfModules.map((mod) => {
                  const expanded = expandedModules.has(mod.id);
                  const countSelected = mod.pdfItems.filter((it) =>
                    selectedPdfIds.has(it.id)
                  ).length;
                  const allSelected = countSelected === mod.pdfItems.length;
                  return (
                    <div
                      key={mod.id}
                      className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={generating}
                            onClick={() => toggleModulePdfs(mod.pdfItems)}
                            className="text-blue-600 dark:text-blue-400 shrink-0"
                          >
                            {allSelected ? (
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
                              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            )}
                            <span className="truncate">{mod.name}</span>
                          </button>
                        </div>
                        <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                          {countSelected}/{mod.pdfItems.length}
                        </span>
                      </div>

                      {expanded && (
                        <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                          {mod.pdfItems.map((item) => (
                            <label
                              key={item.id}
                              className="px-4 py-2 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                            >
                              <input
                                type="checkbox"
                                checked={selectedPdfIds.has(item.id)}
                                disabled={generating}
                                onChange={() => togglePdfItem(item.id)}
                                className="rounded accent-blue-600 shrink-0"
                              />
                              <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              <span className="truncate">{item.title}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bloque 2: Apuntes ya importados en Nexum (si existen) */}
          {subjectTopicsWithNotes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                O incluir apuntes ya guardados en esta asignatura
              </h3>
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {subjectTopicsWithNotes.map((t) => (
                  <label
                    key={t.id}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedTopicIds.has(t.id)}
                        disabled={generating}
                        onChange={() => toggleTopicSource(t.id)}
                        className="rounded accent-blue-600 shrink-0"
                      />
                      <span className="truncate">{t.title}</span>
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                      {Math.round(t.summaryMarkdown.length / 1000)}k chars
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Bloque 3: PDF local adicional */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer">
              <FileUp className="w-3.5 h-3.5" />
              <span>Añadir PDF local</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                disabled={generating}
                onChange={handleLocalFiles}
                className="hidden"
              />
            </label>
            {localPdfFiles.length > 0 && (
              <span className="text-[11px] text-zinc-500">
                {localPdfFiles.map((f) => f.name).join(', ')}
              </span>
            )}
          </div>
        </div>

        {/* Pie */}
        <div className="px-5 py-3.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-zinc-500">
            <strong className="font-mono text-zinc-800 dark:text-zinc-200">
              {totalSelectedSources}
            </strong>{' '}
            {totalSelectedSources === 1 ? 'documento seleccionado' : 'documentos seleccionados'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={generating || totalSelectedSources === 0}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generando...</span>
                </>
              ) : goal === 'quiz' ? (
                <>
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Crear Test ({questionCount} preg.)</span>
                </>
              ) : goal === 'flashcards' ? (
                <>
                  <Brain className="w-3.5 h-3.5" />
                  <span>Crear Flashcards ({questionCount})</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generar Test + Flashcards</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
