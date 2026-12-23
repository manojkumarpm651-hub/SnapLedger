import jsQR from 'jsqr';
import { parseGstQrPayload } from './guardrails';
import type { GstQrParsedData } from './types';

/**
 * Attempts to decode an Indian GST e-Invoice QR code directly from a bill image DataURL in-browser.
 */
export async function detectGstQrFromImage(imageDataUrl: string): Promise<GstQrParsedData | null> {
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, width, height, { inversionAttempts: 'dontInvert' });
        if (!code?.data) {
          resolve(null);
          return;
        }
        resolve(parseGstQrPayload(code.data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageDataUrl;
  });
}
