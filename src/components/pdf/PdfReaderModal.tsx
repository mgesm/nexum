import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  Moon,
  RotateCw,
  ScrollText,
  Sparkles,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pdfjsLib } from '../../utils/pdfExtractor';
import { triggerBrowserFileDownload } from '../../utils/ucamClient';

export interface PdfReaderSource {
  title: string;
  file?: File;
  loadFile?: () => Promise<File>;
}

interface PdfReaderModalProps {
  source: PdfReaderSource | null;
  onClose: () => void;
  onExtractToEditor?: (file: File) => void;
}

interface PdfPageCanvasProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
  zoom: number;
  rotation: number;
  nightMode: boolean;
  eager?: boolean;
  onVisible?: (pageNumber: number) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdf,
  pageNumber,
  targetWidth,
  zoom,
  rotation,
  nightMode,
  eager = false,
  onVisible,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [inView, setInView] = useState(eager);
  const [rendered, setRendered] = useState(false);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>(() => ({
    width: Math.max(260, Math.round(targetWidth * zoom)),
    height: Math.round(Math.max(260, targetWidth * zoom) * 1.414),
  }));

  // Lazy-rendering por IntersectionObserver para soportar PDFs largos sin consumir memoria en iPhone
  useEffect(() => {
    if (eager) {
      setInView(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
          }
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            onVisible?.(pageNumber);
          }
        }
      },
      {
        rootMargin: '500px 0px',
        threshold: [0.05, 0.35, 0.7],
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [eager, onVisible, pageNumber]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const fitScale = Math.max(0.35, targetWidth / baseViewport.width);
        const displayScale = fitScale * zoom;
        const viewport = page.getViewport({ scale: displayScale, rotation });

        const cssWidth = Math.round(viewport.width);
        const cssHeight = Math.round(viewport.height);
        setBoxSize({ width: cssWidth, height: cssHeight });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        // Cancelar cualquier render anterior sobre este mismo canvas
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore cancellation errors
          }
          renderTaskRef.current = null;
        }

        // Retina HiDPI (limitado a 2x para estabilidad de memoria en iOS Safari)
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          setRendered(true);
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name !== 'RenderingCancelledException') {
          // fallo silencioso si el usuario cerró rápido
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdf, pageNumber, targetWidth, zoom, rotation, inView]);

  return (
    <div
      ref={containerRef}
      data-pdf-page={pageNumber}
      className="relative mx-auto flex flex-col items-center"
      style={{ width: boxSize.width, minHeight: boxSize.height }}
    >
      <div
        className="relative rounded-lg overflow-hidden shadow-lg border border-black/10 dark:border-white/10 bg-white"
        style={{ width: boxSize.width, height: boxSize.height }}
      >
        <canvas
          ref={canvasRef}
          className="block transition-[filter] duration-200"
          style={
            nightMode
              ? { filter: 'invert(0.88) hue-rotate(180deg) contrast(0.95)' }
              : undefined
          }
        />
        {!rendered && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        )}
      </div>
      <span className="mt-1.5 text-[11px] font-mono text-zinc-400 select-none">
        {pageNumber}
      </span>
    </div>
  );
};

