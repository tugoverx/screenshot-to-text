/**
 * OCR utility using Tesseract.js — runs entirely offline in the browser.
 * No data leaves the device; all processing happens locally.
 */

import { createWorker } from 'tesseract.js';

export interface OCRResult {
  text: string;
  confidence: number;
}

export interface OCRProgress {
  status: string;
  progress: number;
}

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
  const worker = await createWorker('eng', 1, {
    // All assets are bundled with the extension — nothing is fetched from a CDN.
    workerPath: chrome.runtime.getURL('tesseract/worker.min.js'),
    langPath: chrome.runtime.getURL('tessdata/'),
    corePath: chrome.runtime.getURL('tesseract/'),
    // Spawn the worker as a real extension worker script instead of a blob URL.
    // MV3 CSP forbids blob workers that `importScripts` the worker itself; a
    // direct `new Worker(chrome.runtime.getURL(...))` is allowed and the worker's
    // internal `importScripts` of the bundled WASM core is permitted under MV3.
    workerBlobURL: false,
    logger: (m) => {
      if (onProgress && m.status) {
        onProgress({
          status: m.status,
          progress: m.progress || 0,
        });
      }
    },
  });

  try {
    const { data } = await worker.recognize(image);
    return {
      text: data.text.trim(),
      confidence: data.confidence || 0,
    };
  } finally {
    await worker.terminate();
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