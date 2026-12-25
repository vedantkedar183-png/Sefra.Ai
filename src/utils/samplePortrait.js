/**
 * Generates an artistic celestial portrait preview on a local canvas so the studio
 * looks alive immediately before the user uploads their own JPG/PNG/WEBP photo.
 */
export function createSamplePortraitDataUrl() {
  const w = 720;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich twilight purple backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#13072e');
  bg.addColorStop(0.5, '#2d125f');
  bg.addColorStop(1, '#0b051c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Celestial moon halo behind silhouette
  const halo = ctx.createRadialGradient(w * 0.5, h * 0.36, 40, w * 0.5, h * 0.36, 300);
  halo.addColorStop(0, 'rgba(255, 210, 255, 0.92)');
  halo.addColorStop(0.32, 'rgba(192, 132, 252, 0.52)');
  halo.addColorStop(0.68, 'rgba(126, 34, 206, 0.22)');
  halo.addColorStop(1, 'rgba(19, 7, 46, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.36, 300, 0, Math.PI * 2);
  ctx.fill();

  // Crescent moon arc
  ctx.save();
  ctx.fillStyle = 'rgba(250, 240, 255, 0.85)';
  ctx.shadowColor = '#e879f9';
  ctx.shadowBlur = 32;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.35, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#3b1578';
  ctx.beginPath();
  ctx.arc(w * 0.5 + 34, h * 0.33, 102, 0, Math.PI * 2);
  ctx.fill();

  // Dreamy silhouette portrait (head & shoulders with luminous rim)
  const figGrad = ctx.createLinearGradient(0, h * 0.26, 0, h);
  figGrad.addColorStop(0, '#1e0b3f');
  figGrad.addColorStop(0.55, '#130628');
  figGrad.addColorStop(1, '#090314');

  ctx.save();
  ctx.shadowColor = '#c084fc';
  ctx.shadowBlur = 24;
  ctx.fillStyle = figGrad;

  // Flowing hair silhouette
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.43, 112, 148, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.41, 78, 98, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck
  ctx.fillRect(w * 0.5 - 26, h * 0.48, 52, 92);

  // Shoulders
  ctx.beginPath();
  ctx.moveTo(w * 0.14, h * 0.94);
  ctx.quadraticCurveTo(w * 0.22, h * 0.62, w * 0.5 - 24, h * 0.56);
  ctx.lineTo(w * 0.5 + 24, h * 0.56);
  ctx.quadraticCurveTo(w * 0.78, h * 0.62, w * 0.86, h * 0.94);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Rim highlight curve along hair & shoulders
  ctx.strokeStyle = 'rgba(244, 114, 182, 0.78)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.41, 80, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Subtle floating luminous dust particles
  for (let i = 0; i < 65; i++) {
    const px = ((i * 197) % w);
    const py = ((i * 311) % h);
    const pr = 1 + (i % 3) * 0.9;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 208, 254, 0.7)' : 'rgba(167, 139, 250, 0.55)';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}
