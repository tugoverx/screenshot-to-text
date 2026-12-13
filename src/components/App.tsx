import { useCallback, useRef, useState } from 'react';
import { captureVisibleTab, cropImage, loadImage } from '../utils/capture';
import { extractText, type OCRProgress, type OCRResult } from '../utils/ocr';

type Stage = 'idle' | 'captured' | 'ocr' | 'done' | 'error';

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function App() {
  const [stage, setStage] = useState<Stage>('idle');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [croppedDataUrl, setCroppedDataUrl] = useState<string | null>(null);
  const [result, setResult] = useState<OCRResult | null>(null);
  const [progress, setProgress] = useState<OCRProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [copied, setCopied] = useState(false);

  const previewRef = useRef<HTMLImageElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [dragRect, setDragRect] = useState<Region | null>(null);

  const handleCapture = useCallback(async () => {
    try {
      setError(null);
      setResult(null);
      setCroppedDataUrl(null);
      setDragRect(null);
      setSelecting(false);
      const dataUrl = await captureVisibleTab();
      setImageDataUrl(dataUrl);
      setStage('captured');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Capture failed.');
      setStage('error');
    }
  }, []);

  // ---- Region selection (drag on preview) ----
  const toImageCoords = useCallback(
    (clientX: number, clientY: number) => {
      const img = previewRef.current;
      if (!img) return { x: 0, y: 0 };
      const rect = img.getBoundingClientRect();
      const scaleX = img.naturalWidth / rect.width;
      const scaleY = img.naturalHeight / rect.height;
      return {
        x: Math.max(0, Math.min(img.naturalWidth, (clientX - rect.left) * scaleX)),
        y: Math.max(0, Math.min(img.naturalHeight, (clientY - rect.top) * scaleY)),
      };
    },
    []
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!selecting) return;
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      dragStart.current = toImageCoords(e.clientX, e.clientY);
      setDragRect({ ...dragStart.current, width: 0, height: 0 });
    },
    [selecting, toImageCoords]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!selecting || !dragStart.current) return;
      const start = dragStart.current;
      const now = toImageCoords(e.clientX, e.clientY);
      setDragRect({
        x: Math.min(start.x, now.x),
        y: Math.min(start.y, now.y),
        width: Math.abs(now.x - start.x),
        height: Math.abs(now.y - start.y),
      });
    },
    [selecting, toImageCoords]
  );

  const onPointerUp = useCallback(() => {
    dragStart.current = null;
  }, []);

  const applyRegion = useCallback(() => {
    if (!dragRect || !imageDataUrl || dragRect.width < 4 || dragRect.height < 4) return;
    loadImage(imageDataUrl)
      .then((img) => {
        setCroppedDataUrl(cropImage(img, dragRect));
        setSelecting(false);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Crop failed.'));
  }, [dragRect, imageDataUrl]);

  // ---- OCR ----
  const handleOcr = useCallback(async () => {
    const source = croppedDataUrl ?? imageDataUrl;
    if (!source) return;
    try {
      setStage('ocr');
      setProgress({ status: 'loading', progress: 0 });
      const res = await extractText(source, setProgress);
      setResult(res);
      setStage('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OCR failed.');
      setStage('error');
    }
  }, [croppedDataUrl, imageDataUrl]);

  // ---- Copy / download ----
  const handleCopy = useCallback(async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, [result]);

  const handleDownload = useCallback(() => {
    if (!result) return;
    const blob = new Blob([result.text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `extracted-text-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [result]);

  const reset = useCallback(() => {
    setStage('idle');
    setImageDataUrl(null);
    setCroppedDataUrl(null);
    setResult(null);
    setProgress(null);
    setError(null);
    setDragRect(null);
    setSelecting(false);
  }, []);

  return (
    <div className="app-shell flex min-h-screen flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent/15 text-accent">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7V5a2 2 0 0 1 2-2h2" />
              <path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
              <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
              <line x1="7" y1="12" x2="17" y2="12" />
            </svg>
          </span>
          <div className="leading-tight">
            <h1 className="text-[13px] font-semibold tracking-tight text-ink">Screenshot to Text</h1>
            <p className="text-[10px] text-faint">Local OCR engine</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[10px] font-medium text-dim">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          Offline
        </span>
      </header>

      <main className="flex flex-1 flex-col px-5 py-5">
        {/* Idle state */}
        {stage === 'idle' && (
          <div className="animate-fade-in flex flex-1 flex-col items-center justify-center gap-5 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-2xl border border-border bg-surface text-accent animate-pulse-ring">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="9" cy="9" r="2" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-ink">Capture any region, get clean text</p>
              <p className="max-w-[260px] text-xs leading-relaxed text-dim">
                Everything runs on-device. No screenshots or text ever leave your machine.
              </p>
            </div>
            <button
              onClick={handleCapture}
              className="rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-[#04241f] shadow-[0_8px_24px_-8px_var(--accent-glow)] transition hover:bg-accent-dim active:scale-[0.98]"
            >
              Capture screen
            </button>
          </div>
        )}

        {/* Captured: preview + region select */}
        {stage === 'captured' && imageDataUrl && (
          <div className="animate-fade-in flex flex-1 flex-col gap-4">
            <div className="relative overflow-hidden rounded-xl border border-border bg-surface">
              <img
                ref={previewRef}
                src={imageDataUrl}
                alt="Captured screenshot"
                className={`block w-full ${selecting ? 'cursor-crosshair' : ''}`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              />
              {dragRect && dragRect.width > 0 && dragRect.height > 0 && (
                <RegionOverlay img={previewRef.current} rect={dragRect} />
              )}
            </div>

            {croppedDataUrl && (
              <p className="text-[11px] text-accent">Region cropped — OCR will use only the selected area.</p>
            )}

            <div className="mt-auto grid grid-cols-2 gap-2">
              <button
                onClick={() => setSelecting((s) => !s)}
                className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                  selecting
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-border bg-surface text-dim hover:border-border-strong hover:text-ink'
                }`}
              >
                {selecting ? 'Drag to select…' : 'Select region'}
              </button>
              {dragRect && dragRect.width > 4 && dragRect.height > 4 && (
                <button
                  onClick={applyRegion}
                  className="rounded-lg border border-border bg-surface px-3 py-2.5 text-xs font-semibold text-dim transition hover:border-border-strong hover:text-ink"
                >
                  Crop
                </button>
              )}
              <button
                onClick={handleOcr}
                className="col-span-2 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-[#04241f] transition hover:bg-accent-dim active:scale-[0.98]"
              >
                Extract text
              </button>
              <button
                onClick={reset}
                className="col-span-2 rounded-lg px-3 py-1.5 text-[11px] font-medium text-faint transition hover:text-dim"
              >
                Start over
              </button>
            </div>
          </div>
        )}

        {/* OCR in progress */}
        {stage === 'ocr' && (
          <div className="animate-fade-in flex flex-1 flex-col items-center justify-center gap-5">
            <div className="relative grid h-14 w-14 place-items-center">
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-border border-t-accent" />
              <span className="text-[11px] font-semibold text-accent">
                {Math.round((progress?.progress ?? 0) * 100)}%
              </span>
            </div>
            <div className="space-y-1 text-center">
              <p className="text-sm font-medium capitalize text-ink">{progress?.status ?? 'working'}</p>
              <p className="text-[11px] text-faint">Processing locally — no network access</p>
            </div>
            <div className="h-1 w-56 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent transition-all duration-200"
                style={{ width: `${Math.round((progress?.progress ?? 0) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Result */}
        {stage === 'done' && result && (
          <div className="animate-fade-in flex flex-1 flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-dim">Extracted text</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] text-faint">
                {Math.round(result.confidence)}% confidence
              </span>
            </div>
            <textarea
              readOnly
              value={result.text}
              placeholder="No text found in this region."
              className="min-h-[220px] flex-1 resize-none rounded-xl border border-border bg-surface p-3.5 font-mono text-xs leading-relaxed text-ink placeholder-faint focus:border-accent focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-faint">
              <span>{result.text.length} characters</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleCopy}
                className="rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-[#04241f] transition hover:bg-accent-dim active:scale-[0.98]"
              >
                {copied ? 'Copied' : 'Copy text'}
              </button>
              <button
                onClick={handleDownload}
                className="rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-dim transition hover:border-border-strong hover:text-ink"
              >
                Download .txt
              </button>
              <button
                onClick={reset}
                className="col-span-2 rounded-lg px-3 py-1.5 text-[11px] font-medium text-faint transition hover:text-dim"
              >
                New capture
              </button>
            </div>
          </div>
        )}

        {/* Error */}
        {stage === 'error' && (
          <div className="animate-fade-in flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-xl border border-danger/30 bg-danger/10 text-danger">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <p className="max-w-[280px] text-sm text-danger">{error}</p>
            <button
              onClick={reset}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-dim transition hover:border-border-strong hover:text-ink"
            >
              Try again
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

/** Overlay showing the drag-selected region on top of the preview image. */
function RegionOverlay({
  img,
  rect,
}: {
  img: HTMLImageElement | null;
  rect: Region;
}) {
  if (!img) return null;
  const rectDom = img.getBoundingClientRect();
  const scaleX = rectDom.width / img.naturalWidth;
  const scaleY = rectDom.height / img.naturalHeight;
  return (
    <div
      className="pointer-events-none absolute rounded-sm border-2 border-accent bg-accent/15"
      style={{
        left: rect.x * scaleX,
        top: rect.y * scaleY,
        width: rect.width * scaleX,
        height: rect.height * scaleY,
      }}
    />
  );
}