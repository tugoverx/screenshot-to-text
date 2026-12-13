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
    setTimeout(() => setCopied(false), 1500);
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
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-indigo-600 to-purple-700 text-white">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3">
        <h1 className="text-base font-semibold tracking-tight">
          📸 Screenshot to Text
        </h1>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium">
          100% offline
        </span>
      </header>

      <main className="flex flex-1 flex-col gap-3 px-4 pb-4">
        {/* Idle state */}
        {stage === 'idle' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-white/80">
              Capture your screen and extract text instantly.
              <br />
              Nothing leaves your device.
            </p>
            <button
              onClick={handleCapture}
              className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-lg transition hover:bg-indigo-50 active:scale-95"
            >
              Capture Screen
            </button>
          </div>
        )}

        {/* Captured: preview + region select */}
        {stage === 'captured' && imageDataUrl && (
          <>
            <div className="relative overflow-hidden rounded-xl border border-white/20 shadow-lg">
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

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelecting((s) => !s)}
                className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  selecting
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-white/15 hover:bg-white/25'
                }`}
              >
                {selecting ? 'Drag to select…' : '✂️ Select region'}
              </button>
              {dragRect && dragRect.width > 4 && dragRect.height > 4 && (
                <button
                  onClick={applyRegion}
                  className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400"
                >
                  Crop
                </button>
              )}
              <button
                onClick={handleOcr}
                className="flex-1 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                🔍 Extract text
              </button>
              <button
                onClick={reset}
                className="rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold transition hover:bg-white/25"
              >
                ↺
              </button>
            </div>
            {croppedDataUrl && (
              <p className="text-[11px] text-white/70">
                Region cropped — OCR will use only the selected area.
              </p>
            )}
          </>
        )}

        {/* OCR in progress */}
        {stage === 'ocr' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
            <p className="text-sm capitalize text-white/90">
              {progress?.status ?? 'working'}…{' '}
              {Math.round((progress?.progress ?? 0) * 100)}%
            </p>
            <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-white transition-all"
                style={{ width: `${Math.round((progress?.progress ?? 0) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Result */}
        {stage === 'done' && result && (
          <>
            <textarea
              readOnly
              value={result.text}
              placeholder="No text found."
              className="min-h-[220px] flex-1 resize-none rounded-xl border border-white/20 bg-white/10 p-3 font-mono text-xs leading-relaxed text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-white/40"
            />
            <div className="flex items-center justify-between text-[11px] text-white/70">
              <span>{result.text.length} characters</span>
              <span>confidence {Math.round(result.confidence)}%</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className="flex-1 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
              >
                {copied ? '✓ Copied!' : '📋 Copy text'}
              </button>
              <button
                onClick={handleDownload}
                className="flex-1 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold transition hover:bg-white/25"
              >
                ⬇ Download .txt
              </button>
              <button
                onClick={reset}
                className="rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold transition hover:bg-white/25"
              >
                ↺ New
              </button>
            </div>
          </>
        )}

        {/* Error */}
        {stage === 'error' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-red-200">⚠️ {error}</p>
            <button
              onClick={reset}
              className="rounded-lg bg-white/15 px-4 py-2 text-xs font-semibold transition hover:bg-white/25"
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
      className="pointer-events-none absolute border-2 border-amber-400 bg-amber-400/20"
      style={{
        left: rect.x * scaleX,
        top: rect.y * scaleY,
        width: rect.width * scaleX,
        height: rect.height * scaleY,
      }}
    />
  );
}