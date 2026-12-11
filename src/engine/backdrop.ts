import { BackdropStyle } from '../types/engine';

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  style: BackdropStyle,
  backgroundColor: string,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number
) {
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, viewW, viewH);

  if (style === 'none') return;

  ctx.save();

  if (style === 'stars') {
    // Two parallax star layers
    for (let layer = 0; layer < 2; layer++) {
      const parallax = layer === 0 ? 0.12 : 0.28;
      const count = layer === 0 ? 55 : 35;
      ctx.fillStyle = layer === 0 ? 'rgba(148,163,184,0.35)' : 'rgba(226,232,240,0.65)';
      const size = layer === 0 ? 1.5 : 2.2;
      for (let i = 0; i < count; i++) {
        const seedX = ((i * 197 + layer * 83) % 997) / 997;
        const seedY = ((i * 353 + layer * 149) % 991) / 991;
        const sx = ((seedX * 1400 - camX * parallax) % viewW + viewW) % viewW;
        const sy = ((seedY * 900 - camY * parallax) % viewH + viewH) % viewH;
        ctx.fillRect(sx, sy, size, size);
      }
    }
  } else if (style === 'hills') {
    // Distant technical mountain silhouettes (2 parallax depths)
    const drawRidge = (parallax: number, baseH: number, amp: number, freq: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, viewH);
      for (let x = 0; x <= viewW + 24; x += 24) {
        const wx = x + camX * parallax;
        const y =
          viewH -
          baseH -
          Math.sin(wx * freq) * amp -
          Math.cos(wx * freq * 0.43) * (amp * 0.55);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(viewW, viewH);
      ctx.closePath();
      ctx.fill();
    };
    drawRidge(0.15, viewH * 0.34, 42, 0.0045, 'rgba(30, 41, 59, 0.55)');
    drawRidge(0.32, viewH * 0.2, 28, 0.008, 'rgba(15, 23, 42, 0.72)');
  } else if (style === 'dungeon') {
    // Subtle brick stone masonry parallax
    const bw = 56;
    const bh = 28;
    const ox = -((camX * 0.25) % bw);
    const oy = -((camY * 0.25) % (bh * 2));
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    for (let row = -1; row < viewH / bh + 2; row++) {
      const y = oy + row * bh;
      const offset = row % 2 === 0 ? 0 : bw / 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y);
      ctx.stroke();
      for (let col = -1; col < viewW / bw + 2; col++) {
        const x = ox + col * bw + offset;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + bh);
        ctx.stroke();
      }
    }
  } else if (style === 'cyber_grid') {
    const step = 40;
    const ox = -((camX * 0.35) % step);
    const oy = -((camY * 0.35) % step);
    ctx.strokeStyle = 'rgba(71, 140, 191, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox; x < viewW; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, viewH);
    }
    for (let y = oy; y < viewH; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y);
    }
    ctx.stroke();
    // Horizon line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, viewH * 0.65);
    ctx.lineTo(viewW, viewH * 0.65);
    ctx.stroke();
  }

  ctx.restore();
}
