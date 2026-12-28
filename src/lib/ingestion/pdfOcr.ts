import type { PDFParse } from 'pdf-parse';
import path from 'node:path';

type PdfPage = { num: number; text: string };

// Render only textless pages, one at a time, within the chat request budget.
export async function recognizeScans(parser: PDFParse, pages: PdfPage[]) {
  const scans = pages.filter((page) => !page.text.trim());
  if (!scans.length) return false;
  if (scans.length > 10)
    throw new Error('Split the PDF into files with at most 10 scanned pages each.');

  const partial = scans.map((page) => page.num);
  const info = await parser.getInfo({ parsePageInfo: true, partial });
  const { default: tesseract } = await import('tesseract.js');
  const worker = await tesseract.createWorker('eng', tesseract.OEM.LSTM_ONLY, {
    langPath: path.join(process.cwd(), 'node_modules/@tesseract.js-data/eng/4.0.0_best_int'),
    cacheMethod: 'none',
    // Tesseract also rejects the job promise. Avoid an uncaught worker event.
    errorHandler: () => undefined,
  });
  const deadline = Date.now() + 20000;
  let changed = false;
  try {
    for (const page of scans) {
      const size = info.pages.find((item) => item.pageNumber === page.num);
      if (!size || !(size.width > 0 && size.height > 0)) continue;
      const scale = Math.min(3, 2000 / Math.max(size.width, size.height));
      const snapshot = await parser.getScreenshot({
        partial: [page.num],
        scale,
        imageBuffer: true,
        imageDataUrl: false,
      });
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('OCR timed out. Try a smaller PDF.');
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          worker.recognize(Buffer.from(snapshot.pages[0].data)),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('OCR timed out. Try a smaller PDF.')),
              remaining
            );
          }),
        ]);
        page.text = result.data.text.trim();
        if (page.text) changed = true;
      } finally {
        clearTimeout(timer);
      }
    }
    return changed;
  } finally {
    await worker.terminate();
  }
}