export const PdfReaderModal: React.FC<PdfReaderModalProps> = ({
  source,
  onClose,
  onExtractToEditor,
}) => {
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const [resolvedFile, setResolvedFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [viewMode, setViewMode] = useState<'scroll' | 'single'>('scroll');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [nightMode, setNightMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(760);

  // Medir el ancho disponible del visor para ajustar páginas al ancho de pantalla (móvil y PC)
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;

    const updateWidth = () => {
      const padded = el.clientWidth - (window.innerWidth < 640 ? 24 : 64);
      setContainerWidth(Math.max(280, Math.min(920, padded)));
    };
    updateWidth();

    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [source]);

  // Cargar el PDF en memoria (sin descargar al dispositivo) y abrirlo con pdfjs-dist
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      setPdfDoc(null);
      setResolvedFile(null);
      setNumPages(0);
      setCurrentPage(1);
      setPageInput('1');
      setZoom(1);
      setRotation(0);

      try {
        const file = source.file ?? (source.loadFile ? await source.loadFile() : null);
        if (!file) {
          throw new Error('No se pudo obtener el archivo PDF.');
        }
        if (cancelled) return;
        setResolvedFile(file);

        const buf = await file.arrayBuffer();
        if (cancelled) return;

        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buf),
        });
        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo abrir el PDF en el lector interno.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
  }, [source]);

  // Bloquear scroll del body mientras el lector está abierto
  useEffect(() => {
    if (!source) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [source]);

  const goToPage = useCallback(
    (target: number) => {
      if (numPages === 0) return;
      const clamped = Math.max(1, Math.min(numPages, target));
      setCurrentPage(clamped);
      setPageInput(String(clamped));

      if (viewMode === 'scroll' && scrollAreaRef.current) {
        const el = scrollAreaRef.current.querySelector(
          `[data-pdf-page="${clamped}"]`
        ) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else if (viewMode === 'single' && scrollAreaRef.current) {
        scrollAreaRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [numPages, viewMode]
  );

  // Atajos de teclado: Esc, flechas, +/-
  useEffect(() => {
    if (!source) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (viewMode === 'single') {
          e.preventDefault();
          goToPage(currentPage + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (viewMode === 'single') {
          e.preventDefault();
          goToPage(currentPage - 1);
        }
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [source, onClose, viewMode, currentPage, goToPage]);

  const handlePageVisible = useCallback((pageNum: number) => {
    setCurrentPage(pageNum);
    setPageInput(String(pageNum));
  }, []);

  const handlePageFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      goToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  if (!source) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#FAFAFA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
      role="dialog"
      aria-modal="true"
      aria-label={`Lector PDF: ${source.title}`}
    >
      {/* Barra superior del lector */}
      <header className="shrink-0 border-b border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Título */}
        <div className="flex items-center gap-2 min-w-0 max-w-full sm:max-w-[38%]">
          <FileText className="w-4 h-4 text-blue-500 shrink-0" />
          <h2 className="text-xs sm:text-sm font-semibold truncate">{source.title}</h2>
        </div>

        {/* Controles centrales: Paginación + Zoom + Modo */}
        {pdfDoc && numPages > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Paginación */}
            <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-0.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                aria-label="Página anterior"
                className="p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <form onSubmit={handlePageFormSubmit} className="inline-flex items-center px-1.5 text-xs font-mono">
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (Number.isFinite(parsed) && parsed !== currentPage) {
                      goToPage(parsed);
                    } else {
                      setPageInput(String(currentPage));
                    }
                  }}
                  aria-label="Número de página"
                  className="w-9 text-center bg-transparent focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                />
                <span className="text-zinc-400">/ {numPages}</span>
              </form>
              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => goToPage(currentPage + 1)}
                aria-label="Página siguiente"
                className="p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-35"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Zoom */}
            <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-0.5">
              <button
                type="button"
                disabled={zoom <= 0.5}
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                aria-label="Alejar"
                title="Alejar (-)"
                className="p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-35"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Ajustar al ancho"
                className="px-1.5 text-[11px] font-mono tabular-nums hover:text-blue-500"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                disabled={zoom >= 2.5}
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
                aria-label="Acercar"
                title="Acercar (+)"
                className="p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-35"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Vista continua vs Página única */}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'scroll' ? 'single' : 'scroll'))}
              title={
                viewMode === 'scroll'
                  ? 'Cambiar a vista página a página'
                  : 'Cambiar a scroll continuo'
              }
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {viewMode === 'scroll' ? (
                <>
                  <ScrollText className="w-3.5 h-3.5 text-blue-500" />
                  <span className="hidden md:inline">Continuo</span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5 text-blue-500" />
                  <span className="hidden md:inline">1 página</span>
                </>
              )}
            </button>

            {/* Rotar */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Rotar 90°"
              aria-label="Rotar documento"
              className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* Filtro noche para hojas blancas */}
            <button
              type="button"
              onClick={() => setNightMode((n) => !n)}
              title={nightMode ? 'Fondo blanco original' : 'Modo lectura nocturna (invertir hojas)'}
              aria-label="Alternar modo lectura nocturna"
              className={`p-1.5 rounded-lg border transition-colors ${
                nightMode
                  ? 'border-blue-500/50 bg-blue-500/15 text-blue-600 dark:text-blue-400'
                  : 'border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {nightMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        )}

        {/* Acciones derecha: Extraer + Descargar + Cerrar */}
        <div className="flex items-center gap-1.5 shrink-0">
          {resolvedFile && onExtractToEditor && (
            <button
              type="button"
              onClick={() => {
                onExtractToEditor(resolvedFile);
                onClose();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Extraer a apuntes</span>
            </button>
          )}

          {resolvedFile && (
            <button
              type="button"
              onClick={() => triggerBrowserFileDownload(resolvedFile)}
              title="Descargar copia al dispositivo"
              aria-label="Descargar PDF"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Guardar</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar lector PDF"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cerrar</span>
          </button>
        </div>
      </header>

      {/* Área de lectura */}
      <div
        ref={scrollAreaRef}
        className="flex-1 overflow-auto bg-zinc-200/70 dark:bg-[#0C0C0F] px-3 sm:px-6 py-5"
      >
        {loading ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center gap-3 text-zinc-500">
            <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
            <p className="text-xs sm:text-sm font-medium">Cargando PDF en el lector interno...</p>
          </div>
        ) : error ? (
          <div className="max-w-md mx-auto mt-16 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center space-y-3">
            <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              Volver
            </button>
          </div>
        ) : pdfDoc && numPages > 0 ? (
          viewMode === 'scroll' ? (
            <div className="space-y-5 pb-10">
              {Array.from({ length: numPages }, (_, idx) => (
                <PdfPageCanvas
                  key={`${idx + 1}-${rotation}`}
                  pdf={pdfDoc}
                  pageNumber={idx + 1}
                  targetWidth={containerWidth}
                  zoom={zoom}
                  rotation={rotation}
                  nightMode={nightMode}
                  eager={idx < 2}
                  onVisible={handlePageVisible}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 pb-8">
              <PdfPageCanvas
                key={`single-${currentPage}-${rotation}`}
                pdf={pdfDoc}
                pageNumber={currentPage}
                targetWidth={containerWidth}
                zoom={zoom}
                rotation={rotation}
                nightMode={nightMode}
                eager
              />
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>
                <span className="text-xs font-mono text-zinc-500">
                  {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => goToPage(currentPage + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] disabled:opacity-40"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )
        ) : null}
      </div>

      {/* Pie informativo discreto en móvil para recordar que el zoom 100% se ajusta al ancho */}
      {pdfDoc && zoom !== 1 && (
        <div className="sm:hidden shrink-0 px-3 py-1.5 border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] flex items-center justify-between text-[11px] text-zinc-500">
          <span>Zoom: {Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Ajustar al ancho</span>
          </button>
        </div>
      )}
    </div>
  );
};
