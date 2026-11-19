/**
 * Browser-only PDF export for carousels: each slide node (rendered at 1080x1350) is rasterised with
 * html-to-image as a JPEG (~0.9 quality keeps a 10-slide deck small) and placed on its own
 * 1080x1350 px page with jsPDF. Both libraries are loaded on demand.
 */
import { SLIDE_HEIGHT, SLIDE_WIDTH } from "./themes";

export interface PdfExportOptions {
  quality?: number;
  backgroundColor?: string;
  onProgress?: (done: number, total: number) => void;
}

/** Above this size the deck is re-rendered at a lower JPEG quality (database storage limit is 4 MB). */
export const PDF_SOFT_LIMIT_BYTES = 4 * 1024 * 1024;

async function renderOnce(nodes: HTMLElement[], quality: number, opts: PdfExportOptions): Promise<Blob> {
  const [{ toJpeg, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "px",
    format: [SLIDE_WIDTH, SLIDE_HEIGHT],
    hotfixes: ["px_scaling"],
    compress: true,
  });
  // Resolve web fonts once (IBM Plex Sans Arabic, Geist) instead of once per slide.
  let fontEmbedCSS: string | undefined;
  try {
    fontEmbedCSS = await getFontEmbedCSS(nodes[0]);
  } catch {
    fontEmbedCSS = undefined;
  }
  for (let i = 0; i < nodes.length; i++) {
    const dataUrl = await toJpeg(nodes[i], {
      quality,
      width: SLIDE_WIDTH,
      height: SLIDE_HEIGHT,
      canvasWidth: SLIDE_WIDTH,
      canvasHeight: SLIDE_HEIGHT,
      pixelRatio: 1,
      skipAutoScale: true,
      cacheBust: true,
      backgroundColor: opts.backgroundColor,
      fontEmbedCSS,
    });
    if (i > 0) pdf.addPage([SLIDE_WIDTH, SLIDE_HEIGHT], "portrait");
    pdf.addImage(dataUrl, "JPEG", 0, 0, SLIDE_WIDTH, SLIDE_HEIGHT, undefined, "FAST");
    opts.onProgress?.(i + 1, nodes.length);
  }
  return pdf.output("blob");
}

export async function renderSlidesToPdf(nodes: HTMLElement[], opts: PdfExportOptions = {}): Promise<Blob> {
  if (!nodes.length) throw new Error("Nothing to export.");
  const first = await renderOnce(nodes, opts.quality ?? 0.9, opts);
  if (first.size <= PDF_SOFT_LIMIT_BYTES) return first;
  return renderOnce(nodes, 0.72, opts);
}

export function pdfFileName(title: string): string {
  const base = title
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(0, 60);
  return `${base || "carousel"}.pdf`;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
