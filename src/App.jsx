import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Download,
  Image as ImageIcon,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import DreamyCanvas from './components/DreamyCanvas.jsx';
import ThreePortraitScene from './components/ThreePortraitScene.jsx';
import { segmentPortrait } from './utils/aiSegmentation.js';
import { downloadCanvasAsPng } from './utils/depthMap.js';
import { createSamplePortraitDataUrl } from './utils/samplePortrait.js';
import {
  clearPersistedPortrait,
  loadPersistedPortrait,
  loadStudioSettings,
  persistPortrait,
  saveStudioSettings,
} from './utils/storage.js';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const DEFAULT_SETTINGS = {
  mode: 'dreamy',
  glowIntensity: 0.72,
  animationSpeed: 1.0,
  depthStrength: 0.48,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

export default function App() {
  const fileInputRef = useRef(null);
  const dreamyRef = useRef(null);
  const threeRef = useRef(null);

  const initialSettings = useRef(loadStudioSettings(DEFAULT_SETTINGS)).current;

  const [mode, setMode] = useState(initialSettings.mode);
  const [glowIntensity, setGlowIntensity] = useState(initialSettings.glowIntensity);
  const [animationSpeed, setAnimationSpeed] = useState(initialSettings.animationSpeed);
  const [depthStrength, setDepthStrength] = useState(initialSettings.depthStrength);

  const [photoSrc, setPhotoSrc] = useState(null);
  const [photoName, setPhotoName] = useState('Sample Celestial Portrait');
  const [isSample, setIsSample] = useState(true);
  const [savedNotice, setSavedNotice] = useState('');
  const [imageEl, setImageEl] = useState(null);

  const [cutoutCanvas, setCutoutCanvas] = useState(null);
  const [maskCanvas, setMaskCanvas] = useState(null);
  const [useSegmentation, setUseSegmentation] = useState(false);
  const [segLoading, setSegLoading] = useState(false);
  const [segStatus, setSegStatus] = useState('');
  const [segError, setSegError] = useState('');

  const [dragActive, setDragActive] = useState(false);
  const [downloadToast, setDownloadToast] = useState('');
  const [uploadError, setUploadError] = useState('');

  const loadSample = useCallback(async (clearSaved = false) => {
    if (clearSaved) {
      await clearPersistedPortrait();
    }
    const sampleUrl = createSamplePortraitDataUrl();
    const img = await loadImage(sampleUrl);
    setPhotoSrc(sampleUrl);
    setPhotoName('Sample Celestial Portrait');
    setIsSample(true);
    setSavedNotice('');
    setImageEl(img);
    setCutoutCanvas(null);
    setMaskCanvas(null);
    setUseSegmentation(false);
    setSegStatus('');
    setSegError('');
    setUploadError('');
  }, []);

  // Auto-load saved photo on every run/refresh (persists across VS Code restarts!)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadPersistedPortrait();
      if (cancelled) return;
      if (saved?.src) {
        try {
          const img = await loadImage(saved.src);
          if (cancelled) return;
          setPhotoSrc(saved.src);
          setPhotoName(saved.fileName || 'Saved Portrait');
          setIsSample(false);
          setSavedNotice(
            saved.source === 'disk'
              ? 'Saved in project — loads every time you run'
              : 'Saved in browser — loads on refresh'
          );
          setImageEl(img);
          return;
        } catch {
          // If saved file was corrupted/removed externally, fall back cleanly
        }
      }
      await loadSample(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSample]);

  // Persist studio sliders & mode automatically
  useEffect(() => {
    saveStudioSettings({ mode, glowIntensity, animationSpeed, depthStrength });
  }, [mode, glowIntensity, animationSpeed, depthStrength]);

  const handleFile = useCallback(async (file) => {
    if (!file) return;
    setUploadError('');
    const extOk = /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!ACCEPTED_TYPES.includes(file.type) && !extOk) {
      setUploadError('Please upload a JPG, PNG, or WEBP portrait image.');
      return;
    }
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const dataUrl = ev.target?.result;
          const img = await loadImage(dataUrl);
          setPhotoSrc(dataUrl);
          setPhotoName(file.name);
          setIsSample(false);
          setImageEl(img);
          // Clear previous photo's segmentation mask
          setCutoutCanvas(null);
          setMaskCanvas(null);
          setUseSegmentation(false);
          setSegStatus('');
          setSegError('');
          // Save permanently so it loads every time the user runs the project
          const savedRes = await persistPortrait(dataUrl, file.name);
          setSavedNotice(
            savedRes.savedToDisk
              ? 'Saved in project — stays every time you run'
              : 'Saved in browser — stays on reload'
          );
        } catch (err) {
          setUploadError(err.message);
        }
      };
      reader.onerror = () => setUploadError('Failed to read the selected file.');
      reader.readAsDataURL(file);
    } catch (err) {
      setUploadError(err.message || 'Upload failed.');
    }
  }, []);

  const handleFileInput = (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleToggleSegmentation = async () => {
    if (!imageEl || segLoading) return;
    if (useSegmentation) {
      setUseSegmentation(false);
      setSegStatus('Showing full original portrait.');
      setSegError('');
      return;
    }
    if (cutoutCanvas) {
      setUseSegmentation(true);
      setSegStatus('MediaPipe cutout enabled (local).');
      return;
    }
    setSegLoading(true);
    setSegError('');
    try {
      const res = await segmentPortrait(imageEl, (msg) => setSegStatus(msg));
      setCutoutCanvas(res.cutoutCanvas);
      setMaskCanvas(res.maskCanvas);
      setUseSegmentation(true);
      setSegStatus('Background removed locally with MediaPipe Selfie Segmenter.');
    } catch (err) {
      setSegError(
        `AI segmentation could not load (${err.message || 'check internet for first-time model download'}). Your original portrait still works locally.`
      );
      setUseSegmentation(false);
    } finally {
      setSegLoading(false);
    }
  };

  const handleResetControls = () => {
    setGlowIntensity(DEFAULT_SETTINGS.glowIntensity);
    setAnimationSpeed(DEFAULT_SETTINGS.animationSpeed);
    setDepthStrength(DEFAULT_SETTINGS.depthStrength);
    setDownloadToast('Controls reset to studio defaults.');
    setTimeout(() => setDownloadToast(''), 2200);
  };

  const handleDownload = () => {
    const activeCanvas =
      mode === '3d' ? threeRef.current?.getCanvas() : dreamyRef.current?.getCanvas();
    if (!activeCanvas) {
      setDownloadToast('Canvas not ready yet.');
      return;
    }
    const base = isSample ? 'dreamscape-sample' : photoName.replace(/\.[^.]+$/, '');
    const ok = downloadCanvasAsPng(activeCanvas, `${base}-${mode}.png`);
    if (ok) {
      setDownloadToast(`Downloaded ${base}-${mode}.png`);
      setTimeout(() => setDownloadToast(''), 2600);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">
            <Sparkles size={19} />
          </div>
          <div>
            <div className="brand-title">DREAMSCAPE AI</div>
            <div className="brand-sub">Interactive 3D Portrait Studio</div>
          </div>
        </div>

        <div className="top-badges">
          <span className="pill">
            <ImageIcon size={13} /> Local Browser Processing
          </span>
          <span className="pill pill-live">
            <span className="dot" />
            {mode === '3d' ? 'Three.js WebGL 3D' : 'Dreamy Reel Engine'}
          </span>
        </div>
      </header>

      <main className="studio-grid">
        {/* Interactive Canvas / WebGL Stage */}
        <section
          className={`stage-panel ${dragActive ? 'drag-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <div className="stage-overlay-top">
            <div className="stage-chip">
              {mode === '3d' ? <Box size={14} /> : <Wand2 size={14} />}
              {mode === '3d' ? 'Advanced 3D Parallax Mode' : 'Dreamy Fantasy Mode'}
              {useSegmentation && cutoutCanvas ? ' • AI Cutout Active' : ''}
            </div>
            {isSample && (
              <div className="stage-chip">Sample preview — upload your portrait</div>
            )}
          </div>

          {mode === 'dreamy' ? (
            <DreamyCanvas
              ref={dreamyRef}
              imageEl={imageEl}
              cutoutCanvas={cutoutCanvas}
              useSegmentation={useSegmentation}
              glowIntensity={glowIntensity}
              animationSpeed={animationSpeed}
            />
          ) : (
            <ThreePortraitScene
              ref={threeRef}
              imageEl={imageEl}
              cutoutCanvas={cutoutCanvas}
              maskCanvas={maskCanvas}
              useSegmentation={useSegmentation}
              glowIntensity={glowIntensity}
              animationSpeed={animationSpeed}
              depthStrength={depthStrength}
            />
          )}

          <div className="stage-hint">
            Move your mouse for parallax • Drag &amp; drop JPG, PNG, or WEBP anytime
          </div>

          {dragActive && (
            <div className="drag-overlay">Drop your portrait photo to transform it</div>
          )}
        </section>

        {/* Glassmorphic Studio Controls */}
        <aside className="control-panel">
          {/* Portrait Upload */}
          <div className="section-card">
            <div className="section-label">
              <span>Portrait Photo</span>
              <span>JPG / PNG / WEBP</span>
            </div>

            {photoSrc && (
              <div className="photo-meta">
                <img src={photoSrc} alt="Uploaded portrait preview" className="photo-thumb" />
                <div className="photo-info">
                  <div className="photo-name" title={photoName}>
                    {photoName}
                  </div>
                  <div className="photo-tag">
                    {isSample
                      ? 'Built-in sample preview'
                      : savedNotice || 'Saved locally on your PC'}
                  </div>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleFileInput}
              hidden
            />

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} />
              {isSample ? 'Upload Portrait Photo' : 'Replace Photo'}
            </button>

            <div className="btn-secondary-row">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => loadSample(true)}
                title="Remove saved photo and reset to sample preview"
              >
                <RefreshCw size={14} /> Reset Photo
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleResetControls}
                title="Reset sliders to defaults"
              >
                <RotateCcw size={14} /> Reset FX
              </button>
            </div>

            {uploadError && <div className="status-note status-error">{uploadError}</div>}
          </div>

          {/* Mode Selector */}
          <div className="section-card">
            <div className="section-label">
              <span>Visual Mode</span>
            </div>
            <div className="mode-toggle" role="tablist" aria-label="Visual mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'dreamy'}
                className={`mode-btn ${mode === 'dreamy' ? 'active' : ''}`}
                onClick={() => setMode('dreamy')}
              >
                <Sparkles size={15} /> Dreamy
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === '3d'}
                className={`mode-btn ${mode === '3d' ? 'active' : ''}`}
                onClick={() => setMode('3d')}
              >
                <Box size={15} /> 3D WebGL
              </button>
            </div>
          </div>

          {/* Visual Controls */}
          <div className="section-card">
            <div className="section-label">
              <span>Studio Controls</span>
            </div>

            <div className="slider-group">
              <div className="slider-header">
                <label htmlFor="glow-slider">Glow Intensity</label>
                <span className="slider-value">{Math.round(glowIntensity * 100)}%</span>
              </div>
              <input
                id="glow-slider"
                type="range"
                min="0"
                max="1.4"
                step="0.02"
                value={glowIntensity}
                onChange={(e) => setGlowIntensity(parseFloat(e.target.value))}
              />
            </div>

            <div className="slider-group">
              <div className="slider-header">
                <label htmlFor="speed-slider">Animation Speed</label>
                <span className="slider-value">{animationSpeed.toFixed(1)}×</span>
              </div>
              <input
                id="speed-slider"
                type="range"
                min="0"
                max="2.5"
                step="0.1"
                value={animationSpeed}
                onChange={(e) => setAnimationSpeed(parseFloat(e.target.value))}
              />
            </div>

            {mode === '3d' && (
              <div className="slider-group">
                <div className="slider-header">
                  <label htmlFor="depth-slider">3D Depth Relief</label>
                  <span className="slider-value">{Math.round(depthStrength * 100)}%</span>
                </div>
                <input
                  id="depth-slider"
                  type="range"
                  min="0"
                  max="1.2"
                  step="0.02"
                  value={depthStrength}
                  onChange={(e) => setDepthStrength(parseFloat(e.target.value))}
                />
              </div>
            )}
          </div>

          {/* Real AI Segmentation & Honesty Disclosure */}
          <div className="section-card">
            <div className="section-label">
              <span>AI Segmentation</span>
              <span>MediaPipe</span>
            </div>

            <button
              type="button"
              className={`btn ${useSegmentation ? 'btn-active' : ''}`}
              disabled={!imageEl || segLoading}
              onClick={handleToggleSegmentation}
            >
              {segLoading ? (
                <>
                  <Loader2 size={16} className="spin" /> Running AI Model...
                </>
              ) : (
                <>
                  <Scissors size={16} />
                  {useSegmentation ? 'Restore Original Background' : 'Remove Background (AI)'}
                </>
              )}
            </button>

            {segStatus && (
              <div className={`status-note ${useSegmentation ? 'status-success' : ''}`}>
                {segStatus}
              </div>
            )}
            {segError && <div className="status-note status-error">{segError}</div>}

            <div className="status-note">
              <Info size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              <strong>Transparency:</strong> Background removal uses the real{' '}
              <strong>MediaPipe Selfie Segmenter</strong> locally in your browser (first run downloads
              ~250 KB WASM model weights). The 3D parallax mode uses a{' '}
              <strong>local heuristic depth map</strong> (center + luminance + optional mask), not an
              AI-generated 3D mesh. True neural monocular depth (e.g., Depth Anything) or generative
              3D requires a separate model API or GPU backend.
            </div>
          </div>

          {/* Export */}
          <div className="section-card">
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              <Download size={16} />
              Download Creation (PNG)
            </button>
            {downloadToast && (
              <div className="status-note status-success">{downloadToast}</div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
