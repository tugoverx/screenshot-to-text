/**
 * OCR utility using Tesseract.js — runs entirely offline in the browser.
 * No data leaves the device; all processing happens locally.
 *
 * The bundled worker (tesseract.js 5.1.1) has a known failure mode: if the
 * WASM core factory rejects during initialization, the worker never posts a
 * response and the caller hangs forever at "initializing tesseract 0%".
 * To keep the popup responsive we:
 *   1. point corePath directly at the .js glue (skips the SIMD-detection branch),
 *   2. race the OCR job against a stall watchdog so the popup reports failure
 *      instead of hanging silently,
 *   3. surface worker-level errors via errorHandler.
 */

import { createWorker, type Worker } from 'tesseract.js';

export interface OCRResult {
  text: string;
  confidence: number;
}

export interface OCRProgress {
  status: string;
  progress: number;
}

/** Reject if the worker makes no progress for this long (ms). */
const STALL_TIMEOUT_MS = 45_000;

/**
 * Extract text from an image (data URL, blob, or canvas).
 * @param image - Image source (data URL, blob URL, or HTMLImageElement)
 * @param onProgress - Optional callback for progress updates
 * @returns OCR result with extracted text and confidence score
 */
export async function extractText(
  image: string | Blob,
  onProgress?: (progress: OCRProgress) => void
): Promise<OCRResult> {
  let worker: Worker | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;
  let rejectStall: ((err: Error) => void) | null = null;

  const clearStallTimer = () => {
    if (stallTimer !== null) {
      clearTimeout(stallTimer);
      stallTimer = null;
    }
  };

  // A promise that rejects when the worker goes silent for too long.
  const stallPromise = new Promise<never>((_, reject) => {
    rejectStall = reject;
  });

  const armStallTimer = () => {
    clearStallTimer();
    stallTimer = setTimeout(() => {
      rejectStall?.(
        new Error(
          'OCR engine did not respond in time. The local worker may have failed to start.'
        )
      );
    }, STALL_TIMEOUT_MS);
  };

  try {
    worker = await createWorker('eng', 1, {
      // All assets are bundled with the extension — nothing is fetched from a CDN.
      workerPath: chrome.runtime.getURL('tesseract/worker.min.js'),
      langPath: chrome.runtime.getURL('tessdata/'),
      // Point directly at the glue file (ends in .js) so the worker skips the
      // wasm-feature-detect branch and imports this file verbatim.
      corePath: chrome.runtime.getURL('tesseract/tesseract-core-simd-lstm.wasm.js'),
      // Spawn the worker as a real extension worker script instead of a blob URL.
      // MV3 CSP forbids blob workers that importScripts the worker itself; a
      // direct `new Worker(chrome.runtime.getURL(...))` is allowed.
      workerBlobURL: false,
      errorHandler: (e) => {
        // Surface worker/import errors instead of letting them vanish.
        console.error('[ocr] worker error:', e);
        rejectStall?.(new Error(`OCR worker error: ${e.message || String(e)}`));
      },
      logger: (m) => {
        if (onProgress && m.status) {
          onProgress({ status: m.status, progress: m.progress || 0 });
        }
        // Any progress message means the worker is alive — re-arm the watchdog.
        armStallTimer();
      },
    });

    armStallTimer();

    const { data } = await Promise.race([
      worker.recognize(image),
      stallPromise,
    ]);

    return {
      text: data.text.trim(),
      confidence: data.confidence || 0,
    };
  } finally {
    clearStallTimer();
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

/**
 * Extract text from a canvas element.
 */
export async function extractTextFromCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: OCRProgress) => void
): Promise<OCRResult> {
  return extractText(canvas.toDataURL('image/png'), onProgress);
}