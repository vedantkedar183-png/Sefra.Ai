import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

function drawFlower(ctx, x, y, radius, petals, angle, hue, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  const petalGrad = ctx.createRadialGradient(0, -radius * 0.35, radius * 0.08, 0, -radius * 0.45, radius * 0.9);
  petalGrad.addColorStop(0, `hsla(${hue}, 95%, 92%, 0.95)`);
  petalGrad.addColorStop(0.55, `hsla(${hue + 14}, 88%, 74%, 0.85)`);
  petalGrad.addColorStop(1, `hsla(${hue + 28}, 75%, 52%, 0.25)`);

  ctx.fillStyle = petalGrad;
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((Math.PI * 2 * i) / petals);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-radius * 0.42, -radius * 0.28, -radius * 0.36, -radius * 0.95, 0, -radius);
    ctx.bezierCurveTo(radius * 0.36, -radius * 0.95, radius * 0.42, -radius * 0.28, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  // Glowing golden-rose stamen center
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.26);
  core.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
  core.addColorStop(0.6, 'rgba(244, 114, 182, 0.65)');
  core.addColorStop(1, 'rgba(192, 132, 252, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoundedPortraitClip(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const DreamyCanvas = forwardRef(function DreamyCanvas(
  {
    imageEl,
    cutoutCanvas,
    useSegmentation,
    glowIntensity,
    animationSpeed,
  },
  ref
) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const propsRef = useRef({ imageEl, cutoutCanvas, useSegmentation, glowIntensity, animationSpeed });

  useEffect(() => {
    propsRef.current = { imageEl, cutoutCanvas, useSegmentation, glowIntensity, animationSpeed };
  }, [imageEl, cutoutCanvas, useSegmentation, glowIntensity, animationSpeed]);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let time = 0;
    let lastTs = performance.now();

    // Seed procedural stars, clouds, flowers & shooting star state
    const stars = Array.from({ length: 130 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      size: 0.6 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
      twinkle: 1.2 + Math.random() * 2.8,
      hue: i % 5 === 0 ? 295 : i % 3 === 0 ? 255 : 215,
    }));

    const clouds = Array.from({ length: 9 }, (_, i) => ({
      x: Math.random(),
      y: 0.08 + (i / 9) * 0.85,
      rx: 0.22 + Math.random() * 0.24,
      ry: 0.09 + Math.random() * 0.09,
      speed: (0.008 + Math.random() * 0.015) * (i % 2 === 0 ? 1 : -1),
      hue: 262 + Math.random() * 44,
      alpha: 0.14 + Math.random() * 0.16,
    }));

    const flowers = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      radius: 10 + Math.random() * 19,
      petals: i % 3 === 0 ? 6 : 5,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.8,
      speedY: 0.02 + Math.random() * 0.038,
      swayAmp: 0.018 + Math.random() * 0.026,
      swayFreq: 0.6 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      hue: 282 + Math.random() * 56,
      layer: i % 3 === 0 ? 'front' : 'back',
      alpha: 0.45 + Math.random() * 0.42,
    }));

    const shootingStars = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth || 800;
      const h = parent.clientHeight || 600;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointerRef.current.tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.ty = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };
    const onPointerLeave = () => {
      pointerRef.current.tx = 0;
      pointerRef.current.ty = 0;
    };
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const render = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const {
        imageEl: img,
        cutoutCanvas: cutout,
        useSegmentation: useSeg,
        glowIntensity: glow,
        animationSpeed: speed,
      } = propsRef.current;

      time += dt * speed;
      const p = pointerRef.current;
      p.x += (p.tx - p.x) * 0.06;
      p.y += (p.ty - p.y) * 0.06;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      // 1. Deep purple fantasy sky gradient
      const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
      bg.addColorStop(0, '#0a031b');
      bg.addColorStop(0.35, '#1e0844');
      bg.addColorStop(0.68, '#361169');
      bg.addColorStop(1, '#120426');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. Ambient pulsing aura behind portrait
      const auraPulse = 1 + Math.sin(time * 1.4) * 0.05;
      const auraR = Math.min(w, h) * (0.44 + glow * 0.16) * auraPulse;
      const aura = ctx.createRadialGradient(
        w * 0.5 - p.x * 16,
        h * 0.46 - p.y * 12,
        auraR * 0.08,
        w * 0.5 - p.x * 16,
        h * 0.46 - p.y * 12,
        auraR
      );
      aura.addColorStop(0, `rgba(244, 114, 182, ${0.18 + glow * 0.34})`);
      aura.addColorStop(0.45, `rgba(168, 85, 247, ${0.14 + glow * 0.25})`);
      aura.addColorStop(1, 'rgba(30, 8, 68, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // 3. Animated twinkling starfield
      for (const s of stars) {
        const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * s.twinkle + s.phase));
        const sx = (s.x * w - p.x * 12 * (s.size / 2.5) + w) % w;
        const sy = (s.y * h - p.y * 10 * (s.size / 2.5) + h) % h;
        ctx.fillStyle = `hsla(${s.hue}, 95%, 90%, ${twinkle * 0.88})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
        ctx.fill();

        if (s.size > 2.0 && twinkle > 0.8) {
          ctx.strokeStyle = `hsla(${s.hue}, 100%, 94%, ${(twinkle - 0.8) * 2.2})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx - 6, sy);
          ctx.lineTo(sx + 6, sy);
          ctx.moveTo(sx, sy - 6);
          ctx.lineTo(sx, sy + 6);
          ctx.stroke();
        }
      }

      // 4. Occasional dreamy shooting stars
      if (Math.random() < 0.012 * Math.max(0.2, speed) && shootingStars.length < 3) {
        shootingStars.push({
          x: Math.random() * w * 0.8,
          y: Math.random() * h * 0.35,
          vx: 260 + Math.random() * 200,
          vy: 110 + Math.random() * 90,
          life: 1,
        });
      }
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const st = shootingStars[i];
        st.x += st.vx * dt * speed;
        st.y += st.vy * dt * speed;
        st.life -= dt * 1.15 * Math.max(0.4, speed);
        if (st.life <= 0) {
          shootingStars.splice(i, 1);
          continue;
        }
        const grad = ctx.createLinearGradient(st.x, st.y, st.x - st.vx * 0.24, st.y - st.vy * 0.24);
        grad.addColorStop(0, `rgba(255, 240, 255, ${st.life})`);
        grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * 0.24, st.y - st.vy * 0.24);
        ctx.stroke();
      }

      // 5. Moving translucent purple nebula clouds (back)
      for (const c of clouds) {
        const cx = ((c.x + time * c.speed) % 1.4 + 1.4) % 1.4 - 0.2;
        const gx = cx * w - p.x * 20;
        const gy = c.y * h - p.y * 10;
        const rx = c.rx * w;
        const ry = c.ry * h;

        ctx.save();
        ctx.translate(gx, gy);
        ctx.scale(1, ry / rx);
        const cg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        cg.addColorStop(0, `hsla(${c.hue}, 82%, 62%, ${c.alpha})`);
        cg.addColorStop(0.55, `hsla(${c.hue + 15}, 75%, 44%, ${c.alpha * 0.5})`);
        cg.addColorStop(1, `hsla(${c.hue}, 70%, 25%, 0)`);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Back-layer floating flowers
      for (const f of flowers) {
        if (f.layer !== 'back') continue;
        const fy = ((f.y + time * f.speedY) % 1.2) - 0.1;
        const fx = f.x + Math.sin(time * f.swayFreq + f.phase) * f.swayAmp;
        drawFlower(
          ctx,
          fx * w - p.x * 18,
          fy * h - p.y * 10,
          f.radius * 0.85,
          f.petals,
          f.angle + time * f.spin,
          f.hue,
          f.alpha * 0.72
        );
      }

      // 7. Glowing portrait centerpiece
      const drawSource = useSeg && cutout ? cutout : img;
      if (drawSource) {
        const srcW = drawSource.naturalWidth || drawSource.width || 600;
        const srcH = drawSource.naturalHeight || drawSource.height || 800;
        const aspect = srcW / srcH;

        const maxH = h * (useSeg && cutout ? 0.84 : 0.76);
        const maxW = w * 0.72;
        let pw = maxH * aspect;
        let ph = maxH;
        if (pw > maxW) {
          pw = maxW;
          ph = pw / aspect;
        }

        const floatY = Math.sin(time * 1.1) * 7;
        const px = (w - pw) / 2 + p.x * 12;
        const py = (h - ph) / 2 + floatY + p.y * 8;

        // Luminous outer halo bloom behind portrait
        ctx.save();
        ctx.shadowColor = `rgba(216, 118, 255, ${0.45 + glow * 0.5})`;
        ctx.shadowBlur = 24 + glow * 58;

        if (useSeg && cutout) {
          // Seamless background-removed cutout floating right inside the dreamscape!
          ctx.drawImage(drawSource, px, py, pw, ph);
          ctx.shadowBlur = 12 + glow * 26;
          ctx.shadowColor = `rgba(244, 114, 182, ${0.35 + glow * 0.45})`;
          ctx.globalAlpha = 0.96;
          ctx.drawImage(drawSource, px, py, pw, ph);
        } else {
          // Rounded cinematic portrait frame with glowing rim border
          drawRoundedPortraitClip(ctx, px, py, pw, ph, 26);
          ctx.fillStyle = '#1b0836';
          ctx.fill();
          ctx.save();
          ctx.clip();
          ctx.drawImage(drawSource, px, py, pw, ph);

          // Dreamy color-grade sheen across portrait
          const tint = ctx.createLinearGradient(px, py, px + pw, py + ph);
          tint.addColorStop(0, `rgba(192, 132, 252, ${0.08 + glow * 0.14})`);
          tint.addColorStop(0.5, 'rgba(244, 114, 182, 0.04)');
          tint.addColorStop(1, `rgba(99, 102, 241, ${0.12 + glow * 0.16})`);
          ctx.fillStyle = tint;
          ctx.fillRect(px, py, pw, ph);

          // Subtle soft bottom vignette to blend portrait into clouds
          const botFade = ctx.createLinearGradient(0, py + ph * 0.65, 0, py + ph);
          botFade.addColorStop(0, 'rgba(24, 6, 52, 0)');
          botFade.addColorStop(1, 'rgba(24, 6, 52, 0.48)');
          ctx.fillStyle = botFade;
          ctx.fillRect(px, py, pw, ph);
          ctx.restore();

          // Luminous neon rim stroke
          const borderGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
          borderGrad.addColorStop(0, `rgba(245, 208, 254, ${0.48 + glow * 0.42})`);
          borderGrad.addColorStop(0.5, `rgba(192, 132, 252, ${0.36 + glow * 0.4})`);
          borderGrad.addColorStop(1, `rgba(244, 114, 182, ${0.45 + glow * 0.42})`);
          ctx.strokeStyle = borderGrad;
          ctx.lineWidth = 2.2 + glow * 1.4;
          drawRoundedPortraitClip(ctx, px, py, pw, ph, 26);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 8. Foreground drifting clouds haze at bottom
      const floorMist = ctx.createLinearGradient(0, h * 0.72, 0, h);
      floorMist.addColorStop(0, 'rgba(28, 7, 60, 0)');
      floorMist.addColorStop(1, `rgba(126, 34, 206, ${0.18 + glow * 0.14})`);
      ctx.fillStyle = floorMist;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);

      // 9. Front-layer floating flowers (bigger, softer parallax)
      for (const f of flowers) {
        if (f.layer !== 'front') continue;
        const fy = ((f.y + time * f.speedY * 1.25) % 1.24) - 0.12;
        const fx = f.x + Math.sin(time * f.swayFreq + f.phase) * (f.swayAmp * 1.3);
        drawFlower(
          ctx,
          fx * w + p.x * 26,
          fy * h + p.y * 16,
          f.radius * 1.15,
          f.petals,
          f.angle + time * f.spin * 1.2,
          f.hue + 10,
          f.alpha
        );
      }

      // 10. Subtle cinematic vignette framing
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(6, 2, 16, 0.52)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Watermark-free subtle studio label
      ctx.fillStyle = 'rgba(233, 213, 255, 0.45)';
      ctx.font = '600 11px "Space Grotesk", "Inter", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('DREAMSCAPE AI', w - 20, h - 16);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="stage-canvas"
      aria-label="Dreamy animated portrait canvas"
    />
  );
});

export default DreamyCanvas;
