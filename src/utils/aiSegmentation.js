/**
 * Real client-side person/background segmentation using MediaPipe Tasks Vision.
 *
 * Important honesty note:
 * - Runs 100% locally in the browser once the WASM runtime & model weights are fetched.
 * - Requires internet access the FIRST time the user enables AI Segmentation to download
 *   the MediaPipe Selfie Segmenter model (~250 KB) from Google's CDN.
 * - Photos are NEVER uploaded to any server.
 */

let segmenterPromise = null;

async function loadSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const { FilesetResolver, ImageSegmenter } = vision;
      const wasmFileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
      );
      return await ImageSegmenter.createFromOptions(wasmFileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    })().catch((err) => {
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

/**
 * Segment an HTMLImageElement into:
 * - `cutoutCanvas`: RGBA canvas with soft-feathered transparent background
 * - `maskCanvas`: grayscale confidence mask (white = subject, black = background)
 * - `cutoutDataUrl`: data URL for easy reuse in both Dreamy and Three.js modes
 */
export async function segmentPortrait(imageEl, onStatus = () => {}) {
  onStatus('Loading MediaPipe Selfie Segmenter (local WASM)...');
  const segmenter = await loadSegmenter();

  onStatus('Running local subject segmentation...');
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(imageEl.naturalWidth || imageEl.width, imageEl.naturalHeight || imageEl.height));
  const w = Math.max(64, Math.round((imageEl.naturalWidth || imageEl.width) * scale));
  const h = Math.max(64, Math.round((imageEl.naturalHeight || imageEl.height) * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(imageEl, 0, 0, w, h);

  const result = segmenter.segment(srcCanvas);
  const masks = result?.confidenceMasks;
  if (!masks || masks.length === 0) {
    throw new Error('MediaPipe returned no confidence mask for this image.');
  }

  // Selfie segmenter outputs single foreground confidence mask [0..1]
  const maskObj = masks.length === 2 ? masks[1] : masks[0];
  const maskData = maskObj.getAsFloat32Array();
  const mw = maskObj.width;
  const mh = maskObj.height;

  // Build soft feathered mask canvas
  const rawMaskCanvas = document.createElement('canvas');
  rawMaskCanvas.width = mw;
  rawMaskCanvas.height = mh;
  const rawMaskCtx = rawMaskCanvas.getContext('2d');
  const maskImg = rawMaskCtx.createImageData(mw, mh);

  for (let i = 0; i < maskData.length; i++) {
    // Smoothstep sharpening for clean hair/edge alpha
    const v = Math.min(1, Math.max(0, (maskData[i] - 0.18) / 0.68));
    const smooth = v * v * (3 - 2 * v);
    const byte = Math.round(smooth * 255);
    const idx = i * 4;
    maskImg.data[idx] = byte;
    maskImg.data[idx + 1] = byte;
    maskImg.data[idx + 2] = byte;
    maskImg.data[idx + 3] = 255;
  }
  rawMaskCtx.putImageData(maskImg, 0, 0);

  // Scale mask up to working resolution with subtle feather blur
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  maskCtx.filter = 'blur(2.5px)';
  maskCtx.drawImage(rawMaskCanvas, 0, 0, w, h);
  maskCtx.filter = 'none';

  // Composite cutout RGBA canvas
  const cutoutCanvas = document.createElement('canvas');
  cutoutCanvas.width = w;
  cutoutCanvas.height = h;
  const cutCtx = cutoutCanvas.getContext('2d');
  const srcPixels = srcCtx.getImageData(0, 0, w, h);
  const mPixels = maskCtx.getImageData(0, 0, w, h);

  for (let i = 0; i < srcPixels.data.length; i += 4) {
    srcPixels.data[i + 3] = mPixels.data[i];
  }
  cutCtx.putImageData(srcPixels, 0, 0);

  // Release MediaPipe mask memory
  masks.forEach((m) => {
    try {
      m.close?.();
    } catch {
      // ignore
    }
  });

  onStatus('Background removed locally.');
  return {
    cutoutCanvas,
    maskCanvas,
    cutoutDataUrl: cutoutCanvas.toDataURL('image/png'),
  };
}
