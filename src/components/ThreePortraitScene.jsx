import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { generateDepthMapCanvas } from '../utils/depthMap';

function createFlowerTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.translate(size / 2, size / 2);

  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / 5);
    const g = ctx.createRadialGradient(0, -18, 4, 0, -24, 38);
    g.addColorStop(0, 'rgba(255, 238, 255, 0.98)');
    g.addColorStop(0.6, 'rgba(216, 118, 255, 0.86)');
    g.addColorStop(1, 'rgba(147, 51, 234, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-20, -14, -18, -46, 0, -50);
    ctx.bezierCurveTo(18, -46, 20, -14, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 12);
  core.addColorStop(0, 'rgba(255,250,220,1)');
  core.addColorStop(1, 'rgba(244,114,182,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createStarTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(232,121,249,0.85)');
  g.addColorStop(0.65, 'rgba(129,140,248,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const PORTRAIT_VERT = `
  uniform sampler2D uDepthMap;
  uniform float uDepthStrength;
  uniform float uTime;
  uniform vec2 uParallax;

  varying vec2 vUv;
  varying float vDepth;

  void main() {
    vUv = uv;
    float d = texture2D(uDepthMap, uv).r;
    vDepth = d;

    vec3 pos = position;
    // Pin outer frame border smoothly so the portrait pops forward without boxy edge warp
    float borderPin = smoothstep(0.0, 0.14, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    pos.z += (d - 0.25) * uDepthStrength * 1.05 * borderPin;
    // Subtle breathing motion
    pos.y += sin(uTime * 1.15 + pos.x * 0.8) * 0.025;
    // Gentle perspective parallax shift
    pos.x += uParallax.x * (d - 0.35) * 0.18 * borderPin;
    pos.y += uParallax.y * (d - 0.35) * 0.14 * borderPin;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PORTRAIT_FRAG = `
  uniform sampler2D uMap;
  uniform float uGlow;
  uniform float uTime;
  uniform float uCutoutMode;
  uniform vec2 uParallax;

  varying vec2 vUv;
  varying float vDepth;

  void main() {
    // Subtle lens parallax chromatic dream shift toward edges
    vec2 shift = uParallax * (vDepth - 0.35) * 0.008;
    float r = texture2D(uMap, vUv + shift * 0.8).r;
    vec4 base = texture2D(uMap, vUv);
    float b = texture2D(uMap, vUv - shift * 0.8).b;

    vec3 col = vec3(r, base.g, b);

    // Dreamy purple/rose rim lighting based on UV edge distance & depth
    vec2 edge = abs(vUv - 0.5) * 2.0;
    float edgeFactor = smoothstep(0.58, 1.02, max(edge.x, edge.y));
    vec3 rimColor = mix(vec3(0.75, 0.35, 1.0), vec3(0.96, 0.45, 0.72), 0.5 + 0.5 * sin(uTime * 0.9));

    col += rimColor * vDepth * uGlow * 0.24;
    if (uCutoutMode < 0.5) {
      // Soft glowing rounded vignette border for full-frame portraits
      col = mix(col, rimColor, edgeFactor * uGlow * 0.35);
      float rx = smoothstep(0.99, 0.92, edge.x);
      float ry = smoothstep(0.99, 0.92, edge.y);
      float alpha = rx * ry * base.a;
      gl_FragColor = vec4(col, alpha);
    } else {
      // Transparent background cutout mode
      float alpha = base.a;
      if (alpha < 0.03) discard;
      gl_FragColor = vec4(col + rimColor * (1.0 - alpha) * uGlow * 0.8, alpha);
    }
  }
`;

const BG_NEBULA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_NEBULA_FRAG = `
  uniform float uTime;
  uniform float uGlow;
  uniform vec2 uParallax;
  varying vec2 vUv;

  float wave(vec2 p) {
    return sin(p.x * 2.8 + uTime * 0.35) * cos(p.y * 2.4 - uTime * 0.28)
         + 0.5 * sin(p.x * 5.1 - p.y * 3.7 + uTime * 0.55);
  }

  void main() {
    vec2 uv = vUv + uParallax * 0.04;
    float n = wave(uv * 2.2) * 0.5 + 0.5;
    float n2 = wave(uv * 3.6 + vec2(1.7, 3.1)) * 0.5 + 0.5;

    vec3 deep = vec3(0.04, 0.01, 0.11);
    vec3 mid = vec3(0.24, 0.06, 0.44);
    vec3 neon = vec3(0.68, 0.22, 0.92);
    vec3 rose = vec3(0.92, 0.34, 0.68);

    vec3 col = mix(deep, mid, n);
    col = mix(col, neon, smoothstep(0.55, 1.0, n2) * (0.28 + uGlow * 0.26));

    float halo = 1.0 - smoothstep(0.08, 0.72, length(uv - vec2(0.5, 0.5)));
    col += mix(neon, rose, 0.55) * halo * (0.24 + uGlow * 0.34);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ThreePortraitScene = forwardRef(function ThreePortraitScene(
  {
    imageEl,
    cutoutCanvas,
    maskCanvas,
    useSegmentation,
    glowIntensity,
    animationSpeed,
    depthStrength,
  },
  ref
) {
  const containerRef = useRef(null);
  const rendererRef = useRef(null);
  const stateRef = useRef({
    glowIntensity,
    animationSpeed,
    depthStrength,
    useSegmentation,
  });

  useEffect(() => {
    stateRef.current = { glowIntensity, animationSpeed, depthStrength, useSegmentation };
  }, [glowIntensity, animationSpeed, depthStrength, useSegmentation]);

  useImperativeHandle(ref, () => ({
    getCanvas: () => rendererRef.current?.domElement || null,
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
    camera.position.set(0, 0, 5.2);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // Required for clean PNG download
        powerPreference: 'high-performance',
      });
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.className = 'stage-canvas';
    rendererRef.current = renderer;

    // 1. Dynamic nebula backdrop shader plane
    const bgGeo = new THREE.PlaneGeometry(18, 12);
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: BG_NEBULA_VERT,
      fragmentShader: BG_NEBULA_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: glowIntensity },
        uParallax: { value: new THREE.Vector2(0, 0) },
      },
      depthWrite: false,
    });
    const bgMesh = new THREE.Mesh(bgGeo, bgMat);
    bgMesh.position.z = -5.5;
    scene.add(bgMesh);

    // 2. Portrait texture & local depth approximation map
    const activeSource = useSegmentation && cutoutCanvas ? cutoutCanvas : imageEl;
    const srcW = activeSource?.naturalWidth || activeSource?.width || 600;
    const srcH = activeSource?.naturalHeight || activeSource?.height || 800;
    const aspect = srcW / srcH;
    const planeH = 3.15;
    const planeW = Math.min(4.4, planeH * aspect);

    const colorTex = activeSource
      ? new THREE.Texture(activeSource)
      : new THREE.DataTexture(new Uint8Array([80, 20, 120, 255]), 1, 1);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.needsUpdate = true;

    const depthCanvas = imageEl
      ? generateDepthMapCanvas(imageEl, useSegmentation ? maskCanvas : null, 256)
      : null;
    const depthTex = depthCanvas
      ? new THREE.CanvasTexture(depthCanvas)
      : new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    depthTex.needsUpdate = true;

    // 128x128 mesh for smooth organic depth displacement
    const portraitGeo = new THREE.PlaneGeometry(planeW, planeH, 128, 128);
    const portraitMat = new THREE.ShaderMaterial({
      vertexShader: PORTRAIT_VERT,
      fragmentShader: PORTRAIT_FRAG,
      uniforms: {
        uMap: { value: colorTex },
        uDepthMap: { value: depthTex },
        uDepthStrength: { value: depthStrength },
        uGlow: { value: glowIntensity },
        uTime: { value: 0 },
        uCutoutMode: { value: useSegmentation && cutoutCanvas ? 1.0 : 0.0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
      },
      transparent: true,
      side: THREE.FrontSide,
    });
    const portraitMesh = new THREE.Mesh(portraitGeo, portraitMat);
    scene.add(portraitMesh);

    // 3. Soft glowing aura disc directly behind the portrait
    const auraTex = createStarTexture();
    const auraMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.48 + glowIntensity * 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: new THREE.Color('#d946ef'),
    });
    const auraGeo = new THREE.PlaneGeometry(planeW * 1.9, planeH * 1.75);
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.position.z = -0.8;
    scene.add(auraMesh);

    // 4. True 3D orbiting starfield
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 14;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 7 - 0.6;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.14,
      map: auraTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: new THREE.Color('#f5d0fe'),
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // 5. Floating 3D flower sprites orbiting in front & behind portrait
    const flowerTex = createFlowerTexture();
    const flowerGroup = new THREE.Group();
    const flowerData = [];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({
        map: flowerTex,
        transparent: true,
        opacity: 0.6 + Math.random() * 0.35,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const radius = 2.0 + Math.random() * 2.1;
      const angle = (i / 24) * Math.PI * 2;
      const y = (Math.random() - 0.5) * 4.4;
      const scale = 0.22 + Math.random() * 0.32;
      sprite.scale.set(scale, scale, 1);
      flowerGroup.add(sprite);
      flowerData.push({
        sprite,
        radius,
        angle,
        baseY: y,
        orbitSpeed: 0.14 + Math.random() * 0.2,
        bobSpeed: 0.7 + Math.random() * 0.9,
        spin: (Math.random() - 0.5) * 1.4,
      });
    }
    scene.add(flowerGroup);

    // Pointer parallax tracking
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.ty = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onPointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();

    const animate = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;
      time += dt * st.animationSpeed;

      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      // Smooth perspective camera drift
      camera.position.x = pointer.x * 0.85 + Math.sin(time * 0.45) * 0.14;
      camera.position.y = pointer.y * 0.52 + Math.cos(time * 0.38) * 0.1;
      camera.lookAt(0, 0, 0);

      // Gentle 3D tilt on portrait plane
      portraitMesh.rotation.y = pointer.x * 0.18 + Math.sin(time * 0.5) * 0.03;
      portraitMesh.rotation.x = -pointer.y * 0.12 + Math.cos(time * 0.42) * 0.02;

      portraitMat.uniforms.uTime.value = time;
      portraitMat.uniforms.uGlow.value = st.glowIntensity;
      portraitMat.uniforms.uDepthStrength.value = st.depthStrength;
      portraitMat.uniforms.uParallax.value.set(pointer.x, pointer.y);

      bgMat.uniforms.uTime.value = time;
      bgMat.uniforms.uGlow.value = st.glowIntensity;
      bgMat.uniforms.uParallax.value.set(pointer.x, pointer.y);

      auraMat.opacity = Math.min(0.95, 0.25 + st.glowIntensity * 0.45 + Math.sin(time * 1.4) * 0.05);

      stars.rotation.y = time * 0.03;
      stars.rotation.x = pointer.y * 0.05;

      for (const f of flowerData) {
        const a = f.angle + time * f.orbitSpeed;
        f.sprite.position.set(
          Math.cos(a) * f.radius,
          f.baseY + Math.sin(time * f.bobSpeed + f.angle) * 0.36,
          Math.sin(a) * (f.radius * 0.65)
        );
        f.sprite.material.rotation = time * f.spin;
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      bgGeo.dispose();
      bgMat.dispose();
      portraitGeo.dispose();
      portraitMat.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      colorTex.dispose();
      depthTex.dispose();
      auraTex.dispose();
      flowerTex.dispose();
      flowerData.forEach((f) => f.sprite.material.dispose());
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [imageEl, cutoutCanvas, maskCanvas, useSegmentation]);

  return <div ref={containerRef} className="stage-canvas-wrap" />;
});

export default ThreePortraitScene;
