import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { CheatSheetView } from '../components/subjects/CheatSheetView';
import { TopicEditor } from '../components/subjects/TopicEditor';
import { CanvasMaterialsPanel } from '../components/ucam/CanvasMaterialsPanel';
import { matchCanvasCourseToCatalog } from '../data/ucamCatalog';
import {
  findMatchingOfficialSlot,
  getOfficialExamSchedule,
} from '../data/ucamExams2026';
import { saveSubject, saveTopic, softDeleteTopic } from '../db/database';
import type {
  AppRoute,
  Flashcard,
  Subject,
  SubjectDetailTab,
  Topic,
  TopicStatus,
  UserConfig,
} from '../types/study';
import {
  calculateSubjectProgress,
  formatRelativeReviewDate,
  getDaysUntilExam,
  isTopicForgotten,
} from '../utils/planner';
import { applyLaureaGuideToSubject } from '../utils/ucamClient';

interface SubjectDetailPageProps {
  subject: Subject;
  topics: Topic[];
  flashcards: Flashcard[];
  userConfig: UserConfig;
  activeTab: SubjectDetailTab;
  selectedTopicId?: string;
  onNavigate: (route: AppRoute) => void;
  onEditSubject: (subject: Subject) => void;
}

const STATUS_OPTIONS: {
  value: TopicStatus;
  label: string;
  dotColor: string;
  activeClass: string;
}[] = [
  {
    value: 'not_started',
    label: 'Sin empezar',
    dotColor: 'bg-red-500',
    activeClass:
      'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40 font-semibold',
  },
  {
    value: 'reading',
    label: 'Leyendo',
    dotColor: 'bg-amber-500',
    activeClass:
      'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40 font-semibold',
  },
  {
    value: 'reviewing',
    label: 'Repasando',
    dotColor: 'bg-blue-500',
    activeClass:
      'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40 font-semibold',
  },
  {
    value: 'mastered',
    label: 'Dominado',
    dotColor: 'bg-emerald-500',
    activeClass:
      'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 font-semibold',
  },
];

