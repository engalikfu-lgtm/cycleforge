// CycleForge property engine.
// Real fluids: multiparameter Helmholtz equations of state, a(T,rho)/RT = a0(tau,delta) + ar(tau,delta).
// Air: ideal gas with temperature-dependent cp (Lemmon et al. 2000), or constant cp.
// Units inside: K, Pa, J/kg, J/kg-K, kg/m3.
import DATA from './fluids.json' with { type: 'json' };

const PX = Math.pow;
export class Fluid {
  constructor(key) {
    const d = DATA[key];
    this.key = key; this.label = d.label; this.d = d;
    this.R = d.R / d.M; this.M = d.M; this.Tr = d.Tr; this.rr = d.rhor * d.M; this.Tc = d.Tc; this.pc = d.pc;
    this.terms = [];
    for (const t of d.ar) for (let i = 0; i < t.n.length; i++) {
      const q = { n: t.n[i], d: t.d[i], t: t.t[i] };
      if (t.k === 'Power') { q.k = t.l[i] ? 1 : 0; q.l = t.l[i]; }
      if (t.k === 'Gaussian') Object.assign(q, { k: 2, eta: t.eta[i], beta: t.beta[i], gamma: t.gamma[i], eps: t.epsilon[i] });
      if (t.k === 'GaoB') Object.assign(q, { k: 3, eta: t.eta[i], beta: t.beta[i], gamma: t.gamma[i], eps: t.epsilon[i], b: t.b[i] });
      this.terms.push(q);
    }
    this.h0 = 0; this.s0 = 0; this._sat = new Map();
    if (key === 'Water') { const r = this.satT(273.16); this.h0 = r.f.h; this.s0 = r.f.s; }      // steam-table datum
    else if (key !== 'Air') { const r = this.satT(233.15); this.h0 = r.f.h; this.s0 = r.f.s; }   // ASHRAE datum, -40 C
    this._sat.clear();
  }
  // ideal part: tau-derivatives only (ln(delta) handled by the caller)
  a0(tau) {
    let a = 0, at = 0, att = 0;
    for (const t of this.d.a0) {
      if (t.k === 'Lead') { a += t.a1 + t.a2 * tau; at += t.a2; }
      else if (t.k === 'LogTau') { a += t.a * Math.log(tau); at += t.a / tau; att -= t.a / tau / tau; }
      else if (t.k === 'Power') t.n.forEach((n, i) => { const e = t.t[i]; a += n * PX(tau, e); at += n * e * PX(tau, e - 1); att += n * e * (e - 1) * PX(tau, e - 2); });
      else if (t.k === 'PlanckEinstein') t.n.forEach((n, i) => { const th = t.t[i], x = Math.exp(-th * tau); a += n * Math.log(1 - x); at += n * th * x / (1 - x); att -= n * th * th * x / ((1 - x) * (1 - x)); });
      else if (t.k === 'PlanckEinsteinGeneralized') t.n.forEach((n, i) => { const th = t.t[i], c = t.c[i], d = t.d[i], x = d * Math.exp(th * tau), q = c + x; a += n * Math.log(q); at += n * th * x / q; att += n * th * th * x * c / (q * q); });
      else throw new Error('a0 term ' + t.k);
    }
    return [a, at, att];
  }
  // residual part: value and the derivatives needed for p, h, s, cp
  ar(tau, del) {
    let a = 0, ad = 0, add = 0, at = 0, att = 0, adt = 0;
    const ld = Math.log(del), lt = Math.log(tau);
    for (const q of this.terms) {
      const base = q.n * Math.exp(ld * q.d + lt * q.t);
      let v, D, DD, T, TT; // v, and logarithmic-style derivatives: del*v_d = v*D etc.
      if (q.k === 0) { v = base; D = q.d; DD = q.d * (q.d - 1); T = q.t; TT = q.t * (q.t - 1); }
      else if (q.k === 1) { const dl = q.l === 1 ? del : q.l === 2 ? del * del : PX(del, q.l), u = q.d - q.l * dl; v = base * Math.exp(-dl); D = u; DD = u * (u - 1) - q.l * q.l * dl; T = q.t; TT = q.t * (q.t - 1); }
      else if (q.k === 2) {
        const x = del - q.eps, y = tau - q.gamma; v = base * Math.exp(-q.eta * x * x - q.beta * y * y);
        const u = q.d - 2 * q.eta * del * x; D = u; DD = u * u - q.d - 2 * q.eta * del * del;
        const w = q.t - 2 * q.beta * tau * y; T = w; TT = w * w - q.t - 2 * q.beta * tau * tau;
      } else {
        const x = del - q.eps, y = tau - q.gamma, g = q.beta * y * y + q.b, g1 = 2 * q.beta * y; // exp(eta*x^2 + 1/g)
        v = base * Math.exp(q.eta * x * x + 1 / g);
        const u = q.d + 2 * q.eta * del * x; D = u; DD = u * u - q.d + 2 * q.eta * del * del;
        const w = q.t - tau * g1 / (g * g); T = w; TT = w * w - q.t + tau * tau * (2 * g1 * g1 / (g * g * g) - 2 * q.beta / (g * g));
      }
      a += v; ad += v * D; add += v * DD; at += v * T; att += v * TT; adt += v * D * T;
    }
    return { a, ad, add, at, att, adt }; // ad = del*a_d, add = del^2*a_dd, at = tau*a_t, ...
  }
  p_(T, rho) { const r = this.ar(this.Tr / T, rho / this.rr); return { p: rho * this.R * T * (1 + r.ad), dp: this.R * T * (1 + 2 * r.ad + r.add) }; }
  Trho(T, rho) {
    const tau = this.Tr / T, del = rho / this.rr, r = this.ar(tau, del), [z, zt, ztt] = this.a0(tau), R = this.R;
    const u = tau * zt + r.at, A = 1 + r.ad - r.adt;
    const cv = -R * (tau * tau * ztt + r.att), cp = cv + R * A * A / (1 + 2 * r.ad + r.add);
    const h = R * T * (1 + u + r.ad), s = R * (u - z - Math.log(del) - r.a);
    return { T, rho, v: 1 / rho, p: rho * R * T * (1 + r.ad), h: h - this.h0, s: s - this.s0, cp, g: h - T * s };
  }
  anc(q, T) {
    const a = this.d.anc[q], th = 1 - T / a.T_r; let s = 0; a.n.forEach((n, i) => { s += n * PX(th, a.t[i]); });
    if (a.type === 'rhoLnoexp') return a.reducing_value * (1 + s) * this.M;
    return a.reducing_value * Math.exp(a.using_tau_r ? s * a.T_r / T : s) * (q === 'pS' ? 1 : this.M);
  }
  satT(T) {
    let l = this.anc('rhoL', T), g = this.anc('rhoV', T), L, G;
    for (let i = 0; i < 30; i++) { // equal pressure and Gibbs energy (Newton, 2 unknowns)
      L = this.Trho(T, l); G = this.Trho(T, g);
      const dL = this.p_(T, l).dp, dG = this.p_(T, g).dp;
      const F1 = L.p - G.p, F2 = L.g - G.g; // dg/drho = dp/drho / rho
      const a = dL, b = -dG, c = dL / l, d = -dG / g, det = a * d - b * c;
      const xl = (F1 * d - b * F2) / det, xg = (a * F2 - c * F1) / det;
      l -= xl; g -= xg;
      if (Math.abs(xl / l) + Math.abs(xg / g) < 1e-10) break;
    }
    L = this.Trho(T, l); G = this.Trho(T, g);
    return { T, p: G.p, f: L, g: G };
  }
  satP(p) {
    const k = p.toPrecision(9); const hit = this._sat.get(k); if (hit) return hit;
    let lo = 0.45 * this.Tc, hi = this.Tc * 0.9995;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; this.anc('pS', m) > p ? hi = m : lo = m; }
    let T = (lo + hi) / 2, S;
    for (let i = 0; i < 12; i++) { // Clausius-Clapeyron slope
      S = this.satT(T); const dT = (p - S.p) * T * (S.g.v - S.f.v) / (S.g.h - S.f.h); T += dT; if (Math.abs(dT) < 1e-8) break;
    }
    S = this.satT(T); if (this._sat.size > 4000) this._sat.clear(); this._sat.set(k, S); return S;
  }
  // single-phase state from p and T; side 'l' or 'g' picks the density root
  pT(p, T, side) {
    if (!side) side = p < this.pc && T >= this.satP(p).T ? 'g' : 'l';
    if (T > this.Tc) side = p > this.pc ? 's' : 'g';
    let r = side === 'l' ? this.satT(Math.min(T, this.Tc * 0.999)).f.rho : side === 'g' ? p / (this.R * T) : this.rr;
    if (side === 'g' && T < this.Tc * 0.998) r = Math.min(r * 1.1, this.satT(T).g.rho);
    for (let i = 0; i < 60; i++) {
      const q = this.p_(T, r); let d = (q.p - p) / (q.dp > 0 ? q.dp : this.R * T);
      if (Math.abs(d) > 0.3 * r) d = Math.sign(d) * 0.3 * r; r -= d; if (Math.abs(d / r) < 1e-10) break;
    }
    return this.Trho(T, r);
  }
  mix(S, x) { const m = (k) => S.f[k] + x * (S.g[k] - S.f[k]), v = m('v'); return { T: S.T, p: S.p, h: m('h'), s: m('s'), v, rho: 1 / v, x }; }
  px(p, x) { return this.mix(this.satP(p), x); }
  Tx(T, x) { return this.mix(this.satT(T), x); }
  _solve(p, key, val) { // key 'h' or 's'
    let T, side = 'g', S = null;
    if (p < this.pc * 0.999) {
      S = this.satP(p); const a = S.f[key], b = S.g[key];
      if (val >= a && val <= b) return this.mix(S, (val - a) / (b - a));
      if (val < a) { side = 'l'; const d = (val - a) / S.f.cp; T = key === 'h' ? S.T + d : S.T * Math.exp(d); }
      else { const d = (val - b) / S.g.cp; T = key === 'h' ? S.T + d : S.T * Math.exp(d); T = Math.max(T, S.T + 1e-6); }
    } else T = this.Tc * 1.2;
    let st;
    for (let i = 0; i < 60; i++) {
      st = this.pT(p, T, side); const d = (st[key] - val) / (key === 'h' ? st.cp : st.cp / T);
      let n = T - Math.max(-60, Math.min(60, d)); if (S) n = side === 'g' ? Math.max(n, S.T) : Math.min(n, S.T);
      if (Math.abs(n - T) < 1e-8) { T = n; break; } T = n;
    }
    return this.pT(p, T, side);
  }
  ph(p, h) { return this._solve(p, 'h', h); }
  ps(p, s) { return this._solve(p, 's', s); }
}

