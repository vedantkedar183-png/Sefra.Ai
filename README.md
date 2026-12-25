# DREAMSCAPE AI — Interactive 3D Portrait Studio

A React + Vite + Three.js + MediaPipe web studio that transforms any JPG, PNG, or WEBP portrait into a dreamy animated Instagram-reel-style scene or an interactive 3D WebGL parallax experience — running locally in your browser.

## Features

- **Local Photo Upload**: Upload, drag-and-drop, replace, or reset JPG, PNG, and WEBP photos (never uploaded to any server).
- **Dreamy Mode**: Purple fantasy nebula sky, moving volumetric clouds, twinkling stars & shooting stars, multi-layer floating flowers, glowing portrait aura, and mouse parallax.
- **Advanced 3D WebGL Mode (Three.js)**: Custom GLSL vertex/fragment shaders displacing a `128×128` portrait mesh with a local depth approximation map, smooth mouse-controlled perspective parallax, glowing rim light, 3D starfield, and orbiting 3D flower petals.
- **Real Local AI Background Removal**: Optional client-side **MediaPipe Selfie Segmenter** (`@mediapipe/tasks-vision`) isolates the subject so your portrait floats cleanly inside the dreamscape and 3D scene.
- **High-Res Export**: One-click PNG download of the rendered Dreamy or WebGL 3D frame.

## Transparency: Local Processing vs. External Models/APIs

- **MediaPipe Background Removal**: Runs locally inside your browser (WASM). Requires internet **only once** on first click to fetch the official MediaPipe WASM runtime and `selfie_segmenter.tflite` (~250 KB) from Google/jsDelivr CDNs. Your photo never leaves your PC.
- **3D Depth Effect**: Uses a **fast local heuristic depth approximation** (center portrait prior + luminance + optional MediaPipe foreground mask), **not** a neural 3D mesh reconstruction. True AI monocular depth estimation (e.g., *Depth Anything V2* / *MiDaS*) or full generative 3D requires an external GPU API or heavy WebGPU/ONNX backend.

## Run Locally (Windows PowerShell)

```powershell
cd C:\DREAMSCAPE-AI
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

## Build for Production

```powershell
cd C:\DREAMSCAPE-AI
npm run build
npm run preview
```