export const SubjectDetailPage: React.FC<SubjectDetailPageProps> = ({
  subject,
  topics,
  flashcards,
  userConfig,
  activeTab,
  selectedTopicId,
  onNavigate,
  onEditSubject,
}) => {
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [addingTopic, setAddingTopic] = useState(false);

  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editingTopicTitle, setEditingTopicTitle] = useState('');
  const [confirmDeleteTopicId, setConfirmDeleteTopicId] = useState<string | null>(null);
  const [subTaskDrafts, setSubTaskDrafts] = useState<Record<string, string>>({});
  const [importingGuide, setImportingGuide] = useState(false);
  const [guideNotice, setGuideNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const detectedLaureaCode = useMemo(() => {
    if (subject.laureaCode) return subject.laureaCode;
    return matchCanvasCourseToCatalog(subject.name, subject.code ?? '')?.laureaCode ?? null;
  }, [subject.laureaCode, subject.name, subject.code]);

  const officialSchedule = useMemo(
    () => getOfficialExamSchedule(detectedLaureaCode, userConfig.examOverrides),
    [detectedLaureaCode, userConfig.examOverrides]
  );

  const matchingOfficialSlot = useMemo(
    () => findMatchingOfficialSlot(subject, userConfig.examOverrides),
    [subject, userConfig.examOverrides]
  );

  const handleSelectOfficialExamDate = async (date: string) => {
    await saveSubject({
      ...subject,
      laureaCode: subject.laureaCode || detectedLaureaCode || undefined,
      examDate: date,
    });
  };

  const handleImportGuide = async () => {
    if (!detectedLaureaCode) return;
    setImportingGuide(true);
    setGuideNotice(null);
    try {
      const res = await applyLaureaGuideToSubject(subject, detectedLaureaCode);
      setGuideNotice({
        type: 'success',
        text: `Guía docente de Laurea (${detectedLaureaCode}) importada: +${res.addedTopics} temas añadidos (peso examen: ${res.guide.examWeightPercent}%).`,
      });
    } catch (err) {
      setGuideNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo importar la guía docente de Laurea.',
      });
    } finally {
      setImportingGuide(false);
    }
  };

  const orderedTopics = useMemo(
    () => [...topics].sort((a, b) => a.order - b.order),
    [topics]
  );

  const progressPercent = useMemo(
    () => calculateSubjectProgress(orderedTopics),
    [orderedTopics]
  );
  const masteredCount = useMemo(
    () => orderedTopics.filter((t) => t.status === 'mastered').length,
    [orderedTopics]
  );
  const daysLeft = useMemo(() => getDaysUntilExam(subject.examDate), [subject.examDate]);

  const cardsCountByTopic = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of flashcards) {
      map.set(c.topicId, (map.get(c.topicId) ?? 0) + 1);
    }
    return map;
  }, [flashcards]);

  const currentEditorTopic = useMemo(() => {
    if (selectedTopicId) {
      const found = orderedTopics.find((t) => t.id === selectedTopicId);
      if (found) return found;
    }
    return orderedTopics[0] ?? null;
  }, [orderedTopics, selectedTopicId]);

  const allFormulas = useMemo(
    () =>
      orderedTopics.flatMap((topic) =>
        topic.keyFormulas.map((formula) => ({
          topicTitle: topic.title,
          formula,
        }))
      ),
    [orderedTopics]
  );

  useEffect(() => {
    setConfirmDeleteTopicId(null);
    setEditingTopicId(null);
  }, [subject.id]);

  const handleSwitchTab = (tab: SubjectDetailTab, topicId?: string) => {
    onNavigate({
      page: 'subject',
      subjectId: subject.id,
      tab,
      topicId: topicId ?? selectedTopicId,
    });
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTopicTitle.trim();
    if (!title) return;

    setAddingTopic(true);
    try {
      const maxOrder = orderedTopics.reduce((max, t) => Math.max(max, t.order), 0);
      await saveTopic({
        id: crypto.randomUUID(),
        subjectId: subject.id,
        order: maxOrder + 1,
        title,
        status: 'not_started',
        lastReviewedAt: null,
        summaryMarkdown: '',
        keyFormulas: [],
        subTasks: [],
        deletedAt: null,
      });
      setNewTopicTitle('');
    } finally {
      setAddingTopic(false);
    }
  };

  const handleStatusChange = async (topic: Topic, nextStatus: TopicStatus) => {
    const nowIso = new Date().toISOString();
    await saveTopic({
      ...topic,
      status: nextStatus,
      lastReviewedAt: nextStatus === 'not_started' ? null : nowIso,
    });
  };

  const handleMarkReviewedToday = async (topic: Topic) => {
    await saveTopic({
      ...topic,
      lastReviewedAt: new Date().toISOString(),
    });
  };

  const handleSaveTopicTitle = async (topic: Topic) => {
    const trimmed = editingTopicTitle.trim();
    if (trimmed && trimmed !== topic.title) {
      await saveTopic({ ...topic, title: trimmed });
    }
    setEditingTopicId(null);
  };

  const handleMoveTopic = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedTopics.length) return;

    const current = orderedTopics[index];
    const neighbor = orderedTopics[targetIndex];
    const currentOrder = current.order;
    const neighborOrder =
      neighbor.order === currentOrder ? currentOrder + direction : neighbor.order;

    await Promise.all([
      saveTopic({ ...current, order: neighborOrder }),
      saveTopic({ ...neighbor, order: currentOrder }),
    ]);
  };

  const handleDeleteTopic = async (topicId: string) => {
    await softDeleteTopic(topicId);
    setConfirmDeleteTopicId(null);
  };

  const handleToggleSubTask = async (topic: Topic, subTaskId: string) => {
    const nextSubTasks = topic.subTasks.map((st) =>
      st.id === subTaskId ? { ...st, completed: !st.completed } : st
    );
    await saveTopic({ ...topic, subTasks: nextSubTasks });
  };

  const handleAddSubTask = async (topic: Topic, e: React.FormEvent) => {
    e.preventDefault();
    const draft = (subTaskDrafts[topic.id] ?? '').trim();
    if (!draft) return;

    await saveTopic({
      ...topic,
      subTasks: [
        ...topic.subTasks,
        { id: crypto.randomUUID(), title: draft, completed: false },
      ],
    });
    setSubTaskDrafts((prev) => ({ ...prev, [topic.id]: '' }));
  };

  const handleDeleteSubTask = async (topic: Topic, subTaskId: string) => {
    const nextSubTasks = topic.subTasks.filter((st) => st.id !== subTaskId);
    await saveTopic({ ...topic, subTasks: nextSubTasks });
  };

  const tabs: {
    id: SubjectDetailTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'syllabus', label: 'Temario', icon: ListChecks },
    { id: 'editor', label: 'Editor de Tema', icon: FileText },
    { id: 'cheatsheet', label: 'Formulario Rápido', icon: BookOpen },
  ];

  return (
    <div className="space-y-6">
      {/* Cabecera de asignatura (no-print para que el Cheat Sheet salga limpio en papel) */}
      <div className="no-print space-y-4">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'dashboard' })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver al Command Center</span>
        </button>

        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
          <div className="h-1.5 w-full" style={{ backgroundColor: subject.color }} />
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
                    {subject.name}
                  </h1>
                  {subject.code && (
                    <span className="px-2 py-0.5 text-xs font-mono rounded-md border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 dark:text-zinc-400">
                      {subject.code}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {subject.type === 'quantitative' ? (
                      <>
                        <Calculator className="w-3 h-3 text-blue-500" />
                        Cuantitativa
                      </>
                    ) : (
                      <>
                        <Scale className="w-3 h-3 text-amber-500" />
                        Teórica / Jurídica
                      </>
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Examen: <strong className="font-mono text-zinc-800 dark:text-zinc-200">{subject.examDate}</strong>
                    {matchingOfficialSlot && (
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        · {matchingOfficialSlot.slot.time}
                        {matchingOfficialSlot.slot.room
                          ? ` · Aula ${matchingOfficialSlot.slot.room}`
                          : ''}
                      </span>
                    )}
                    <span>
                      (
                      {daysLeft < 0
                        ? 'Finalizado'
                        : daysLeft === 0
                        ? '¡Hoy!'
                        : `en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`}
                      )
                    </span>
                  </span>
                  <span>·</span>
                  <span>Peso: {subject.examWeightPercent}%</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ page: 'flashcards', subjectId: subject.id })
                    }
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {flashcards.length} flashcards
                  </button>
                </div>

                {officialSchedule && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-zinc-400">Convocatorias 26/27:</span>
                    {officialSchedule.parcial && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleSelectOfficialExamDate(officialSchedule.parcial!.date)
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                          subject.examDate === officialSchedule.parcial.date
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold'
                            : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        Parcial: {officialSchedule.parcial.date}
                      </button>
                    )}
                    {officialSchedule.final && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleSelectOfficialExamDate(officialSchedule.final!.date)
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                          subject.examDate === officialSchedule.final.date
                            ? 'border-blue-500/50 bg-blue-500/15 text-blue-700 dark:text-blue-300 font-semibold'
                            : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        Final: {officialSchedule.final.date}
                      </button>
                    )}
                    {officialSchedule.recuperacion && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleSelectOfficialExamDate(officialSchedule.recuperacion!.date)
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono border transition-colors ${
                          subject.examDate === officialSchedule.recuperacion.date
                            ? 'border-purple-500/50 bg-purple-500/15 text-purple-700 dark:text-purple-300 font-semibold'
                            : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        Recup: {officialSchedule.recuperacion.date}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {detectedLaureaCode && (
                  <button
                    type="button"
                    disabled={importingGuide}
                    onClick={() => void handleImportGuide()}
                    title={`Descargar temario y sistema de evaluación oficial (Laurea ${detectedLaureaCode})`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 disabled:opacity-50 transition-colors"
                  >
                    {importingGuide ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GraduationCap className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {subject.guideImportedAt ? 'Actualizar Guía Laurea' : 'Importar Guía Docente'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onEditSubject(subject)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar asignatura</span>
                </button>
              </div>
            </div>

            {guideNotice && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                  guideNotice.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
                }`}
              >
                <span>{guideNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setGuideNotice(null)}
                  aria-label="Cerrar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Progreso global */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Progreso ponderado ({masteredCount}/{orderedTopics.length} temas dominados)
                </span>
                <span className="font-mono font-semibold tabular-nums">{progressPercent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%`, backgroundColor: subject.color }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pestañas internas */}
      <div className="no-print flex items-center gap-1 border-b border-[#E4E4E7] dark:border-[#27272A] overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSwitchTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                isActive
                  ? 'border-blue-500 text-zinc-900 dark:text-zinc-50'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.id === 'cheatsheet' && allFormulas.length > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {allFormulas.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Contenido de la pestaña activa */}
      {activeTab === 'syllabus' && (
        <div className="space-y-4">
          {/* Materiales del Aula Virtual Canvas visibles al entrar en la asignatura */}
          <CanvasMaterialsPanel
            subject={subject}
            topics={orderedTopics}
            onNavigate={onNavigate}
            onImportCompleteNotice={(text) =>
              setGuideNotice({ type: 'success', text })
            }
          />

          {/* Añadir nuevo tema */}
          <form onSubmit={handleCreateTopic} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              placeholder="Añadir nuevo tema (ej. Tema 4: Variables Instrumentales y Endogeneidad)..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={addingTopic || !newTopicTitle.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Añadir tema</span>
            </button>
          </form>

          {orderedTopics.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Esta asignatura todavía no tiene temas. Añade el primero arriba para empezar a estructurar el temario.
            </div>
          ) : (
            <div className="space-y-3">
              {orderedTopics.map((topic, index) => {
                const forgotten = isTopicForgotten(topic);
                const isHighlighted = selectedTopicId === topic.id;
                const completedSubTasks = topic.subTasks.filter((s) => s.completed).length;
                const topicCardsCount = cardsCountByTopic.get(topic.id) ?? 0;

                return (
                  <div
                    key={topic.id}
                    className={`rounded-xl border bg-white dark:bg-[#18181B] p-4 sm:p-5 space-y-4 transition-colors ${
                      isHighlighted
                        ? 'border-blue-500/60 ring-1 ring-blue-500/20'
                        : forgotten
                        ? 'border-orange-500/40'
                        : 'border-[#E4E4E7] dark:border-[#27272A]'
                    }`}
                  >
                    {/* Fila superior: orden + título + acciones */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        {/* Controles de orden */}
                        <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => void handleMoveTopic(index, -1)}
                            aria-label="Subir tema"
                            className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-25"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === orderedTopics.length - 1}
                            onClick={() => void handleMoveTopic(index, 1)}
                            aria-label="Bajar tema"
                            className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-25"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex-1 min-w-0">
                          {editingTopicId === topic.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={editingTopicTitle}
                                onChange={(e) => setEditingTopicTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleSaveTopicTitle(topic);
                                  if (e.key === 'Escape') setEditingTopicId(null);
                                }}
                                className="flex-1 px-2.5 py-1 text-sm rounded-lg border border-blue-500 bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveTopicTitle(topic)}
                                aria-label="Guardar título"
                                className="p-1.5 rounded-lg bg-blue-500 text-white hover:bg-blue-600"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTopicId(null)}
                                aria-label="Cancelar edición"
                                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100">
                                {topic.title}
                              </h3>
                              {forgotten && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                                  <AlertTriangle className="w-3 h-3" />
                                  Repasar pronto
                                </span>
                              )}
                            </div>
                          )}

                          {/* Metadatos del tema */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                            <span>{formatRelativeReviewDate(topic.lastReviewedAt)}</span>
                            {forgotten && (
                              <button
                                type="button"
                                onClick={() => void handleMarkReviewedToday(topic)}
                                className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline font-medium"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Marcar repasado hoy
                              </button>
                            )}
                            <span>·</span>
                            <span>{topic.keyFormulas.length} fórmulas</span>
                            <span>·</span>
                            <span>{topicCardsCount} flashcards</span>
                          </div>
                        </div>
                      </div>

                      {/* Acciones del tema */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSwitchTab('editor', topic.id)}
                          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Apuntes</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingTopicId(topic.id);
                            setEditingTopicTitle(topic.title);
                          }}
                          aria-label="Renombrar tema"
                          title="Renombrar tema"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteTopicId === topic.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteTopic(topic.id)}
                              className="px-2 py-1 rounded-md text-[11px] font-medium bg-red-600 text-white hover:bg-red-700"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTopicId(null)}
                              className="p-1 text-zinc-400 hover:text-zinc-700"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTopicId(topic.id)}
                            aria-label="Eliminar tema"
                            title="Eliminar tema"
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Semáforo de Dominio (4 estados) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STATUS_OPTIONS.map((opt) => {
                        const isSelected = topic.status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => void handleStatusChange(topic, opt.value)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                              isSelected
                                ? opt.activeClass
                                : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full ${opt.dotColor}`} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => handleSwitchTab('editor', topic.id)}
                        className="sm:hidden ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Apuntes</span>
                      </button>
                    </div>

                    {/* Checklist de subTasks */}
                    <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                          Checklist del tema ({completedSubTasks}/{topic.subTasks.length})
                        </span>
                      </div>

                      {topic.subTasks.length > 0 && (
                        <ul className="space-y-1.5">
                          {topic.subTasks.map((sub) => (
                            <li
                              key={sub.id}
                              className="group flex items-center justify-between gap-2 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleSubTask(topic, sub.id)}
                                className="flex items-center gap-2 text-left flex-1 min-w-0 py-0.5"
                              >
                                {sub.completed ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                                )}
                                <span
                                  className={
                                    sub.completed
                                      ? 'line-through text-zinc-400 dark:text-zinc-500'
                                      : 'text-zinc-700 dark:text-zinc-200'
                                  }
                                >
                                  {sub.title}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteSubTask(topic, sub.id)}
                                aria-label="Eliminar subtarea"
                                className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-red-500 transition-opacity"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Añadir subtarea */}
                      <form
                        onSubmit={(e) => void handleAddSubTask(topic, e)}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={subTaskDrafts[topic.id] ?? ''}
                          onChange={(e) =>
                            setSubTaskDrafts((prev) => ({
                              ...prev,
                              [topic.id]: e.target.value,
                            }))
                          }
                          placeholder="Añadir subtarea (ej. Hacer relación de ejercicios)..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={!(subTaskDrafts[topic.id] ?? '').trim()}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                        >
                          Añadir
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'editor' && (
        <TopicEditor
          subject={subject}
          topics={orderedTopics}
          activeTopic={currentEditorTopic}
          userConfig={userConfig}
          onSelectTopic={(topicId) => handleSwitchTab('editor', topicId)}
          onNavigate={onNavigate}
        />
      )}

      {activeTab === 'cheatsheet' && (
        <CheatSheetView
          subject={subject}
          topics={orderedTopics}
          onGoToEditor={(topicId) => handleSwitchTab('editor', topicId)}
        />
      )}
    </div>
  );
};
