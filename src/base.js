// Shared helpers: units, parameter and output records, process paths.
import { air } from './props.js';
const C0 = 273.15;
const conv = (S) => ({ T: S.T, p: S.p / 1e3, h: S.h / 1e3, s: S.s / 1e3, v: S.v, x: S.x }); // K, kPa, kJ/kg, kJ/kg-K
const P = (k, label, sym, unit, min, max, step, def, range, extra = {}) => ({ k, label, sym, unit, min, max, step, def, range, ...extra });
const O = (k, label, sym, unit, dec, extra = {}) => ({ k, label, sym, unit, dec, ...extra });
const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

// process paths: arrays of full states, so any diagram can plot them
function squeeze(med, a, b, n = 14) { // compression or expansion, entropy rising smoothly between the two ends
  return lin(0, 1, n).map((f) => i01(f, a, b) || conv(med.ps(Math.exp(Math.log(a.p) + f * Math.log(b.p / a.p)) * 1e3, (a.s + f * (b.s - a.s)) * 1e3)));
}
const i01 = (f, a, b) => f === 0 ? a : f === 1 ? b : null;
const gasBar = (A, p, a, b, n = 22) => lin(a.T, b.T, n).map((T) => conv(A.st(p, T)));
function realBar(F, p, a, b, n = 16) { // constant-pressure path through liquid, dome and vapour
  const S = F.satP(p), up = b.h >= a.h, lo = up ? a : b, hi = up ? b : a, hf = S.f.h / 1e3, hg = S.g.h / 1e3, out = [lo];
  if (lo.h < hf - 1e-6) { for (const T of lin(lo.T, S.T, n).slice(1, -1)) out.push(conv(F.pT(p, T, 'l'))); if (hi.h > hf) out.push(conv(F.px(p, 0))); }
  if (hi.h > hg + 1e-6) { if (lo.h < hg) out.push(conv(F.px(p, 1))); for (const T of lin(Math.max(S.T, lo.T), hi.T, n).slice(1, -1)) out.push(conv(F.pT(p, T, 'g'))); }
  out.push(hi); return up ? out : out.reverse();
}

function gasTurbine(A, p) {
  const p1 = 100e3, r = p.rp, ec = p.etaC / 100, et = p.etaT / 100;
  const s1 = A.st(p1, p.T1), s2s = A.ps(p1 * r, s1.s), s2 = A.ph(p1 * r, s1.h + (s2s.h - s1.h) / ec), s3 = A.st(p1 * r, p.T3);
  const s4s = A.ps(p1, s3.s), s4 = A.ph(p1, s3.h - et * (s3.h - s4s.h));
  return { s1, s2s, s2, s3, s4s, s4 };
}
function steamPlant(F, pb, pc, T3, et, ep) { // Pa, Pa, K, fraction, fraction
  const s1 = F.px(pc, 0), s2s = F.ps(pb, s1.s), s2 = F.ph(pb, s1.h + (s2s.h - s1.h) / ep), s3 = F.pT(pb, T3, 'g');
  const s4s = F.ps(pc, s3.s), s4 = F.ph(pc, s3.h - et * (s3.h - s4s.h));
  return { s1, s2s, s2, s3, s4s, s4 };
}
const quality = (S, g) => S.x !== undefined ? S.x * 100 : 100;
const gasP = [
  P('rp', 'Pressure ratio', 'r_p', '', 2, 30, 0.5, 12, [5, 25]),
  P('T3', 'Turbine inlet temperature', 'T_3', 'K', 900, 1700, 10, 1400, [1000, 1600])];
const CP = { k: 'cp', label: 'Air model', def: 'var', opts: [['var', 'Variable cp(T)'], ['cst', 'Constant cp']] };


// constant-volume path for a closed gas cycle, and constant-temperature path
export const gasVol = (A, v, a, b, n = 18) => lin(a.T, b.T, n).map((T) => conv(A.st(A.R * T / v, T)));
export const gasIso = (A, T, a, b, n = 18) => lin(Math.log(a.p), Math.log(b.p), n).map((q) => conv(A.st(Math.exp(q) * 1e3, T)));
// isentropic change of volume by the factor k = v2/v1
export function isoV(A, T1, k) { let T = T1 * k ** -0.4; const c = A.s0(T1) - A.R * Math.log(T1) - A.R * Math.log(k); for (let i = 0; i < 60; i++) { const d = (A.s0(T) - A.R * Math.log(T) - c) * T / (A.cp(T) - A.R); T -= d; if (Math.abs(d) < 1e-9) break; } return T; }
export const states = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, conv(v)]));
export { i01, C0, conv, P, O, lin, squeeze, gasBar, realBar, gasTurbine, steamPlant, quality, gasP, CP };
