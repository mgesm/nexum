import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Columns2,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Settings,
  Sigma,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { saveFlashcardsBatch, saveTopic } from '../../db/database';
import type {
  AppRoute,
  CanvasPageContent,
  Flashcard,
  KeyFormula,
  Subject,
  Topic,
  UserConfig,
} from '../../types/study';
import {
  generateTopicStudyPack,
  type GeminiStudyPackResult,
} from '../../utils/geminiClient';
import {
  extractTextFromPdf,
  type PdfExtractionResult,
} from '../../utils/pdfExtractor';
import { toLocalDateString } from '../../utils/planner';
import {
  FormulaLatex,
  MathMarkdown,
  normalizeRawLatex,
} from '../markdown/MathMarkdown';
import {
  PdfReaderModal,
  type PdfReaderSource,
} from '../pdf/PdfReaderModal';
import { CanvasModulePicker } from '../ucam/CanvasModulePicker';

interface TopicEditorProps {
  subject: Subject;
  topics: Topic[];
  activeTopic: Topic | null;
  userConfig: UserConfig;
  onSelectTopic: (topicId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

export const TopicEditor: React.FC<TopicEditorProps> = ({
  subject,
  topics,
  activeTopic,
  userConfig,
  onSelectTopic,
  onNavigate,
}) => {
  const [draftMarkdown, setDraftMarkdown] = useState<string>(
    activeTopic?.summaryMarkdown ?? ''
  );
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  // Modo vista: en móvil Editar vs Leer; en PC Dividido vs Solo Lectura
  const [mobileMode, setMobileMode] = useState<'edit' | 'read'>('edit');
  const [desktopReadOnly, setDesktopReadOnly] = useState(false);

  // Estado PDF
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string | null>(null);
  const [pdfResult, setPdfResult] = useState<PdfExtractionResult | null>(null);
  const [loadedPdfFile, setLoadedPdfFile] = useState<File | null>(null);
  const [pdfReaderSource, setPdfReaderSource] = useState<PdfReaderSource | null>(null);
  const [showRawPdfText, setShowRawPdfText] = useState(false);
  const [canvasPickerOpen, setCanvasPickerOpen] = useState(false);

  // Estado Gemini IA
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<GeminiStudyPackResult | null>(null);
  const [importAiFormulas, setImportAiFormulas] = useState(true);
  const [importAiFlashcards, setImportAiFlashcards] = useState(true);
  const [showMissingKeyNotice, setShowMissingKeyNotice] = useState(false);

  // Mensajes de feedback / error
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Editor de keyFormulas
  const [editingFormulaId, setEditingFormulaId] = useState<string | null>(null);
  const [formulaName, setFormulaName] = useState('');
  const [formulaLatex, setFormulaLatex] = useState('');
  const [formulaNotes, setFormulaNotes] = useState('');

  // Control de debounce y flush seguro al cambiar de tema o desmontar
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestTopicRef = useRef<Topic | null>(activeTopic);
  const latestDraftRef = useRef<string>(draftMarkdown);
  const isDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    latestDraftRef.current = draftMarkdown;
  }, [draftMarkdown]);

