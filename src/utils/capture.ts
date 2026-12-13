/**
 * Capture utilities for taking screenshots and cropping regions.
 */

/**
 * Capture the currently visible tab as a data URL.
 * Requires the "activeTab" permission and an active user gesture.
 */
export async function captureVisibleTab(): Promise<string> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('No active tab found.');
  }

  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: 'png',
  });
  return dataUrl;
}

/**
 * Load an image from a data URL.
 */
export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = dataUrl;
  });
}

/**
 * Crop a region of an image and return it as a data URL.
 * Coordinates are in the original image's pixel space.
 */
export function cropImage(
  img: HTMLImageElement,
  region: { x: number; y: number; width: number; height: number }
): string {
  const canvas = document.createElement('canvas');
  canvas.width = region.width;
  canvas.height = region.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create canvas context.');
  }
  ctx.drawImage(
    img,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    region.width,
    region.height
  );
  return canvas.toDataURL('image/png');
}