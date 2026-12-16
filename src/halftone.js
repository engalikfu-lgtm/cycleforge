// Print-style halftone: dots on a 45-degree screen whose size follows a tone function f(u, v) from 0 to 1.
export function halftone(w, h, step, color, f, scale = 2) {
  const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const g = c.getContext('2d'); g.scale(scale, scale); g.fillStyle = color; g.beginPath();
  for (let j = -1, y = 0; y < h + step; j++, y = j * step / 2) for (let x = (j & 1) * step / 2; x < w + step; x += step) { const r = step * 0.56 * Math.sqrt(Math.max(0, Math.min(1, f(x / w, y / h)))); if (r > 0.25) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } }
  g.fill(); return `url(${c.toDataURL('image/png')})`;
}
export function paintHalftones() {
  const s = document.documentElement.style, set = (k, v) => s.setProperty(k, v);
  set('--ht-band', halftone(900, 64, 9, '#7B45D9', (u, v) => Math.max(0, (u - 0.42) * 1.15) * (0.35 + 0.65 * v)));
  set('--ht-hero', halftone(1120, 320, 13, '#6D38CB', (u, v) => Math.exp(-(((u - 0.8) / 0.34) ** 2 + ((v - 0.6) / 0.62) ** 2)) * Math.min(1, Math.max(0, (u - 0.36) * 5) + 0.1)));
  set('--ht-plate', halftone(1000, 480, 11, '#3A1B70', (u, v) => 0.62 * Math.max(0, ((u - 0.5) * 1.9) ** 2 * 0.75 + (v - 0.35) * 0.75)));
  set('--ht-page', halftone(700, 420, 12, '#8B5CE6', (u, v) => 0.2 * Math.max(0, 1 - Math.hypot(1 - u, 1 - v) * 1.25), 1.5));
}
