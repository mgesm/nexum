import React, { useMemo } from 'react';
import katex from 'katex';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

interface FormulaLatexProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

/**
 * Normaliza una expresión LaTeX eliminando delimitadores $...$ o $$...$$ envolventes
 * por si el usuario o la IA los incluyeron en keyFormulas.latex.
 */
export function normalizeRawLatex(raw: string): string {
  let clean = raw.trim();
  if (clean.startsWith('$$') && clean.endsWith('$$') && clean.length > 4) {
    clean = clean.slice(2, -2).trim();
  } else if (clean.startsWith('$') && clean.endsWith('$') && clean.length > 2) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

/**
 * Renderizador directo y seguro con KaTeX para tarjetas de keyFormulas y previsualización en vivo.
 * Nunca lanza excepciones ante sintaxis LaTeX incompleta.
 */
export const FormulaLatex: React.FC<FormulaLatexProps> = ({
  latex,
  displayMode = true,
  className = '',
}) => {
  const html = useMemo(() => {
    const clean = normalizeRawLatex(latex);
    if (!clean) return '';
    try {
      return katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      return '';
    }
  }, [latex, displayMode]);

  if (!html) {
    return (
      <span className="text-xs font-mono text-zinc-400 italic">
        Escribe una expresión LaTeX...
      </span>
    );
  }

  return (
    <div
      className={`overflow-x-auto max-w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

interface MathMarkdownProps {
  content: string;
  className?: string;
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="text-xl font-bold tracking-tight mt-6 mb-3 first:mt-0 text-zinc-900 dark:text-zinc-50 border-b border-[#E4E4E7] dark:border-[#27272A] pb-2">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-lg font-semibold tracking-tight mt-6 mb-2.5 first:mt-0 text-zinc-900 dark:text-zinc-100">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-base font-semibold mt-4 mb-2 text-zinc-800 dark:text-zinc-200">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 my-2.5 first:mt-0 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 my-2.5 space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 my-2.5 space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{children}</strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 pl-3.5 py-1 border-l-2 border-blue-500 bg-blue-500/5 rounded-r-lg text-sm text-zinc-700 dark:text-zinc-300 italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-[#E4E4E7] dark:border-[#27272A]" />,
  table: ({ children }) => (
    <div className="my-4 w-full overflow-x-auto rounded-xl border border-[#E4E4E7] dark:border-[#27272A]">
      <table className="w-full text-left border-collapse text-xs sm:text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-zinc-100/80 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 border-b border-[#E4E4E7] dark:border-[#27272A]">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">{children}</th>
  ),
  td: ({ children }) => (
    <td className="px-3.5 py-2.5 border-t border-[#E4E4E7] dark:border-[#27272A] text-zinc-700 dark:text-zinc-300 align-top">
      {children}
    </td>
  ),
  code: ({ className, children, ...props }) => {
    const isBlock = Boolean(className && className.includes('language-'));
    if (isBlock) {
      return (
        <code
          className={`block p-3.5 rounded-xl bg-zinc-900 text-zinc-100 font-mono text-xs overflow-x-auto my-3 ${className ?? ''}`}
          {...props}
        >
          {children}
        </code>
      );
    }
    return (
      <code
        className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 font-mono text-[12px] text-blue-600 dark:text-blue-400"
        {...props}
      >
        {children}
      </code>
    );
  },
};

const REHYPE_KATEX_OPTIONS = {
  throwOnError: false,
  strict: 'ignore',
  trust: false,
};

export const MathMarkdown: React.FC<MathMarkdownProps> = ({ content, className = '' }) => {
  if (!content.trim()) {
    return (
      <p className="text-sm text-zinc-400 dark:text-zinc-500 italic">
        Sin contenido todavía. Escribe en Markdown o usa $...$ y $$...$$ para fórmulas LaTeX.
      </p>
    );
  }

  return (
    <div className={`nexum-markdown max-w-none break-words ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, REHYPE_KATEX_OPTIONS]]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
