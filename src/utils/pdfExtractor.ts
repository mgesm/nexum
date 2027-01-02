import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Worker empaquetado por Vite con soporte de subruta (/nexum/) en GitHub Pages sin errores de CORS
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export interface PdfExtractionResult {
  fileName: string;
  pageCount: number;
  charCount: number;
  text: string;
  isLikelyScanned: boolean;
}

interface PdfTextItemLike {
  str: string;
  transform?: number[];
  hasEOL?: boolean;
}

function reconstructPageText(items: unknown[]): string {
  const lines: string[] = [];
  let currentLine: string[] = [];
  let lastY: number | null = null;

  for (const raw of items) {
    const item = raw as PdfTextItemLike;
    if (typeof item.str !== 'string') continue;

    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    const isNewLineByCoord =
      lastY !== null && y !== null && Math.abs(y - lastY) > 3.5;

    if (isNewLineByCoord && currentLine.length > 0) {
      lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
      currentLine = [];
    }

    if (item.str.trim()) {
      currentLine.push(item.str);
    }

    if (y !== null) {
      lastY = y;
    }

    if (item.hasEOL && currentLine.length > 0) {
      lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
      currentLine = [];
      lastY = null;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine.join(' ').replace(/\s+/g, ' ').trim());
  }

  return lines.filter(Boolean).join('\n');
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<PdfExtractionResult> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Selecciona un archivo PDF válido (.pdf).');
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
  });

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const pageTexts: string[] = [];
  let rawChars = 0;

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    onProgress?.(pageNum, pageCount);
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageText = reconstructPageText(textContent.items);
    rawChars += pageText.length;

    if (pageText) {
      pageTexts.push(`--- Página ${pageNum} ---\n${pageText}`);
    }
  }

  const combinedText = pageTexts
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const avgCharsPerPage = pageCount > 0 ? rawChars / pageCount : 0;
  const isLikelyScanned = pageCount > 0 && avgCharsPerPage < 45;

  return {
    fileName: file.name,
    pageCount,
    charCount: combinedText.length,
    text: combinedText,
    isLikelyScanned,
  };
}
