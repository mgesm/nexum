import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CanvasPdfStudyGeneratorModal,
  type GeneratedStudyOutput,
} from '../components/flashcards/CanvasPdfStudyGeneratorModal';
import { MathMarkdown } from '../components/markdown/MathMarkdown';
import { QuizMode } from '../components/flashcards/QuizMode';
import { StudyDeck } from '../components/flashcards/StudyDeck';
import { saveFlashcard, softDeleteFlashcard } from '../db/database';
import type {
  AppRoute,
  Flashcard,
  Subject,
  Topic,
  UserConfig,
} from '../types/study';
import type { GeneratedQuizQuestion } from '../utils/geminiClient';
import { toLocalDateString } from '../utils/planner';
import { isFlashcardDue } from '../utils/spacedRepetition';

interface FlashcardsPageProps {
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  userConfig: UserConfig;
  initialSubjectId?: string;
  onNavigate: (route: AppRoute) => void;
}

const PDF_QUIZ_STORAGE_KEY = 'nexum_pdf_quiz_cache_v1';

interface CachedPdfQuizMap {
  [subjectId: string]: {
    engine: 'gemini' | 'local';
    questions: GeneratedQuizQuestion[];
  };
}

function loadCachedPdfQuizzes(): CachedPdfQuizMap {
  try {
    const raw = localStorage.getItem(PDF_QUIZ_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CachedPdfQuizMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCachedPdfQuizzes(map: CachedPdfQuizMap): void {
  try {
    localStorage.setItem(PDF_QUIZ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

type FlashcardsTab = 'study' | 'quiz' | 'manage';

export const FlashcardsPage: React.FC<FlashcardsPageProps> = ({
  subjects,
  topics,
  flashcards,
  userConfig,
  initialSubjectId,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<FlashcardsTab>('study');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId ?? 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [pdfGeneratorOpen, setPdfGeneratorOpen] = useState(false);
  const [pdfQuizBySubject, setPdfQuizBySubject] = useState<CachedPdfQuizMap>(
    () => loadCachedPdfQuizzes()
  );
  const [generationBanner, setGenerationBanner] = useState<string | null>(null);

  // Formulario manual de creación/edición de flashcard
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [formSubjectId, setFormSubjectId] = useState<string>('');
  const [formTopicId, setFormTopicId] = useState<string>('');
  const [formFront, setFormFront] = useState('');
  const [formBack, setFormBack] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  useEffect(() => {
    setSelectedSubjectId(initialSubjectId ?? 'all');
  }, [initialSubjectId]);

  const subjectsById = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const topicsById = useMemo(() => {
    const map = new Map<string, Topic>();
    for (const t of topics) map.set(t.id, t);
    return map;
  }, [topics]);

  // Inicializar selectores del formulario de alta
  useEffect(() => {
    if (!formSubjectId && subjects.length > 0) {
      const defaultSubj =
        selectedSubjectId !== 'all' ? selectedSubjectId : subjects[0].id;
      setFormSubjectId(defaultSubj);
    }
  }, [subjects, selectedSubjectId, formSubjectId]);

  const topicsForFormSubject = useMemo(
    () =>
      topics
        .filter((t) => t.subjectId === formSubjectId)
        .sort((a, b) => a.order - b.order),
    [topics, formSubjectId]
  );

  useEffect(() => {
    if (
      topicsForFormSubject.length > 0 &&
      !topicsForFormSubject.some((t) => t.id === formTopicId)
    ) {
      setFormTopicId(topicsForFormSubject[0].id);
    } else if (topicsForFormSubject.length === 0) {
      setFormTopicId('');
    }
  }, [topicsForFormSubject, formTopicId]);

  const filteredCards = useMemo(() => {
    if (selectedSubjectId === 'all') return flashcards;
    return flashcards.filter((c) => c.subjectId === selectedSubjectId);
  }, [flashcards, selectedSubjectId]);

  const dueCards = useMemo(
    () => filteredCards.filter((c) => isFlashcardDue(c)),
    [filteredCards]
  );

  const managedCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return filteredCards;
    return filteredCards.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        (subjectsById.get(c.subjectId)?.name ?? '').toLowerCase().includes(q)
    );
  }, [filteredCards, searchQuery, subjectsById]);

  const handleFilterChange = (nextSubjectId: string) => {
    setSelectedSubjectId(nextSubjectId);
    onNavigate({
      page: 'flashcards',
      subjectId: nextSubjectId === 'all' ? undefined : nextSubjectId,
    });
  };

  const activePdfQuiz = useMemo(() => {
    if (selectedSubjectId !== 'all') {
      const entry = pdfQuizBySubject[selectedSubjectId];
      return entry
        ? { questions: entry.questions, engine: entry.engine }
        : { questions: [] as GeneratedQuizQuestion[], engine: null as 'gemini' | 'local' | null };
    }
    const allEntries = Object.values(pdfQuizBySubject);
    const merged = allEntries.flatMap((e) => e.questions);
    const engine = allEntries[0]?.engine ?? null;
    return { questions: merged, engine };
  }, [selectedSubjectId, pdfQuizBySubject]);

  const handleStudyGenerated = (output: GeneratedStudyOutput) => {
    if (output.quizQuestions.length > 0) {
      setPdfQuizBySubject((prev) => {
        const next: CachedPdfQuizMap = {
          ...prev,
          [output.subjectId]: {
            engine: output.engineUsed,
            questions: output.quizQuestions,
          },
        };
        saveCachedPdfQuizzes(next);
        return next;
      });
    }

    setSelectedSubjectId(output.subjectId);
    onNavigate({ page: 'flashcards', subjectId: output.subjectId });
    setActiveTab(output.targetTab);

    const parts: string[] = [];
    if (output.flashcardsAdded > 0) {
      parts.push(`${output.flashcardsAdded} flashcards SM-2 guardadas`);
    }
    if (output.quizQuestions.length > 0) {
      parts.push(`${output.quizQuestions.length} preguntas de test`);
    }
    const engineLabel = output.engineUsed === 'gemini' ? 'Gemini IA' : 'Motor local PDF';
    setGenerationBanner(
      `Listo (${engineLabel}): ${parts.join(' y ')} desde ${output.sourcesUsed.length} ${
        output.sourcesUsed.length === 1 ? 'documento' : 'documentos'
      }.`
    );
    window.setTimeout(() => setGenerationBanner(null), 6000);
  };

  const resetForm = () => {
    setEditingCardId(null);
    setFormFront('');
    setFormBack('');
  };

  const handleEditCard = (card: Flashcard) => {
    setEditingCardId(card.id);
    setFormSubjectId(card.subjectId);
    setFormTopicId(card.topicId);
    setFormFront(card.front);
    setFormBack(card.back);
    setActiveTab('manage');
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectId || !formTopicId || !formFront.trim() || !formBack.trim()) return;

    setSavingCard(true);
    try {
      const existing = editingCardId
        ? flashcards.find((c) => c.id === editingCardId)
        : undefined;

      await saveFlashcard({
        id: existing?.id ?? crypto.randomUUID(),
        subjectId: formSubjectId,
        topicId: formTopicId,
        front: formFront.trim(),
        back: formBack.trim(),
        easeFactor: existing?.easeFactor ?? 2.5,
        intervalDays: existing?.intervalDays ?? 0,
        repetitions: existing?.repetitions ?? 0,
        nextReviewDate: existing?.nextReviewDate ?? toLocalDateString(new Date()),
        deletedAt: null,
      });
      resetForm();
    } finally {
      setSavingCard(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera y Filtro por Asignatura */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Flashcards & Test</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Memorización activa con algoritmo SM-2, soporte completo de LaTeX y modo test.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPdfGeneratorOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generar desde PDFs Canvas</span>
          </button>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 tabular-nums">
            <Layers className="w-3.5 h-3.5" />
            <span>
              {dueCards.length} {dueCards.length === 1 ? 'pendiente hoy' : 'pendientes hoy'}
            </span>
          </span>

          <select
            aria-label="Filtrar por asignatura"
            value={selectedSubjectId}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="all">Todas las asignaturas ({flashcards.length})</option>
            {subjects.map((s) => {
              const count = flashcards.filter((c) => c.subjectId === s.id).length;
              return (
                <option key={s.id} value={s.id}>
                  {s.name} ({count})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {generationBanner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{generationBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setGenerationBanner(null)}
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pestañas */}
      <div className="flex items-center gap-1 border-b border-[#E4E4E7] dark:border-[#27272A] overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('study')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'study'
              ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <Brain className="w-4 h-4" />
          <span>Repasar hoy</span>
          {dueCards.length > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
              {dueCards.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('quiz')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'quiz'
              ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Modo Test (10 preg.)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('manage')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'manage'
              ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
              : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Gestionar Mazos ({filteredCards.length})</span>
        </button>
      </div>

      {/* Contenido de pestaña */}
      {activeTab === 'study' && (
        <StudyDeck
          dueCards={dueCards}
          allFilteredCards={filteredCards}
          subjectsById={subjectsById}
          topicsById={topicsById}
          onSwitchToQuiz={() => setActiveTab('quiz')}
        />
      )}

      {activeTab === 'quiz' && (
        <QuizMode
          filteredCards={filteredCards}
          allCards={flashcards}
          subjectsById={subjectsById}
          pdfQuizQuestions={activePdfQuiz.questions}
          pdfQuizEngine={activePdfQuiz.engine}
          onOpenPdfGenerator={() => setPdfGeneratorOpen(true)}
        />
      )}

      {activeTab === 'manage' && (
        <div className="space-y-6">
          {/* Formulario crear/editar tarjeta */}
          <form
            onSubmit={(e) => void handleSaveCard(e)}
            className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {editingCardId ? 'Editar flashcard' : 'Nueva flashcard manual'}
              </h2>
              {editingCardId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar edición</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Asignatura
                </label>
                <select
                  value={formSubjectId}
                  onChange={(e) => setFormSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B]"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Tema asociado
                </label>
                <select
                  value={formTopicId}
                  onChange={(e) => setFormTopicId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B]"
                >
                  {topicsForFormSubject.length === 0 ? (
                    <option value="">Crea primero un tema en esta asignatura</option>
                  ) : (
                    topicsForFormSubject.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Anverso (Pregunta — soporta Markdown y $LaTeX$)
                </label>
                <textarea
                  required
                  rows={3}
                  value={formFront}
                  onChange={(e) => setFormFront(e.target.value)}
                  placeholder="Ej. ¿Cuándo es insesgado el estimador MCO $\hat{\beta}$?"
                  className="w-full p-3 text-xs font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Reverso (Respuesta — soporta Markdown y $$LaTeX$$)
                </label>
                <textarea
                  required
                  rows={3}
                  value={formBack}
                  onChange={(e) => setFormBack(e.target.value)}
                  placeholder="Ej. Bajo exogeneidad estricta: $$E[u \mid X] = 0$$"
                  className="w-full p-3 text-xs font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {(formFront.trim() || formBack.trim()) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                    Vista previa anverso
                  </span>
                  <MathMarkdown content={formFront} />
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                    Vista previa reverso
                  </span>
                  <MathMarkdown content={formBack} />
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  savingCard || !formSubjectId || !formTopicId || !formFront.trim() || !formBack.trim()
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingCardId ? 'Guardar cambios' : 'Añadir flashcard'}</span>
              </button>
            </div>
          </form>

          {/* Listado y buscador de tarjetas */}
          <div className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar en tus flashcards..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            {managedCards.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                No hay tarjetas que coincidan con el filtro actual.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {managedCards.map((card) => {
                  const subj = subjectsById.get(card.subjectId);
                  const due = isFlashcardDue(card);
                  return (
                    <div
                      key={card.id}
                      className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {subj && (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: subj.color }}
                              />
                            )}
                            <span className="text-[11px] font-medium text-zinc-500 truncate">
                              {subj?.name ?? 'Asignatura'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                                due
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                              }`}
                            >
                              {due ? 'Hoy' : card.nextReviewDate}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleEditCard(card)}
                              aria-label="Editar tarjeta"
                              className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void softDeleteFlashcard(card.id)}
                              aria-label="Eliminar tarjeta"
                              className="p-1 rounded text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-xs font-medium">
                          <MathMarkdown content={card.front} />
                        </div>

                        <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A] text-xs">
                          <MathMarkdown content={card.back} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <CanvasPdfStudyGeneratorModal
        isOpen={pdfGeneratorOpen}
        subjects={subjects}
        topics={topics}
        userConfig={userConfig}
        initialSubjectId={selectedSubjectId}
        onClose={() => setPdfGeneratorOpen(false)}
        onNavigate={onNavigate}
        onGenerated={handleStudyGenerated}
      />
    </div>
  );
};