const cache = {};
export const fluid = (k) => cache[k] || (cache[k] = new Fluid(k));
export const FLUIDS = Object.fromEntries(Object.entries(DATA).map(([k, d]) => [k, d.label]));

// Ideal-gas air. mode 'var': cp(T). mode 'cst': cp = 1.005 kJ/kg-K, k = 1.4 (cold-air standard).
export class Air {
  constructor(mode) {
    this.mode = mode; this.f = new Fluid('Air'); this.R = mode === 'cst' ? 1005 * 0.4 / 1.4 : this.f.R;
    this.dh = 0; this.ds = 0;
    if (mode === 'var') { this.dh = 300190 - this.h(300); this.ds = 1702.03 - this.s0(300); } // same datum as the usual air tables
  }
  h(T) { if (this.mode === 'cst') return 1005 * T; const t = this.f.Tr / T; return this.f.R * T * (1 + t * this.f.a0(t)[1]) + this.dh; }
  cp(T) { if (this.mode === 'cst') return 1005; const t = this.f.Tr / T; return this.f.R * (1 - t * t * this.f.a0(t)[2]); }
  s0(T) { // standard entropy at 100 kPa
    if (this.mode === 'cst') return 1005 * Math.log(T / 300) + 1702.03;
    const t = this.f.Tr / T, [a, at] = this.f.a0(t), R = this.f.R; return R * (t * at - a - Math.log(1e5 / (R * T * this.f.rr))) + this.ds;
  }
  Th(h) { if (this.mode === 'cst') return h / 1005; let T = Math.max(150, h / 1050); for (let i = 0; i < 40; i++) { const d = (this.h(T) - h) / this.cp(T); T -= d; if (Math.abs(d) < 1e-9) break; } return T; }
  Ts0(s) { if (this.mode === 'cst') return 300 * Math.exp((s - 1702.03) / 1005); let T = 600; for (let i = 0; i < 60; i++) { const d = (this.s0(T) - s) * T / this.cp(T); T = Math.max(T - d, T * 0.5); if (Math.abs(d) < 1e-9) break; } return T; }
  st(p, T) { return { p, T, h: this.h(T), s: this.s0(T) - this.R * Math.log(p / 1e5), v: this.R * T / p }; }
  ps(p, s) { return this.st(p, this.Ts0(s + this.R * Math.log(p / 1e5))); }
  ph(p, h) { return this.st(p, this.Th(h)); }
}
const airs = {};
export const air = (m) => airs[m] || (airs[m] = new Air(m));