  // Al cambiar de tema activo: volcar cualquier borrador pendiente del tema anterior antes de cargar el nuevo
  useEffect(() => {
    const prevTopic = latestTopicRef.current;
    if (prevTopic && isDirtyRef.current && prevTopic.id !== activeTopic?.id) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      void saveTopic({
        ...prevTopic,
        summaryMarkdown: latestDraftRef.current,
      });
      isDirtyRef.current = false;
    }

    latestTopicRef.current = activeTopic;
    if (activeTopic && !isDirtyRef.current) {
      setDraftMarkdown(activeTopic.summaryMarkdown);
      setSaveStatus('saved');
    }
  }, [activeTopic?.id]);

  // Sincronizar si llega actualización remota vía Realtime y no hay edición local pendiente
  useEffect(() => {
    if (!activeTopic) return;
    latestTopicRef.current = activeTopic;
    if (!isDirtyRef.current && activeTopic.summaryMarkdown !== draftMarkdown) {
      setDraftMarkdown(activeTopic.summaryMarkdown);
    }
  }, [activeTopic?.summaryMarkdown]);

  // Flush al desmontar el componente
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (isDirtyRef.current && latestTopicRef.current) {
        void saveTopic({
          ...latestTopicRef.current,
          summaryMarkdown: latestDraftRef.current,
        });
        isDirtyRef.current = false;
      }
    };
  }, []);

  const showSuccess = (msg: string) => {
    setSuccessBanner(msg);
    window.setTimeout(() => {
      setSuccessBanner((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const persistMarkdownImmediately = async (nextMarkdown: string) => {
    if (!activeTopic) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setDraftMarkdown(nextMarkdown);
    latestDraftRef.current = nextMarkdown;
    isDirtyRef.current = false;
    setSaveStatus('saving');
    await saveTopic({
      ...activeTopic,
      summaryMarkdown: nextMarkdown,
    });
    setSaveStatus('saved');
  };

  const handleMarkdownChange = (value: string) => {
    setDraftMarkdown(value);
    latestDraftRef.current = value;
    isDirtyRef.current = true;
    setSaveStatus('saving');

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    const snapshotTopic = activeTopic;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (!snapshotTopic) return;
      isDirtyRef.current = false;
      void saveTopic({
        ...snapshotTopic,
        summaryMarkdown: value,
      }).then(() => setSaveStatus('saved'));
    }, 450);
  };

  const insertSnippet = (prefix: string, suffix = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      handleMarkdownChange(`${draftMarkdown}\n${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? draftMarkdown.length;
    const end = el.selectionEnd ?? draftMarkdown.length;
    const selected = draftMarkdown.slice(start, end) || placeholder;
    const next =
      draftMarkdown.slice(0, start) + prefix + selected + suffix + draftMarkdown.slice(end);
    handleMarkdownChange(next);

    window.requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + prefix.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const processPdfFile = async (file: File) => {
    setErrorBanner(null);
    setPdfLoading(true);
    setPdfProgress('Abriendo PDF...');

    try {
      const extracted = await extractTextFromPdf(file, (curr, total) => {
        setPdfProgress(`Extrayendo pág. ${curr}/${total}...`);
      });
      setLoadedPdfFile(file);
      setPdfResult(extracted);
      setShowRawPdfText(false);
      showSuccess(
        `PDF procesado: ${extracted.pageCount} páginas (${extracted.charCount.toLocaleString('es-ES')} caracteres).`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'No se pudo leer el archivo PDF.'
      );
    } finally {
      setPdfLoading(false);
      setPdfProgress(null);
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processPdfFile(file);
  };

  const handleAddCanvasAssignmentSubTask = async (title: string) => {
    if (!activeTopic) return;
    await saveTopic({
      ...activeTopic,
      summaryMarkdown: latestDraftRef.current,
      subTasks: [
        ...activeTopic.subTasks,
        { id: crypto.randomUUID(), title, completed: false },
      ],
    });
    isDirtyRef.current = false;
    showSuccess('Tarea de Canvas añadida a la checklist del tema.');
  };

  const handleImportCanvasPage = async (page: CanvasPageContent) => {
    const separator = draftMarkdown.trim() ? '\n\n---\n\n' : '';
    const linkLine = page.htmlUrl
      ? `\n\n[Abrir página original en Canvas](${page.htmlUrl})`
      : '';
    const appended = `${draftMarkdown.trim()}${separator}## ${page.title}\n\n${
      page.markdown || '_Página sin texto._'
    }${linkLine}`;
    await persistMarkdownImmediately(appended);
    showSuccess(`Página "${page.title}" importada desde Canvas.`);
  };

  const handleInsertPdfIntoNotes = async () => {
    if (!pdfResult || !pdfResult.text) return;
    const separator = draftMarkdown.trim() ? '\n\n---\n\n' : '';
    const appended = `${draftMarkdown.trim()}${separator}## Texto extraído (${pdfResult.fileName})\n\n${pdfResult.text}`;
    await persistMarkdownImmediately(appended);
    showSuccess('Texto del PDF añadido al editor de apuntes.');
  };

  const handleGenerateWithAi = async () => {
    if (!activeTopic) return;
    setErrorBanner(null);

    if (!userConfig.geminiApiKey.trim()) {
      setShowMissingKeyNotice(true);
      return;
    }

    setShowMissingKeyNotice(false);
    const sourceText = pdfResult?.text?.trim() ? pdfResult.text : draftMarkdown;

    if (sourceText.trim().length < 30) {
      setErrorBanner(
        'Sube primero un PDF de la asignatura o escribe/pega texto base en el editor para que Gemini pueda resumirlo.'
      );
      return;
    }

    setAiLoading(true);
    try {
      const pack = await generateTopicStudyPack({
        apiKey: userConfig.geminiApiKey,
        model: userConfig.geminiModel || 'gemini-2.5-flash',
        subjectType: subject.type,
        subjectName: subject.name,
        topicTitle: activeTopic.title,
        sourceText,
      });
      setAiResult(pack);
      setImportAiFormulas(pack.keyFormulas.length > 0);
      setImportAiFlashcards(pack.flashcards.length > 0);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Error al generar el resumen con Gemini.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiResult = async (mode: 'replace' | 'append') => {
    if (!activeTopic || !aiResult) return;

    const nextSummary =
      mode === 'replace' || !draftMarkdown.trim()
        ? aiResult.summaryMarkdown
        : `${draftMarkdown.trim()}\n\n---\n\n${aiResult.summaryMarkdown}`;

    const addedFormulas: KeyFormula[] =
      importAiFormulas && aiResult.keyFormulas.length > 0
        ? aiResult.keyFormulas.map((f) => ({
            id: crypto.randomUUID(),
            name: f.name,
            latex: normalizeRawLatex(f.latex),
            notes: f.notes,
          }))
        : [];

    const mergedFormulas = [...activeTopic.keyFormulas, ...addedFormulas];

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setDraftMarkdown(nextSummary);
    latestDraftRef.current = nextSummary;
    isDirtyRef.current = false;

    await saveTopic({
      ...activeTopic,
      summaryMarkdown: nextSummary,
      keyFormulas: mergedFormulas,
      status: activeTopic.status === 'not_started' ? 'reading' : activeTopic.status,
      lastReviewedAt: new Date().toISOString(),
    });

    let importedCardsCount = 0;
    if (importAiFlashcards && aiResult.flashcards.length > 0) {
      const todayStr = toLocalDateString(new Date());
      const newCards: Flashcard[] = aiResult.flashcards.map((c) => ({
        id: crypto.randomUUID(),
        subjectId: subject.id,
        topicId: activeTopic.id,
        front: c.front,
        back: c.back,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewDate: todayStr,
        deletedAt: null,
      }));
      await saveFlashcardsBatch(newCards);
      importedCardsCount = newCards.length;
    }

    setAiResult(null);
    showSuccess(
      `Resumen aplicado${
        addedFormulas.length > 0 ? ` · +${addedFormulas.length} fórmulas` : ''
      }${importedCardsCount > 0 ? ` · +${importedCardsCount} flashcards` : ''}.`
    );
  };

  // --- CRUD Manual de keyFormulas ---

  const resetFormulaForm = () => {
    setEditingFormulaId(null);
    setFormulaName('');
    setFormulaLatex('');
    setFormulaNotes('');
  };

  const handleEditFormula = (formula: KeyFormula) => {
    setEditingFormulaId(formula.id);
    setFormulaName(formula.name);
    setFormulaLatex(formula.latex);
    setFormulaNotes(formula.notes ?? '');
  };

  const handleSaveFormula = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;
    const cleanName = formulaName.trim();
    const cleanLatex = normalizeRawLatex(formulaLatex);
    if (!cleanName || !cleanLatex) return;

    const cleanNotes = formulaNotes.trim() || undefined;
    const nextFormulas = editingFormulaId
      ? activeTopic.keyFormulas.map((f) =>
          f.id === editingFormulaId
            ? { ...f, name: cleanName, latex: cleanLatex, notes: cleanNotes }
            : f
        )
      : [
          ...activeTopic.keyFormulas,
          {
            id: crypto.randomUUID(),
            name: cleanName,
            latex: cleanLatex,
            notes: cleanNotes,
          },
        ];

    await saveTopic({
      ...activeTopic,
      summaryMarkdown: latestDraftRef.current,
      keyFormulas: nextFormulas,
    });
    isDirtyRef.current = false;
    resetFormulaForm();
  };

  const handleDeleteFormula = async (formulaId: string) => {
    if (!activeTopic) return;
    await saveTopic({
      ...activeTopic,
      summaryMarkdown: latestDraftRef.current,
      keyFormulas: activeTopic.keyFormulas.filter((f) => f.id !== formulaId),
    });
    isDirtyRef.current = false;
    if (editingFormulaId === formulaId) {
      resetFormulaForm();
    }
  };

  if (!activeTopic) {
    return (
      <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center space-y-3">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Esta asignatura aún no tiene temas. Crea primero un tema en la pestaña Temario para redactar apuntes o subir un PDF.
        </p>
        <button
          type="button"
          onClick={() =>
            onNavigate({ page: 'subject', subjectId: subject.id, tab: 'syllabus' })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          <span>Ir a Temario</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Barra superior: selector de tema + Subir PDF + Generar IA + estado guardado */}
      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <select
            aria-label="Seleccionar tema"
            value={activeTopic.id}
            onChange={(e) => onSelectTopic(e.target.value)}
            className="max-w-full sm:max-w-md px-3 py-2 text-sm font-medium rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500">
            {saveStatus === 'saving' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Guardado</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handlePdfUpload}
            className="hidden"
          />

          <button
            type="button"
            disabled={pdfLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60 transition-colors"
          >
            {pdfLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                <span>{pdfProgress ?? 'Leyendo PDF...'}</span>
              </>
            ) : (
              <>
                <FileUp className="w-3.5 h-3.5" />
                <span>Subir PDF</span>
              </>
            )}
          </button>

          {subject.canvasCourseId && (
            <button
              type="button"
              disabled={pdfLoading}
              onClick={() => setCanvasPickerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 disabled:opacity-60 transition-colors"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>Desde Canvas</span>
            </button>
          )}

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleGenerateWithAi()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generando con Gemini...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generar Resumen + Flashcards con IA</span>
              </>
            )}
          </button>

          {/* Toggle PC: Vista dividida vs Solo lectura */}
          <button
            type="button"
            onClick={() => setDesktopReadOnly((v) => !v)}
            title={desktopReadOnly ? 'Mostrar editor dividido' : 'Modo lectura completa'}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {desktopReadOnly ? (
              <>
                <Columns2 className="w-3.5 h-3.5" />
                <span>Dividir</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Solo leer</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Avisos no bloqueantes (sin API key, errores o confirmaciones) */}
      {showMissingKeyNotice && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">No tienes una API Key de Google Gemini configurada</p>
              <p className="mt-0.5 opacity-90">
                Puedes seguir editando tus apuntes en Markdown/LaTeX y extrayendo texto de PDFs manualmente sin ningún bloqueo, o añadir tu clave local en Ajustes.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'settings' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Ir a Ajustes</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMissingKeyNotice(false)}
              aria-label="Cerrar aviso"
              className="p-1 text-amber-600 dark:text-amber-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-600 dark:text-red-400">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Cerrar error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successBanner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-400">
          <span>{successBanner}</span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            aria-label="Cerrar confirmación"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Panel Temporal de PDF extraído */}
      {pdfResult && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{pdfResult.fileName}</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {pdfResult.pageCount}{' '}
                  {pdfResult.pageCount === 1 ? 'página' : 'páginas'} ·{' '}
                  {pdfResult.charCount.toLocaleString('es-ES')} caracteres extraídos localmente
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {loadedPdfFile && (
                <button
                  type="button"
                  onClick={() =>
                    setPdfReaderSource({
                      title: loadedPdfFile.name,
                      file: loadedPdfFile,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Leer PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowRawPdfText((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B]"
              >
                {showRawPdfText ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Ocultar texto</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Ver texto</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!pdfResult.text}
                onClick={() => void handleInsertPdfIntoNotes()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
              >
                Insertar en apuntes
              </button>

              <button
                type="button"
                onClick={() => setPdfResult(null)}
                className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                Descartar PDF
              </button>
            </div>
          </div>

          {pdfResult.isLikelyScanned && (
            <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-700 dark:text-orange-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Este PDF contiene muy poco texto seleccionable. Es probable que sea un documento escaneado como imagen sin capa OCR.
              </span>
            </div>
          )}

          {showRawPdfText && (
            <pre className="p-3 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-[11px] font-mono whitespace-pre-wrap max-h-60 overflow-y-auto text-zinc-600 dark:text-zinc-300">
              {pdfResult.text || '(Sin texto seleccionable)'}
            </pre>
          )}
        </div>
      )}

      {/* Previsualización de resultado IA antes de reemplazar o añadir */}
      {aiResult && (
        <div className="rounded-xl border border-blue-500/40 bg-white dark:bg-[#18181B] p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-500" />
              <h3 className="text-sm font-semibold">
                Propuesta generada por Gemini ({subject.type === 'quantitative' ? 'Perfil Cuantitativo' : 'Perfil Jurídico/Teórico'})
              </h3>
            </div>
            {aiResult.wasTruncated && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400">
                Texto muy extenso: se procesaron los primeros 120.000 caracteres.
              </span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto p-4 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B]">
            <MathMarkdown content={aiResult.summaryMarkdown} />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {aiResult.keyFormulas.length > 0 && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importAiFormulas}
                  onChange={(e) => setImportAiFormulas(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>
                  Importar <strong>{aiResult.keyFormulas.length}</strong> fórmulas al formulario rápido
                </span>
              </label>
            )}

            {aiResult.flashcards.length > 0 && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importAiFlashcards}
                  onChange={(e) => setImportAiFlashcards(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>
                  Importar <strong>{aiResult.flashcards.length}</strong> flashcards al mazo SM-2
                </span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAiResult(null)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Descartar
            </button>
            {draftMarkdown.trim().length > 0 && (
              <button
                type="button"
                onClick={() => void handleApplyAiResult('append')}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
              >
                Añadir al final del resumen
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleApplyAiResult('replace')}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700"
            >
              Reemplazar resumen actual
            </button>
          </div>
        </div>
      )}

      {/* Toggle Móvil: Editar vs Leer */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
        <button
          type="button"
          onClick={() => setMobileMode('edit')}
          className={`py-2 text-xs font-medium rounded-lg transition-colors ${
            mobileMode === 'edit'
              ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Editar Markdown
        </button>
        <button
          type="button"
          onClick={() => setMobileMode('read')}
          className={`py-2 text-xs font-medium rounded-lg transition-colors ${
            mobileMode === 'read'
              ? 'bg-white dark:bg-[#18181B] text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          Leer (KaTeX + Tablas)
        </button>
      </div>

      {/* Área Dividida Editor + Vista Previa MathMarkdown */}
      <div
        className={`grid grid-cols-1 ${
          desktopReadOnly ? 'lg:grid-cols-1' : 'lg:grid-cols-2'
        } gap-4 items-stretch`}
      >
        {/* Columna Izquierda: Editor Markdown + Snippets */}
        {!desktopReadOnly && (
          <div
            className={`${
              mobileMode === 'read' ? 'hidden lg:flex' : 'flex'
            } flex-col rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden min-h-[440px]`}
          >
            {/* Barra de atajos Markdown/LaTeX */}
            <div className="px-3 py-2 border-b border-[#E4E4E7] dark:border-[#27272A] bg-zinc-50/70 dark:bg-zinc-900/50 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => insertSnippet('## ', '', 'Título de sección')}
                className="px-2 py-1 rounded text-[11px] font-mono border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                H2
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('**', '**', 'concepto clave')}
                className="px-2 py-1 rounded text-[11px] font-semibold border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('$', '$', '\\hat{\\beta}_1')}
                className="px-2 py-1 rounded text-[11px] font-mono text-blue-600 dark:text-blue-400 border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                $inline$
              </button>
              <button
                type="button"
                onClick={() =>
                  insertSnippet('\n$$\n', '\n$$\n', '\\hat{\\beta} = (X\'X)^{-1}X\'y')
                }
                className="px-2 py-1 rounded text-[11px] font-mono text-blue-600 dark:text-blue-400 border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                $$bloque$$
              </button>
              <button
                type="button"
                onClick={() =>
                  insertSnippet(
                    '\n| Criterio | Supuesto A | Supuesto B |\n|---|---|---|\n| Definición | ',
                    ' | Valor B |\n',
                    'Valor A'
                  )
                }
                className="px-2 py-1 rounded text-[11px] border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Tabla
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('\n> **Art. ET:** ', '\n', 'Cita normativa...')}
                className="px-2 py-1 rounded text-[11px] border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cita
              </button>
            </div>

            <textarea
              ref={textareaRef}
              value={draftMarkdown}
              onChange={(e) => handleMarkdownChange(e.target.value)}
              placeholder="Escribe tus apuntes en Markdown. Usa $...$ para fórmulas inline y $$...$$ para ecuaciones en bloque..."
              spellCheck={false}
              className="flex-1 w-full p-4 text-sm font-mono leading-relaxed bg-transparent resize-y focus:outline-none min-h-[390px]"
            />
          </div>
        )}

        {/* Columna Derecha: Vista previa en vivo MathMarkdown */}
        <div
          className={`${
            mobileMode === 'edit' && !desktopReadOnly ? 'hidden lg:flex' : 'flex'
          } flex-col rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden min-h-[440px]`}
        >
          <div className="px-4 py-2 border-b border-[#E4E4E7] dark:border-[#27272A] bg-zinc-50/70 dark:bg-zinc-900/50 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Vista previa en vivo (Markdown + KaTeX)
            </span>
          </div>
          <div className="p-5 flex-1 overflow-y-auto">
            <MathMarkdown content={draftMarkdown} />
          </div>
        </div>
      </div>

      {/* Sección inferior: Fórmulas Clave del Tema (keyFormulas) */}
      <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sigma className="w-4 h-4 text-blue-500" />
            <div>
              <h3 className="text-sm font-semibold">
                Fórmulas clave del tema ({activeTopic.keyFormulas.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Se recopilan automáticamente en la pestaña Formulario Rápido (Cheat Sheet) para imprimir.
              </p>
            </div>
          </div>
        </div>

        {/* Listado de fórmulas actuales */}
        {activeTopic.keyFormulas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeTopic.keyFormulas.map((formula) => (
              <div
                key={formula.id}
                className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {formula.name}
                    </h4>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditFormula(formula)}
                        aria-label={`Editar fórmula ${formula.name}`}
                        className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFormula(formula.id)}
                        aria-label={`Eliminar fórmula ${formula.name}`}
                        className="p-1 rounded text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="my-2 py-1">
                    <FormulaLatex latex={formula.latex} displayMode />
                  </div>
                </div>

                {formula.notes && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 border-t border-[#E4E4E7] dark:border-[#27272A] pt-2">
                    {formula.notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Formulario para añadir / editar fórmula */}
        <form
          onSubmit={(e) => void handleSaveFormula(e)}
          className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            {editingFormulaId ? 'Editar fórmula clave' : 'Añadir nueva fórmula clave'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Nombre *
              </label>
              <input
                type="text"
                required
                value={formulaName}
                onChange={(e) => setFormulaName(e.target.value)}
                placeholder="Ej. Estadístico Durbin-Watson"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Interpretación / Notas (opcional)
              </label>
              <input
                type="text"
                value={formulaNotes}
                onChange={(e) => setFormulaNotes(e.target.value)}
                placeholder="Ej. DW ≈ 2 indica ausencia de autocorrelación AR(1)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">
              Expresión LaTeX * (sin signos $$)
            </label>
            <input
              type="text"
              required
              value={formulaLatex}
              onChange={(e) => setFormulaLatex(e.target.value)}
              placeholder="DW = \frac{\sum_{t=2}^{T} (\hat{u}_t - \hat{u}_{t-1})^2}{\sum_{t=1}^{T} \hat{u}_t^2}"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {formulaLatex.trim() && (
            <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
              <span className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                Previsualización KaTeX
              </span>
              <FormulaLatex latex={formulaLatex} displayMode />
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            {editingFormulaId && (
              <button
                type="button"
                onClick={resetFormulaForm}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={!formulaName.trim() || !formulaLatex.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-40 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingFormulaId ? 'Actualizar fórmula' : 'Guardar fórmula'}</span>
            </button>
          </div>
        </form>
      </section>

      <CanvasModulePicker
        isOpen={canvasPickerOpen}
        subject={subject}
        onClose={() => setCanvasPickerOpen(false)}
        onPdfDownloaded={(file) => void processPdfFile(file)}
        onPageImported={handleImportCanvasPage}
        onAddAssignmentAsSubTask={handleAddCanvasAssignmentSubTask}
        onNavigate={onNavigate}
      />

      <PdfReaderModal
        source={pdfReaderSource}
        onClose={() => setPdfReaderSource(null)}
      />
    </div>
  );
};
