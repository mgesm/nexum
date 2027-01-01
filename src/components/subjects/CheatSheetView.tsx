import React, { useMemo, useState } from 'react';
import { FileText, Printer, Search, Sigma } from 'lucide-react';
import type { Subject, Topic } from '../../types/study';
import { FormulaLatex } from '../markdown/MathMarkdown';

interface CheatSheetViewProps {
  subject: Subject;
  topics: Topic[];
  onGoToEditor: (topicId?: string) => void;
}

export const CheatSheetView: React.FC<CheatSheetViewProps> = ({
  subject,
  topics,
  onGoToEditor,
}) => {
  const [query, setQuery] = useState('');

  const groupedTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...topics]
      .sort((a, b) => a.order - b.order)
      .map((topic) => {
        const filteredFormulas = topic.keyFormulas.filter((f) => {
          if (!q) return true;
          return (
            f.name.toLowerCase().includes(q) ||
            f.latex.toLowerCase().includes(q) ||
            (f.notes ?? '').toLowerCase().includes(q) ||
            topic.title.toLowerCase().includes(q)
          );
        });
        return {
          topic,
          formulas: filteredFormulas,
        };
      })
      .filter((group) => group.formulas.length > 0);
  }, [topics, query]);

  const totalFormulasCount = useMemo(
    () => topics.reduce((acc, t) => acc + t.keyFormulas.length, 0),
    [topics]
  );

  const handlePrint = () => {
    window.print();
  };

  if (totalFormulasCount === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-10 text-center space-y-3">
        <Sigma className="w-8 h-8 text-zinc-400 mx-auto" />
        <h3 className="text-sm font-semibold">
          Formulario vacío en {subject.name}
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          {subject.type === 'theoretical'
            ? 'Esta asignatura es de perfil teórico/jurídico, pero puedes añadir reglas nemotécnicas o fórmulas de cálculo (ej. indemnizaciones) desde el Editor de Tema.'
            : 'Añade fórmulas manualmente en la sección inferior del Editor de Tema o genéralas automáticamente desde tus PDFs con IA.'}
        </p>
        <button
          type="button"
          onClick={() => onGoToEditor(topics[0]?.id)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Ir al Editor de Tema</span>
        </button>
      </div>
    );
  }

  return (
    <div className="print-sheet space-y-6">
      {/* Barra de controles en pantalla (oculta al imprimir) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por nombre, símbolo o tema..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {totalFormulasCount}{' '}
            {totalFormulasCount === 1 ? 'fórmula registrada' : 'fórmulas registradas'}
          </span>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Formulario</span>
          </button>
        </div>
      </div>

      {/* Cabecera exclusiva de versión impresa */}
      <div className="hidden print-only border-b-2 border-zinc-900 pb-3 mb-4">
        <div className="flex items-baseline justify-between">
          <div>
            <h1 className="text-xl font-bold text-zinc-900">
              Formulario Rápido — {subject.name} {subject.code ? `(${subject.code})` : ''}
            </h1>
            <p className="text-xs text-zinc-600 mt-0.5">
              Nexum ADE · Examen: {subject.examDate} · {totalFormulasCount} fórmulas clave
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-500">nexum.</span>
        </div>
      </div>

      {/* Bloques agrupados por tema */}
      {groupedTopics.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-8">
          Ninguna fórmula coincide con "{query}".
        </p>
      ) : (
        <div className="space-y-6">
          {groupedTopics.map(({ topic, formulas }) => (
            <section key={topic.id} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] dark:border-[#27272A] print-border pb-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 print-heading">
                  {topic.title}
                </h3>
                <button
                  type="button"
                  onClick={() => onGoToEditor(topic.id)}
                  className="no-print text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Editar en tema
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 print-grid-2 gap-3.5">
                {formulas.map((formula) => (
                  <article
                    key={formula.id}
                    className="print-card rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 print-text">
                        {formula.name}
                      </h4>
                      <div className="my-2.5 py-1 text-zinc-900 dark:text-zinc-50 print-text">
                        <FormulaLatex latex={formula.latex} displayMode />
                      </div>
                    </div>

                    {formula.notes && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 print-subtext border-t border-[#E4E4E7] dark:border-[#27272A] print-border pt-2">
                        {formula.notes}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
