/**
 * Local heuristic depth approximation generator for Three.js parallax displacement.
 *
 * NOTE: This is a fast local heuristic (center portrait prior + luminance weighting
 * + optional MediaPipe subject segmentation mask), NOT a neural monocular 3D depth
 * model (such as Depth Anything / MiDaS). True neural 3D reconstruction requires
 * a dedicated depth-estimation model or external API.
 */

export function generateDepthMapCanvas(imageEl, maskCanvas = null, size = 256) {
  const aspect =
    (imageEl.naturalWidth || imageEl.width || 1) /
    (imageEl.naturalHeight || imageEl.height || 1);
  const w = aspect >= 1 ? size : Math.max(96, Math.round(size * aspect));
  const h = aspect >= 1 ? Math.max(96, Math.round(size / aspect)) : size;

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imageEl, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);

  let maskData = null;
  if (maskCanvas) {
    const mWork = document.createElement('canvas');
    mWork.width = w;
    mWork.height = h;
    const mCtx = mWork.getContext('2d', { willReadFrequently: true });
    mCtx.drawImage(maskCanvas, 0, 0, w, h);
    maskData = mCtx.getImageData(0, 0, w, h).data;
  }

  const out = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const ny = (y / (h - 1)) * 2 - 1;
    for (let x = 0; x < w; x++) {
      const nx = (x / (w - 1)) * 2 - 1;
      const idx = (y * w + x) * 4;

      const r = imgData.data[idx] / 255;
      const g = imgData.data[idx + 1] / 255;
      const b = imgData.data[idx + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Soft portrait elliptical prior (slightly higher near upper center for head/face)
      const dy = (ny + 0.1) / 1.05;
      const dx = nx / 0.85;
      const radial = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 0.78);

      let depth;
      if (maskData) {
        const seg = maskData[idx] / 255;
        // Foreground strongly popped forward with gentle luminance sculpting
        depth = seg * (0.58 + 0.24 * radial + 0.18 * lum);
      } else {
        depth = 0.58 * radial + 0.42 * lum;
      }

      const byte = Math.round(Math.min(1, Math.max(0, depth)) * 255);
      out.data[idx] = byte;
      out.data[idx + 1] = byte;
      out.data[idx + 2] = byte;
      out.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);

  // Smooth the depth field so 3D vertex displacement stays velvety with no spikes
  const smooth = document.createElement('canvas');
  smooth.width = w;
  smooth.height = h;
  const sCtx = smooth.getContext('2d');
  sCtx.filter = 'blur(6px)';
  sCtx.drawImage(work, 0, 0, w, h);
  sCtx.filter = 'none';
  return smooth;
}

/**
 * Trigger a clean PNG download from any HTMLCanvasElement.
 */
export function downloadCanvasAsPng(canvas, filename = 'dreamscape-ai-portrait.png') {
  if (!canvas) return false;
  const url = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
