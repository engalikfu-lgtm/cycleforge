// Small SVG plotter in the MATLAB manner: boxed axes, light grid, inward ticks.
const NS = 'http://www.w3.org/2000/svg';
export const S = (t, a = {}, kids) => { const e = document.createElementNS(NS, t); for (const k in a) if (a[k] !== undefined) e.setAttribute(k, a[k]); if (kids !== undefined) (Array.isArray(kids) ? kids : [kids]).forEach((c) => e.append(c)); return e; };
export const fmt = (v) => { const a = Math.abs(v); if (a && (a >= 1e5 || a < 1e-3)) return v.toExponential(0).replace('e+', 'e'); return String(+v.toPrecision(6)).replace('-', '−'); };
function ticks(a, b, n) { const raw = (b - a) / n, m = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map((q) => q * m).find((q) => q >= raw * 0.999), o = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-6; v += st) o.push(+v.toFixed(10)); return { o, st }; }
export function nice(a, b, n = 6, pad = 0.04) { if (!(b > a)) { const d = Math.abs(a) * 0.1 || 1; a -= d; b += d; } const w = (b - a) * pad, { st } = ticks(a - w, b + w, n), lo = Math.floor((a - w) / st) * st, hi = Math.ceil((b + w) / st) * st; return [a >= 0 && lo < 0 ? 0 : lo, hi]; }
const logT = (a, b) => { const o = []; for (let d = Math.floor(Math.log10(a)); d <= Math.ceil(Math.log10(b)); d++) for (const m of [1, 2, 5]) { const v = m * 10 ** d; if (v >= a * 0.999 && v <= b * 1.001) o.push(v); } return o; };
// cfg: {xl, yl, x:[a,b], y:[a,b], ylog, xlog, lines:[{p:[[x,y]], cls, style, close}], small}
export function axes(svg, cfg) {
  const W = Math.max(svg.clientWidth, 200), H = Math.max(svg.clientHeight, 150), sm = W < 430, L = cfg.ml || (sm ? 57 : 62), B = sm ? 36 : 42, T = cfg.mt || 12, R = 20;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren();
  const lg = Math.log10, fx = cfg.xlog ? lg : (v) => v, fy = cfg.ylog ? lg : (v) => v, [x0, x1] = cfg.x.map(fx), [y0, y1] = cfg.y.map(fy);
  const X = (v) => L + (fx(v) - x0) / (x1 - x0) * (W - L - R), Y = (v) => H - B - (fy(v) - y0) / (y1 - y0) * (H - B - T);
  const xt = cfg.xlog ? logT(...cfg.x) : ticks(...cfg.x, sm ? 5 : 8).o, yt = cfg.ylog ? logT(...cfg.y) : ticks(...cfg.y, Math.max(3, Math.round((H - B - T) / 46))).o;
  svg.append(S('rect', { x: L, y: T, width: W - L - R, height: H - T - B, class: 'ax' }));
  const g = S('g', { class: 'grid' }), tx = S('g', { class: 'tick' }); svg.append(g, tx);
  let lastX = -99; for (const v of xt) { const x = X(v); g.append(S('line', { x1: x, x2: x, y1: T, y2: H - B })); const s = fmt(v), w = s.length * 7.2; if (x - w / 2 > lastX + 6) { tx.append(S('text', { x, y: H - B + 16, 'text-anchor': 'middle' }, s)); lastX = x + w / 2; } }
  let lastY = 1e9; for (const v of yt) { const y = Y(v); g.append(S('line', { x1: L, x2: W - R, y1: y, y2: y })); if (lastY - y > 15) { tx.append(S('text', { x: L - 6, y: y + 4, 'text-anchor': 'end' }, fmt(v))); lastY = y; } }
  svg.append(S('text', { x: (L + W - R) / 2, y: H - 5, class: 'axl', 'text-anchor': 'middle' }, cfg.xl), S('text', { x: 0, y: 0, class: 'axl', 'text-anchor': 'middle', transform: `translate(12 ${(T + H - B) / 2}) rotate(-90)` }, cfg.yl));
  const id = 'c' + Math.random().toString(36).slice(2, 8); svg.append(S('clipPath', { id }, S('rect', { x: L, y: T, width: W - L - R, height: H - T - B })));
  const plot = S('g', { 'clip-path': `url(#${id})` }), top = S('g'); svg.append(plot, S('rect', { x: L, y: T, width: W - L - R, height: H - T - B, class: 'box' }), top);
  const path = (pts) => { let d = '', pen = false; for (const [a, b] of pts) { if (!Number.isFinite(a) || !Number.isFinite(b)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(a).toFixed(1) + ' ' + Y(b).toFixed(1); pen = true; } return d; };
  return { X, Y, W, H, L, R, T, B, plot, top, path, line: (pts, a) => { const e = S('path', { d: path(pts), fill: 'none', ...a }); plot.append(e); return e; } };
}
