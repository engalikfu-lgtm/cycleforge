// CycleForge equation solver. Type equations in any order, EES style; it parses them, works out a solving order
// (matching, then strongly connected blocks) and solves each block with Newton's method.
import { fluid, air } from './props.js';

export class EqError extends Error { constructor(msg, line) { super(msg); this.line = line; } }
const C0 = 273.15;
const FL = { water: 'Water', steam: 'Water', steam_iapws: 'Water', steam_nbs: 'Water', r134a: 'R134a', r1234yf: 'R1234yf', r290: 'R290', propane: 'R290', r600a: 'R600a', isobutane: 'R600a', ammonia: 'Ammonia', r717: 'Ammonia', nh3: 'Ammonia', air: 'Air' };
export const FLUID_NAMES = ['Water', 'Air', 'R134a', 'R1234yf', 'R290', 'R600a', 'Ammonia'];
const PROP = { enthalpy: 'h', entropy: 's', temperature: 'T', pressure: 'P', volume: 'v', density: 'd', intenergy: 'u', quality: 'x', cp: 'cp', specheat: 'cp', cv: 'cv' };
export const PROP_NAMES = ['Enthalpy', 'Entropy', 'Temperature', 'Pressure', 'Volume', 'Density', 'IntEnergy', 'Quality', 'Cp'];
const CONST1 = { molarmass: 'M', t_crit: 'Tc', p_crit: 'pc', t_sat: 'Ts', p_sat: 'Ps' };
const D = Math.PI / 180;
const MATH = { sin: (x) => Math.sin(x * D), cos: (x) => Math.cos(x * D), tan: (x) => Math.tan(x * D), arcsin: (x) => Math.asin(x) / D, arccos: (x) => Math.acos(x) / D, arctan: (x) => Math.atan(x) / D, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log10: Math.log10, sqrt: Math.sqrt, abs: Math.abs, min: Math.min, max: Math.max, round: Math.round, if: (a, b, x, y, z) => a < b ? x : a === b ? y : z };
const ARITY = { min: -1, max: -1, if: 5 };
const KONST = { 'pi#': Math.PI, pi: Math.PI, 'r#': 8.314472, 'g#': 9.80665 };

/* ---------- units ---------- */
const UF = { m: [1, { m: 1 }], cm: [0.01, { m: 1 }], mm: [1e-3, { m: 1 }], L: [1e-3, { m: 3 }], s: [1, { s: 1 }], min: [60, { s: 1 }], h: [3600, { s: 1 }], hr: [3600, { s: 1 }], rev: [1, {}], kg: [1, { kg: 1 }], g: [1e-3, { kg: 1 }], K: [1, { K: 1 }], C: [1, { K: 1 }], N: [1, { kg: 1, m: 1, s: -2 }], kN: [1e3, { kg: 1, m: 1, s: -2 }], Pa: [1, { kg: 1, m: -1, s: -2 }], kPa: [1e3, { kg: 1, m: -1, s: -2 }], MPa: [1e6, { kg: 1, m: -1, s: -2 }], bar: [1e5, { kg: 1, m: -1, s: -2 }], atm: [101325, { kg: 1, m: -1, s: -2 }], J: [1, { kg: 1, m: 2, s: -2 }], kJ: [1e3, { kg: 1, m: 2, s: -2 }], MJ: [1e6, { kg: 1, m: 2, s: -2 }], W: [1, { kg: 1, m: 2, s: -3 }], kW: [1e3, { kg: 1, m: 2, s: -3 }], MW: [1e6, { kg: 1, m: 2, s: -3 }], TR: [3516.85, { kg: 1, m: 2, s: -3 }], kWh: [3.6e6, { kg: 1, m: 2, s: -2 }], kmol: [1, { mol: 1 }] };
const merge = (a, b, k = 1) => { const o = { ...a }; for (const q in b) { o[q] = (o[q] || 0) + k * b[q]; if (Math.abs(o[q]) < 1e-9) delete o[q]; } return o; };
/** Parse 'kJ/kg-K' or 'm^2/s^2' to {f, d}; null when unknown. */
export function parseUnit(s) {
  s = s.replace(/°/g, '').replace(/²/g, '^2').replace(/³/g, '^3').trim(); if (!s || s === '-' || s === '%' || s === '1') return { f: s === '%' ? 0.01 : 1, d: {} };
  let f = 1, d = {}, sg = 1; const re = /([A-Za-z]+)\^?(-?\d+)?|([/*·-])|([()\s]+)|(.)/g; let m;
  while ((m = re.exec(s))) { if (m[5]) return null; if (m[4]) continue; if (m[3]) { if (m[3] === '/') sg = -1; continue; } const u = UF[m[1]]; if (!u) return null; const p = (m[2] ? +m[2] : 1) * sg; f *= u[0] ** p; d = merge(d, u[1], p); }
  return { f, d };
}
const NICE = [['kJ/kg'], ['kJ/kg-K'], ['kPa'], ['kW'], ['kJ'], ['m^3/kg'], ['kg/s'], ['K'], ['kg/m^3'], ['m/s'], ['m^3'], ['kg'], ['N-s/kg'], ['m'], ['s'], ['N'], ['m^3/s'], ['kg/kmol'], ['kJ/kmol-K'], ['m^2/s^2']].map(([n]) => [n, parseUnit(n)]);
const key = (d) => Object.keys(d).sort().map((k) => k + d[k]).join(' ');
const NK = NICE.map(([n, u]) => [key(u.d), n]);

/* ---------- parsing ---------- */
const strip = (t) => t.replace(/"[^"]*"?|\{[^}]*\}?|\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
function lex(src, line) {
  const out = []; let i = 0; const N = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/, I = /^[A-Za-z_][A-Za-z0-9_]*[#$]?/;
  while (i < src.length) {
    const r = src.slice(i), c = r[0]; if (/\s/.test(c)) { i++; continue; }
    let m;
    if ((m = N.exec(r))) { i += m[0].length; const u = /^\s*\[([^\]]*)\]/.exec(src.slice(i)); out.push({ t: 'n', v: +m[0], u: u ? u[1] : undefined }); if (u) i += u[0].length; continue; }
    if ((m = I.exec(r))) { i += m[0].length; if (/^convert$/i.test(m[0])) { const a = /^\s*\(([^,]*),([^)]*)\)/.exec(src.slice(i)); if (!a) throw new EqError('Convert needs two units, as in Convert(m^2/s^2, kJ/kg).', line); i += a[0].length; const p = parseUnit(a[1]), q = parseUnit(a[2]); if (!p || !q) throw new EqError(`I don’t know the unit “${(p ? a[2] : a[1]).trim()}”.`, line); if (key(p.d) !== key(q.d)) throw new EqError(`${a[1].trim()} and ${a[2].trim()} measure different things, so they cannot be converted.`, line); out.push({ t: 'n', v: p.f / q.f, conv: [a[1].trim(), a[2].trim()] }); continue; }
      let ix = null; if (src[i] === '[') { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '[') d++; if (src[j] === ']' && !--d) break; } if (j >= src.length) throw new EqError(`The bracket after ${m[0]} is not closed.`, line); ix = src.slice(i + 1, j); i = j + 1; }
      out.push({ t: 'i', v: m[0], ix }); continue; }
    if (c === "'" || c === '‘' || c === '’') { const j = src.slice(i + 1).search(/['’]/); if (j < 0) throw new EqError('The quote is not closed.', line); out.push({ t: 's', v: src.slice(i + 1, i + 1 + j) }); i += j + 2; continue; }
    if (r.startsWith('**')) { out.push({ t: 'o', v: '^' }); i += 2; continue; }
    if ('+-*/^(),='.includes(c)) { out.push({ t: 'o', v: c }); i++; continue; }
    if (c === '−' || c === '–') { out.push({ t: 'o', v: '-' }); i++; continue; } if (c === '×' || c === '·') { out.push({ t: 'o', v: '*' }); i++; continue; }
    throw new EqError(`I don’t understand “${c}” here.`, line);
  }
  return out;
}
function parser(tok, line, loop) {
  let p = 0; const pk = () => tok[p], op = (v) => pk()?.t === 'o' && pk().v === v, need = (v) => { if (!op(v)) throw new EqError(pk() ? `Expected “${v}” before “${pk().v}”.` : `Something is missing at the end of the line${v === ')' ? ': a closing bracket “)”' : ''}.`, line); p++; };
  const index = (s) => { const q = parser(lex(s, line), line, loop), e = q.expr(); q.end(); const f = (n) => n.k === 'n' ? n.v : n.k === 'u' ? -f(n.a) : n.k === 'b' ? ({ '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': Math.pow })[n.o](f(n.a), f(n.b)) : NaN; const v = f(e); if (!Number.isInteger(v)) throw new EqError(`The index [${s}] must be a whole number.`, line); return v; };
  const expr = () => { let a = term(); while (op('+') || op('-')) { const o = tok[p++].v; a = { k: 'b', o, a, b: term() }; } return a; };
  const term = () => { let a = unary(); while (op('*') || op('/')) { const o = tok[p++].v; a = { k: 'b', o, a, b: unary() }; } return a; };
  const unary = () => { if (op('-')) { p++; return { k: 'u', a: unary() }; } if (op('+')) { p++; return unary(); } return power(); };
  const power = () => { const a = atom(); if (op('^')) { p++; return { k: 'b', o: '^', a, b: unary() }; } return a; };
  const atom = () => {
    const t = pk(); if (!t) throw new EqError('The line ends too early: a value or variable is missing.', line);
    if (op('(')) { p++; const e = expr(); need(')'); return { k: 'g', a: e }; }
    if (t.t === 'n') { p++; return { k: 'n', v: t.v, u: t.u, conv: t.conv }; } if (t.t === 's') { p++; return { k: 's', v: t.v }; }
    if (t.t !== 'i') throw new EqError(`“${t.v}” is not expected here.`, line); p++;
    const low = t.v.toLowerCase(); if (loop && low in loop && !t.ix) return { k: 'n', v: loop[low] };
    if (op('(') && !t.ix) {
      p++; const args = []; if (!op(')')) do { if (args.length) p++; if (pk()?.t === 'i' && !pk().ix && tok[p + 1]?.v === '=' && tok[p + 1].t === 'o') { const n = tok[p].v; p += 2; args.push({ n: n.toLowerCase(), e: expr() }); } else args.push({ e: expr() }); } while (op(',')); need(')');
      if (low in PROP || low in CONST1) return { k: 'p', f: low, name: t.v, args, line };
      if (low in MATH) { const w = ARITY[low] ?? 1; if (args.some((a) => a.n) || (w > 0 && args.length !== w)) throw new EqError(`${t.v} takes ${w} value${w > 1 ? 's' : ''}.`, line); return { k: 'f', f: low, args: args.map((a) => a.e) }; }
      throw new EqError(`There is no function called ${t.v}.`, line);
    }
    if (low in KONST && !t.ix) return { k: 'n', v: KONST[low], name: t.v };
    const nm = t.ix === null || t.ix === undefined ? t.v : `${t.v}[${index(t.ix)}]`; return { k: 'v', n: nm, id: nm.toLowerCase() };
  };
  return { expr, end() { if (p < tok.length) throw new EqError(tok[p].v === '=' ? 'Only one “=” is allowed in an equation.' : `“${tok[p].v}” is not expected here. Is an operator such as * missing?`, line); }, eq() { const a = expr(); if (!op('=')) throw new EqError(pk() ? `“${pk().v}” is not expected here. Is an operator such as * missing?` : 'This is not an equation: the “=” is missing.', line); p++; const b = expr(); this.end(); return [a, b]; } };
}
/** Text to equations. Returns {eqs, strs, units} */
export function parse(text, units = { T: 'C', P: 'kPa' }) {
  const L = strip(text).split('\n'), eqs = [], strs = {}, U = { ...units }; let n = 0;
  const block = (i, end, loop) => {
    for (; i < end; i++) {
      n = i + 1; const raw = L[i].trim(); if (!raw) continue;
      if (raw[0] === '$') { if (/^\$unit/i.test(raw)) { const w = raw.split(/[\s,]+/).slice(1).map((q) => q.toLowerCase()); if (w.includes('eng')) throw new EqError('Only SI units are supported.', n); if (w.includes('k')) U.T = 'K'; if (w.includes('c')) U.T = 'C'; for (const q of ['kPa', 'MPa', 'bar', 'Pa']) if (w.includes(q.toLowerCase())) U.P = q; } continue; }
      let m; if ((m = /^duplicate\s+([A-Za-z]\w*)\s*=\s*(-?\d+)\s*[,;]\s*(-?\d+)/i.exec(raw))) { let d = 1, j = i + 1; for (; j < end; j++) { if (/^\s*duplicate\b/i.test(L[j])) d++; if (/^\s*end\b/i.test(L[j]) && !--d) break; } if (j >= end) throw new EqError('This Duplicate has no matching End.', n); if (m[3] - m[2] > 400) throw new EqError('That loop is too long.', n); for (let q = +m[2]; q <= +m[3]; q++) block(i + 1, j, { ...loop, [m[1].toLowerCase()]: q }); i = j; continue; }
      if (/^end\b/i.test(raw)) throw new EqError('End without a Duplicate.', n);
      for (const part of raw.split(';')) { if (!part.trim()) continue; const tok = lex(part, n); if (tok[0]?.t === 'i' && tok[0].v.endsWith('$') && tok[1]?.v === '=') { const v = tok[2]; if (!v || !['s', 'i'].includes(v.t) || tok.length > 3) throw new EqError(`${tok[0].v} needs a name in quotes, as in ${tok[0].v} = 'R134a'.`, n); strs[tok[0].v.toLowerCase()] = v.v; continue; }
        const [a, b] = parser(tok, n, loop).eq(); eqs.push({ a, b, line: n, src: part.trim() }); }
    }
  }; block(0, L.length, null);
  return { eqs, strs, units: U };
}

/* ---------- fluid states ---------- */
const bis = (f, a, b, it = 90) => { let fa = f(a), fb = f(b); if (!(fa * fb <= 0)) return NaN; for (let i = 0; i < it; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; } if (Math.abs(b - a) < 1e-12 * Math.abs(a)) break; } return (a + b) / 2; };
function realState(F, g) { // g: SI values keyed T P h s v x u
  const has = (a, b) => a in g && b in g, two = (S, k) => { const a = S.f[k], b = S.g[k], q = (g[k] - a) / (b - a); return q >= 0 && q <= 1 ? F.mix(S, q) : null; };
  if ('d' in g) { g.v = 1 / g.d; delete g.d; }
  if ('u' in g && has('P', 'u')) { const S = g.P < F.pc * 0.999 && F.satP(g.P), uf = (z) => z.h - g.P * z.v; if (S) { const a = uf(S.f), b = uf(S.g); if (g.u >= a && g.u <= b) return F.mix(S, (g.u - a) / (b - a)); } const h = bis((q) => uf(F.ph(g.P, q)) - g.u, g.u - 1, g.u + 8e5); return F.ph(g.P, h); }
  if (has('T', 'x')) return F.Tx(g.T, g.x); if (has('P', 'x')) return F.px(g.P, g.x); if (has('P', 'h')) return F.ph(g.P, g.h); if (has('P', 's')) return F.ps(g.P, g.s); if (has('T', 'P')) return F.pT(g.P, g.T);
  if ('T' in g) {
    const sub = g.T < F.Tc * 0.998, S = sub && F.satT(g.T);
    for (const k of ['v', 'h', 's']) if (k in g) { if (S) { const m = two(S, k); if (m) return m; } if (k === 'v') return F.Trho(g.T, 1 / g.v); const gas = !S || (g[k] - S.g[k]) * (S.g[k] - S.f[k]) > 0, lo = gas ? Math.log(50) : Math.log(S.p), hi = gas ? Math.log(S ? S.p : 8e7) : Math.log(1e8), side = gas ? 'g' : 'l'; return F.pT(Math.exp(bis((q) => F.pT(Math.exp(q), g.T, S ? side : undefined)[k] - g[k], lo, hi)), g.T, S ? side : undefined); }
  }
  if (has('P', 'v')) { const S = g.P < F.pc * 0.999 && F.satP(g.P), m = S && two(S, 'v'); if (m) return m; const gas = !S || g.v > S.g.v; const T = gas ? bis((t) => F.pT(g.P, t, S ? 'g' : undefined).v - g.v, S ? S.T : F.Tc, 2500) : bis((t) => F.pT(g.P, t, 'l').v - g.v, F.key === 'Water' ? 273.2 : F.Tc * 0.5, S.T); return F.pT(g.P, T, S ? (gas ? 'g' : 'l') : undefined); }
  if (has('h', 's')) { const q = bis((p) => F.ps(Math.exp(p), g.s).h - g.h, Math.log(700), Math.log(5e7)); return F.ps(Math.exp(q), g.s); }
  return null;
}
function airState(A, g) {
  const T = 'T' in g ? g.T : 'h' in g ? A.Th(g.h) : 'u' in g ? bis((t) => A.h(t) - A.R * t - g.u, 100, 4000) : null, v = 'v' in g ? g.v : 'd' in g ? 1 / g.d : null;
  if (T !== null) { if ('P' in g) return A.st(g.P, T); if (v !== null) return A.st(A.R * T / v, T); if ('s' in g) return A.st(1e5 * Math.exp((A.s0(T) - g.s) / A.R), T); return { T, h: A.h(T), only: 1 }; }
  if ('P' in g && 's' in g) return A.ps(g.P, g.s); if ('P' in g && v !== null) return A.st(g.P, g.P * v / A.R);
  if (v !== null && 's' in g) { const t = bis((q) => A.st(A.R * q / v, q).s - g.s, 80, 6000); return A.st(A.R * t / v, t); }
  return null;
}
const ARG = { t: 'T', p: 'P', h: 'h', s: 's', v: 'v', x: 'x', u: 'u', d: 'd', rho: 'd' };
const PS = { kPa: 1e3, MPa: 1e6, bar: 1e5, Pa: 1 };
const NAMEU = { T: 'K', P: 'kPa', h: 'kJ/kg', u: 'kJ/kg', s: 'kJ/kg-K', cp: 'kJ/kg-K', cv: 'kJ/kg-K', v: 'm^3/kg', d: 'kg/m^3', x: '', M: 'kg/kmol', Tc: 'K', pc: 'kPa', Ts: 'K', Ps: 'kPa' };

/* ---------- compile to closures ---------- */
function compile(P0) {
  const { eqs, strs, units: U } = P0, vars = [], ix = new Map(), roles = {}, ps = PS[U.P], t0 = U.T === 'C' ? C0 : 0, fluids = new Set();
  const vid = (n) => { if (!ix.has(n.id)) { ix.set(n.id, vars.length); vars.push({ n: n.n, id: n.id }); } const z = vars[ix.get(n.id)]; if (z.n !== n.n) z.alt = n.n; return ix.get(n.id); };
  const toSI = { T: (x) => x + t0, P: (x) => x * ps, h: (x) => x * 1e3, u: (x) => x * 1e3, s: (x) => x * 1e3, v: (x) => x, d: (x) => x, x: (x) => x };
  const flu = (a, line) => { const raw = a?.e.k === 's' ? a.e.v : a?.e.k === 'v' ? (a.e.id.endsWith('$') ? strs[a.e.id] : a.e.n) : null; if (!raw) throw new EqError(a?.e.k === 'v' && a.e.id.endsWith('$') ? `${a.e.n} has no value. Add a line such as ${a.e.n} = 'R134a'.` : 'The first thing inside a property function must be the fluid, as in Enthalpy(Water, T=T1, P=P1).', line); const f = FL[raw.toLowerCase()]; if (!f) throw new EqError(`I don’t have the fluid “${raw}”. Use ${FLUID_NAMES.join(', ')}.`, line); fluids.add(f); return f; };
  const C = (n, line) => {
    if (n.k === 'n') { const v = n.v; return () => v; } if (n.k === 'g') return C(n.a, line);
    if (n.k === 's') throw new EqError('Text in quotes can only name a fluid.', line);
    if (n.k === 'v') { if (n.id.endsWith('$')) throw new EqError(`${n.n} is text, so it cannot be used in arithmetic.`, line); const i = vid(n); return (v) => v[i]; }
    if (n.k === 'u') { const a = C(n.a, line); return (v) => -a(v); }
    if (n.k === 'b') { const a = C(n.a, line), b = C(n.b, line); return { '+': (v) => a(v) + b(v), '-': (v) => a(v) - b(v), '*': (v) => a(v) * b(v), '/': (v) => a(v) / b(v), '^': (v) => Math.pow(a(v), b(v)) }[n.o]; }
    if (n.k === 'f') { const f = MATH[n.f], a = n.args.map((q) => C(q, line)); return a.length === 1 ? (v) => f(a[0](v)) : (v) => f(...a.map((q) => q(v))); }
    const fk = flu(n.args[0], line), rest = n.args.slice(1), isAir = fk === 'Air', F = isAir ? air('var') : fluid(fk);
    const ar = rest.map((q) => { const k = ARG[q.n]; if (!k) throw new EqError(q.n ? `“${q.n}” is not a property I can use. Use T, P, h, s, v, u or x.` : `Give each property a name, as in ${n.name}(${fk}, T=T1, P=P1).`, line); if (q.e.k === 'v') roles[q.e.id] ||= k; return [k, C(q.e, line), toSI[k]]; });
    if (n.f in CONST1) { const k = CONST1[n.f]; if (k === 'M') { const m = (isAir ? F.f : F).M * 1e3; return () => m; } if (isAir) throw new EqError('Air is treated as an ideal gas, so it has no saturation or critical point here.', line); if (k === 'Tc') return () => F.Tc - t0; if (k === 'pc') return () => F.pc / ps; if (ar.length !== 1) throw new EqError(`${n.name} needs the fluid and one property.`, line); return k === 'Ts' ? (v) => F.satP(ar[0][2](ar[0][1](v))).T - t0 : (v) => F.satT(ar[0][2](ar[0][1](v))).p / ps; }
    const w = PROP[n.f], names = ar.map((q) => q[0]);
    if (new Set(names).size !== names.length) throw new EqError(`${n.name} was given the same property twice.`, line);
    if (isAir) { if (names.includes('x') || w === 'x') throw new EqError('Air is an ideal gas here, so it has no quality x.', line); const one = ['h', 'u', 'cp', 'cv'].includes(w) ? names.some((q) => 'Thu'.includes(q)) : w === 'T' && names.length === 1 && 'hu'.includes(names[0]); if (names.length !== 2 && !(names.length === 1 && one)) throw new EqError(`${n.name}(Air, …) needs ${['h', 'u', 'cp', 'cv'].includes(w) ? 'the temperature, as in T=T1' : 'two properties, as in T=T1, P=P1'}.`, line); if (names.length === 2 && names.every((q) => 'Thu'.includes(q))) throw new EqError('For an ideal gas, T, h and u all say the same thing. Use pressure, entropy or volume as the second property.', line); }
    else if (names.length !== 2) throw new EqError(`${n.name} needs exactly two properties after the fluid, as in ${n.name}(${fk}, T=T1, P=P1).`, line);
    let lk = NaN, lv = NaN, ls = null;
    const st = (v) => { const g = {}; let a = 0, b = 0; for (let i = 0; i < ar.length; i++) { const q = ar[i][2](ar[i][1](v)); if (!Number.isFinite(q)) return null; g[ar[i][0]] = q; if (i) b = q; else a = q; } if (a === lk && b === lv) return ls; lk = a; lv = b; if (('T' in g && (g.T < 60 || g.T > 6000)) || ('P' in g && (g.P < 1 || g.P > 1e9)) || ('v' in g && g.v <= 0)) return ls = null; try { ls = isAir ? airState(F, g) : realState(F, g); } catch { ls = null; } return ls; };
    const out = { h: (z) => z.h / 1e3, s: (z) => z.s / 1e3, T: (z) => z.T - t0, P: (z) => z.p / ps, v: (z) => z.v ?? 1 / z.rho, d: (z) => 1 / (z.v ?? 1 / z.rho), u: (z) => (isAir ? z.h - F.R * z.T : z.h - z.p * z.v) / 1e3, cp: (z) => (isAir ? F.cp(z.T) : z.cp ?? NaN) / 1e3, cv: (z) => isAir ? (F.cp(z.T) - F.R) / 1e3 : NaN, x: (z) => z.x !== undefined ? z.x : z.T < F.satP(Math.min(z.p, F.pc * 0.99)).T ? -100 : 100 }[w];
    return (v) => { const z = st(v); return z ? out(z) : NaN; };
  };
  const E = eqs.map((e) => { const a = C(e.a, e.line), b = C(e.b, e.line), set = new Set(), walk = (n) => { if (!n) return; if (n.k === 'v' && !n.id.endsWith('$')) set.add(vid(n)); if (n.a) walk(n.a); if (n.b) walk(n.b); if (n.args) n.args.forEach((q, i) => { if (n.k === 'p' && i === 0) return; walk(q.e || q); }); }; walk(e.a); walk(e.b); for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) if (x.k === 'v' && y.k === 'p') roles[x.id] ||= PROP[y.f] || { Ts: 'T', Ps: 'P' }[CONST1[y.f]]; const ft = []; const add = (n, top) => { if (n.k === 'g') return add(n.a, top); if (n.k === 'b' || n.o === '+' || n.o === '-') { if (n.o === '+' || n.o === '-') { if (n.a) add(n.a); if (n.b) add(n.b); return; } } if (!top) ft.push(C(n, e.line)); }; add(e.a, 1); add(e.b, 1); return { ...e, fa: a, fb: b, ft, vs: [...set] }; });
  return { E, vars, ix, roles, units: U, fluids: [...fluids] };
}

/* ---------- solve ---------- */
const letter = { t: 'T', p: 'P', h: 'h', s: 's', v: 'v', x: 'x', u: 'u' };
function starts(v, role, U) {
  const T = (a) => a.map((q) => U.T === 'C' ? q - C0 : q), p = 1e3 / PS[U.P];
  if (/^(eta|epsilon)/i.test(v.n)) return [0.85, 0.6, 0.95, 0.3, 0.1];
  const r = role || (/^(t|p|h|s|v|x|u)(_|\[|\d|$)/i.test(v.n) ? letter[v.n[0].toLowerCase()] : null);
  return { T: T([500, 320, 900, 280, 1400, 2200]), P: [500, 50, 5, 5000, 15000, 100].map((q) => q * p), h: [600, 2800, 250, 1500, 100, 3500], u: [500, 2500, 1500, 200], s: [2, 6.5, 1, 0.5, 4], v: [0.1, 1, 0.01, 0.001, 10], x: [0.5, 0.9, 0.1], cp: [1] }[r] || [1, 0.5, 100, 10, 1000, 0.1, 5000, -1];
}
export function solveText(text, opt = {}) {
  const t0 = performance.now(), Q = parse(text, opt.units); if (opt.set) for (const [n, val] of Object.entries(opt.set)) { const e = Q.eqs.find((q) => q.a.k === 'v' && q.a.id === n); if (e) e.b = { k: 'n', v: val, u: e.b.u }; }
  if (!Q.eqs.length) throw new EqError('Nothing to solve yet. Type an equation, such as P[1] = 100.', 0);
  const M = compile(Q), { E, vars } = M, n = vars.length, m = E.length, ul = (a) => a.map((i) => vars[i].n).join(', ');
  // matching: prefer "x = ..." for its own left-hand side
  const eqOf = Array(n).fill(-1), vOf = Array(m).fill(-1); E.forEach((e, i) => { for (const s of [e.a, e.b]) if (vOf[i] < 0 && s.k === 'v') { const j = M.ix.get(s.id); if (j !== undefined && eqOf[j] < 0) { eqOf[j] = i; vOf[i] = j; } } });
  const aug = (i, seen) => { for (const j of E[i].vs) { if (seen.has(j)) continue; seen.add(j); if (eqOf[j] < 0 || aug(eqOf[j], seen)) { eqOf[j] = i; vOf[i] = j; return true; } } return false; };
  const extra = []; for (let i = 0; i < m; i++) if (vOf[i] < 0 && !aug(i, new Set())) extra.push(i);
  const free = eqOf.map((q, j) => q < 0 ? j : -1).filter((j) => j >= 0);
  if (extra.length || free.length) {
    const once = vars.map((v, j) => [v.n, E.filter((e) => e.vs.includes(j)).length]).filter((q) => q[1] === 1).map((q) => q[0]); let s = m === n ? `There are ${m} equations and ${n} unknowns, but they are not independent.` : `There ${m === 1 ? 'is 1 equation' : `are ${m} equations`} and ${n} unknown${n > 1 ? 's' : ''}: ${m < n ? `${n - m} more equation${n - m > 1 ? 's are' : ' is'} needed.` : `${m - n} too many.`}`;
    if (free.length) s += ` Nothing sets ${ul(free.slice(0, 6))}${free.length > 6 ? ' and others' : ''}.`; if (extra.length) s += ` Line ${E[extra[0]].line} repeats or contradicts what the other lines already say.`;
    if (m < n && once.length) s += ` Check the spelling of variables used only once: ${once.slice(0, 8).join(', ')}.`;
    const alt = vars.find((v) => v.alt); if (alt) s += ` Note that ${alt.n} and ${alt.alt} count as the same variable: capital letters make no difference.`; const err = new EqError(s, extra.length ? E[extra[0]].line : 0); err.count = [m, n]; throw err;
  }
  // blocks, dependencies first
  const idx = Array(m).fill(-1), low = [], on = [], stk = [], blocks = []; let c = 0;
  const scc = (i) => { idx[i] = low[i] = c++; stk.push(i); on[i] = true; for (const j of E[i].vs) { const k = eqOf[j]; if (k === i) continue; if (idx[k] < 0) { scc(k); low[i] = Math.min(low[i], low[k]); } else if (on[k]) low[i] = Math.min(low[i], idx[k]); } if (low[i] === idx[i]) { const b = []; let k; do { k = stk.pop(); on[k] = false; b.push(k); } while (k !== i); blocks.push(b); } };
  for (let i = 0; i < m; i++) if (idx[i] < 0) scc(i);
  const X = new Float64Array(n).fill(NaN), guess = opt.guess || {};
  // each equation is measured against its largest term, so "a - b - c = 0" behaves like "a = b + c"
  const size = (i, a = E[i].fa(X), b = E[i].fb(X)) => { let m = Math.max(1e-3, Math.abs(a), Math.abs(b)); for (const t of E[i].ft) { const q = Math.abs(t(X)); if (q > m) m = q; } return m; };
  const res = (i) => { const a = E[i].fa(X), b = E[i].fb(X); return (a - b) / size(i, a, b); };
  let iters = 0, quick = Infinity;
  for (const b of blocks) {
    const V = b.map((i) => vOf[i]), G = V.map((j) => { const s = starts(vars[j], M.roles[vars[j].id], M.units), g = guess[vars[j].id]; return Number.isFinite(g) ? [g, ...s] : s; }); let ok = false;
    if (b.length === 1) {
      const e = E[b[0]], j = V[0], has = (q) => { let h = false; const w = (z) => { if (!z) return; if (z.k === 'v' && M.ix.get(z.id) === j) h = true; w(z.a); w(z.b); z.args?.forEach((y, k) => { if (!(z.k === 'p' && !k)) w(y.e || y); }); }; w(q); return h; };
      if (e.a.k === 'v' && M.ix.get(e.a.id) === j && !has(e.b)) { X[j] = e.fb(X); ok = Number.isFinite(X[j]); if (!ok) fail(e); } else if (e.b.k === 'v' && M.ix.get(e.b.id) === j && !has(e.a)) { X[j] = e.fa(X); ok = Number.isFinite(X[j]); if (!ok) fail(e); }
    }
    if (!ok) {
      const N = b.length, tries = [G.map((g) => g[0])]; for (let k = 1; k < 7; k++) tries.push(G.map((g) => g[k % g.length])); let sd = 12345; const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (let k = 0; k < (N > 1 ? 60 : 0); k++) tries.push(G.map((g) => g[Math.floor(rn() * g.length)] * (0.6 + 0.8 * rn())));
      const run = (set, any) => { for (const s of set) { late(b); V.forEach((j, q) => { X[j] = s[q]; }); if (newton(b, V) && V.every((j) => Math.abs(X[j]) < 1e10) && (any || phys(V))) return true; } return false; };
      if (N > 1) quick = performance.now() + 120; ok = run(tries.slice(0, N > 1 ? 3 : tries.length)); quick = Infinity; ok = ok || (N > 1 && (tear(b, V) || run(tries.slice(3)))) || run(tries.slice(0, 3), 1);
      if (!ok && N === 1) { const j = V[0], gs = [...new Set(G[0])].sort((a, z) => a - z), pts = []; for (let q = 0; q < gs.length - 1; q++) for (let k = 0; k < 14; k++) pts.push(gs[q] + (gs[q + 1] - gs[q]) * k / 14); let pa = null; for (const x of pts) { X[j] = x; const r = res(b[0]); if (pa && Number.isFinite(r) && r * pa[1] < 0) { const z = bis((y) => { X[j] = y; return res(b[0]); }, pa[0], x); X[j] = z; if (Math.abs(res(b[0])) < 1e-6) { ok = true; break; } } pa = Number.isFinite(r) ? [x, r] : null; } }
      if (!ok) { const er = new EqError(`I could not solve ${b.length > 1 ? `${b.length} equations together` : `line ${E[b[0]].line}`} for ${ul(V)}. Check the equation${b.length > 1 ? `s on lines ${[...new Set(b.map((i) => E[i].line))].sort((x, y) => x - y).join(', ')}` : ''}, or give ${vars[V[0]].n} a starting guess.`, E[b[0]].line); er.partial = true; throw er; }
    }
  }
  function late(b) { if (performance.now() - t0 > (opt.limit || 5000)) { const er = new EqError(`Stopped after ${((opt.limit || 5000) / 1000).toFixed(0)} seconds: ${b.length} equations have to be solved together and no solution was found. Check the values on line ${E[b[0]].line}, or set one more variable to test the rest.`, E[b[0]].line); er.partial = true; throw er; } }
  // a root with a negative efficiency, ratio, volume or absolute pressure is only taken when there is no other
  function phys(V) { return V.every((j) => X[j] >= 0 || !/^(eta|epsilon|cop|r|r_[a-z]+|p|v)(_[a-z0-9]+|\[\d+\]|\d+)?$/i.test(vars[j].n)); }
  // Tearing: guess one variable so that the rest follow one at a time, then search along it for the value that closes the loop.
  function tear(b, V) {
    const N = b.length, plans = []; if (N > 60) return false;
    const inn = b.map((i) => V.map((j) => E[i].vs.includes(j))), expl = (i, j) => { const e = E[i], s = [e.a, e.b].findIndex((q) => q.k === 'v' && M.ix.get(q.id) === j); if (s < 0) return 0; const o = s ? e.a : e.b; let h = false; const w = (z) => { if (!z || h) return; if (z.k === 'v' && M.ix.get(z.id) === j) h = true; w(z.a); w(z.b); z.args?.forEach((y, k) => { if (!(z.k === 'p' && !k)) w(y.e || y); }); }; w(o); return h ? 0 : s + 1; };
    for (let t = 0; t < N; t++) { // which equations become solvable, one unknown at a time
      const known = new Set([t]), left = new Set(b.keys()), steps = []; let go = true, cost = 0;
      while (go && left.size > 1) { go = false; let pick = null; for (const i of left) { const u = []; for (let j = 0; j < N; j++) if (inn[i][j] && !known.has(j)) u.push(j); if (u.length === 1) { const x = expl(b[i], V[u[0]]); if (!pick || (x && !pick.x)) pick = { i, j: u[0], x }; if (x) break; } } if (pick) { go = true; left.delete(pick.i); known.add(pick.j); steps.push(pick); cost += pick.x ? 1 : 6; } }
      if (left.size === 1 && known.size === N) plans.push({ t, r: [...left][0], steps, cost });
    }
    plans.sort((x, y) => x.cost - y.cost);
    for (const P of plans.slice(0, 5)) for (const fine of [3, 9]) {
      const jt = V[P.t], st = [...new Set(starts(vars[jt], M.roles[vars[jt].id], M.units))].sort((x, y) => x - y), warm = {};
      const F = (x) => { late(b); X[jt] = x; for (const q of P.steps) { const i = b[q.i], j = V[q.j]; if (q.x) { X[j] = q.x === 1 ? E[i].fb(X) : E[i].fa(X); if (!Number.isFinite(X[j])) return NaN; continue; } let k = false; for (const g of [...(q.j in warm ? [warm[q.j]] : []), ...starts(vars[j], M.roles[vars[j].id], M.units)]) { X[j] = g; if (newton([i], [j])) { k = true; break; } } if (!k) return NaN; warm[q.j] = X[j]; } return res(b[P.r]); };
      const pts = []; for (let q = 0; q < st.length - 1; q++) for (let k = 0; k < fine; k++) pts.push(st[q] + (st[q + 1] - st[q]) * k / fine); pts.push(st.at(-1)); if (st.at(-1) > 1) pts.push(st.at(-1) * 1.1, st.at(-1) * 1.3); let pa = null;
      for (let x, r, cuts = 0; pts.length;) { x = pts.shift(); r = F(x); if (cuts < 3 && pa && !Number.isFinite(r)) { cuts++; pts.unshift(...[1, 2, 3, 4, 5].map((k) => pa[0] + (x - pa[0]) * k / 6)); continue; } if (pa && Number.isFinite(r) && r * pa[1] <= 0) { let [a, fa] = pa, c = x; for (let k = 0; k < 60; k++) { const m = (a + c) / 2, fm = F(m); if (!Number.isFinite(fm)) break; if (fm * fa <= 0) c = m; else { a = m; fa = fm; } if (Math.abs(c - a) < 1e-9 * Math.abs(c)) break; } if (Math.abs(F((a + c) / 2)) < 1e-5 && newton(b, V) && phys(V)) return true; } pa = Number.isFinite(r) ? [x, r] : null; }
    } return false;
  }
  function fail(e) { const bad = e.vs.map((j) => vars[j]).filter((v, q) => Number.isFinite(X[e.vs[q]])).map((v) => `${v.n} = ${+X[M.ix.get(v.id)].toPrecision(5)}`).join(', '); throw new EqError(`Line ${e.line} has no physical result${bad ? ` with ${bad}` : ''}. Check the values and units (temperature in ${M.units.T === 'C' ? '°C' : 'K'}, pressure in ${M.units.P}).`, e.line); }
  function newton(b, V) {
    const N = b.length, raw = () => b.map((i, q) => (E[i].fa(X) - E[i].fb(X)) / sc[q]); let sc, f, nf; const done = () => nf < (V.some((j) => Math.abs(X[j]) > 1e7) ? 1e-11 : 1e-8); // runaway values only look converged
    const set = () => { sc = b.map((i) => size(i)); f = raw(); nf = Math.hypot(...f); return f.every(Number.isFinite); };
    for (let it = 0; it < 60; it++) {
      iters++; if (performance.now() > quick || !set()) return false; if (nf < 1e-11) return true; const J = b.map(() => Array(N)); for (let q = 0; q < N; q++) { const x = X[V[q]], h = Math.max(Math.abs(x), 1e-2) * 1e-6; X[V[q]] = x + h; let f2 = raw(), hh = h; if (!f2.every(Number.isFinite)) { X[V[q]] = x - h; hh = -h; f2 = raw(); if (!f2.every(Number.isFinite)) { X[V[q]] = x; return false; } } X[V[q]] = x; for (let i = 0; i < N; i++) J[i][q] = (f2[i] - f[i]) / hh; }
      const d = lin(J, f.map((q) => -q)); if (!d) return done(); const x0 = V.map((j) => X[j]); let l = 1, good = false;
      for (let k = 0; k < 22; k++) { late(b); V.forEach((j, q) => { X[j] = x0[q] + l * d[q]; }); const g = raw(), ng = Math.hypot(...g); if (g.every(Number.isFinite) && ng < nf * (1 - 1e-4 * l)) { good = true; if (nf - ng < 1e-14 && ng < 1e-8) return true; break; } l /= 2; }
      if (!good) { V.forEach((j, q) => { X[j] = x0[q]; }); return done(); }
    } set(); return done();
  }
  const un = units(M, E); for (const v of vars) if (v.alt) un.warn.push({ line: E.find((e) => e.vs.includes(M.ix.get(v.id)))?.line || 1, t: `${v.n} and ${v.alt} are the same variable here: capital letters make no difference` }); let worst = 0; for (let i = 0; i < m; i++) worst = Math.max(worst, Math.abs(res(i)));
  const known = new Set(E.filter((e) => e.a.k === 'v' && e.vs.length === 1 && e.b.k !== 'p').map((e) => e.a.id));
  return { vars: vars.map((v, j) => ({ name: v.n, id: v.id, v: X[j], u: un.of[j], given: known.has(v.id) })), get(q) { const j = M.ix.get(q.toLowerCase()); return j === undefined ? undefined : X[j]; }, eqs: E, blocks: blocks.map((b) => b.length), units: M.units, fluids: M.fluids, warn: un.warn, worst, iters, ms: performance.now() - t0 };
}
function lin(A, b) { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; if (!(Math.abs(A[p][i]) > 1e-300)) return null; [A[i], A[p]] = [A[p], A[i]]; for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; if (f) for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; } return x.every(Number.isFinite) ? x : null; }

/* ---------- units: work them out, and warn where they clash ---------- */
function units(M, E) {
  const U = Array(M.vars.length).fill(null), warn = [], NUM = { num: 1 }, pu = (n) => parseUnit(n === 'kPa' ? M.units.P : n), seen = new Set();
  const same = (a, b) => key(a.d) === key(b.d) && Math.abs(a.f / b.f - 1) < 1e-6;
  const un = (n, e, w) => { // returns {f,d}, NUM for a plain number, or null when unknown
    if (n.k === 'g') return un(n.a, e, w); if (n.k === 'n') { if (n.conv) { const a = parseUnit(n.conv[0]), b = parseUnit(n.conv[1]); return { f: b.f / a.f, d: {}, conv: 1 }; } if (n.u) return parseUnit(n.u); if (n.name && /^r#$/i.test(n.name)) return parseUnit('kJ/kmol-K'); return NUM; }
    if (n.k === 'v') return U[M.ix.get(n.id)]; if (n.k === 'u') return un(n.a, e, w);
    if (n.k === 'p') { n.args.slice(1).forEach((q) => { const g = un(q.e, e, w), t = pu(NAMEU[ARG[q.n]]); if (w && g && g !== NUM && t && !same(g, t)) w(`${q.n.toUpperCase()}= should be in ${label(t, M.units)}`); if (q.e.k === 'v') { const j = M.ix.get(q.e.id); U[j] ||= t; } }); return pu(NAMEU[PROP[n.f] || CONST1[n.f]]); }
    if (n.k === 'f') { const a = n.args.map((q) => un(q, e, w)); if (['min', 'max', 'abs', 'round'].includes(n.f)) return a.find((q) => q && q !== NUM) || a[0]; if (n.f === 'sqrt') return a[0] && a[0] !== NUM ? { f: Math.sqrt(a[0].f), d: Object.fromEntries(Object.entries(a[0].d).map(([k, v]) => [k, v / 2])) } : a[0]; if (n.f === 'if') return a[2]; return NUM; }
    const a = un(n.a, e, w), b = un(n.b, e, w);
    if (n.o === '+' || n.o === '-') { if (a && b && a !== NUM && b !== NUM && w && !same(a, b)) w(`${label(a, M.units)} and ${label(b, M.units)} are added or subtracted`); return a && a !== NUM ? a : b && b !== NUM ? b : a && b ? NUM : null; }
    if (n.o === '^') { const c = n.b.k === 'n' ? n.b.v : null; return a === NUM ? NUM : a && c !== null ? { f: a.f ** c, d: Object.fromEntries(Object.entries(a.d).map(([k, v]) => [k, v * c])) } : a && !Object.keys(a.d).length ? a : null; }
    if (!a || !b) return null; if (w && n.o === '/' && M.units.T === 'C' && n.a.k !== 'g' && n.b.k !== 'g' && key(a.d || {}) === 'K1' && key(b.d || {}) === 'K1') w('a temperature ratio needs kelvin, but temperatures here are in °C');
    const A = a === NUM ? { f: 1, d: {} } : a, B = b === NUM ? { f: 1, d: {} } : b; if (a === NUM && b === NUM) return NUM; return n.o === '*' ? { f: A.f * B.f, d: merge(A.d, B.d) } : { f: A.f / B.f, d: merge(A.d, B.d, -1) };
  };
  for (let k = 0; k < 8; k++) for (const e of E) { const a = un(e.a, e), b = un(e.b, e), set = (s, o) => { if (s.k === 'v') { const j = M.ix.get(s.id); if (!U[j] && o && o !== NUM) U[j] = o; } }; set(e.a, b); set(e.b, a); }
  // what inference alone leaves open: h and s next to property calls, then the one unknown factor in a product
  if (M.fluids.length) M.vars.forEach((v, j) => { if (!U[j]) { const m = /^([hs])(_|\[|\d|$)/i.exec(v.n); if (m) U[j] = parseUnit(m[1].toLowerCase() === 'h' ? 'kJ/kg' : 'kJ/kg-K'); } });
  const D1 = (u) => u === NUM ? { f: 1, d: {} } : u, plain = (n) => n && ((n.k === 'n' && n.v !== 1 && n.v !== 2) || plain(n.a) || plain(n.b));
  const push = (n, t, e) => { if (!n || !t || t === NUM) return; if (n.k === 'g') return push(n.a, t, e); if (n.k === 'v') { const j = M.ix.get(n.id); U[j] ||= t; return; } if (n.o === '+' || n.o === '-') { push(n.a, t, e); push(n.b, t, e); return; } if ((n.o === '*' || n.o === '/') && !plain(n)) { const a = D1(un(n.a, e)), b = D1(un(n.b, e)); if (a && !b) push(n.b, n.o === '*' ? { f: t.f / a.f, d: merge(t.d, a.d, -1) } : { f: a.f / t.f, d: merge(a.d, t.d, -1) }, e); if (b && !a) push(n.a, n.o === '*' ? { f: t.f / b.f, d: merge(t.d, b.d, -1) } : { f: t.f * b.f, d: merge(t.d, b.d) }, e); } };
  for (let k = 0; k < 4; k++) for (const e of E) { const a = un(e.a, e), b = un(e.b, e); if (a && !b) push(e.b, a, e); if (b && !a) push(e.a, b, e); }
  const factor = (n) => n && ((n.k === 'n' && !n.conv && [1000, 1e6, 100, 0.001, 60, 3600, 120].includes(n.v)) || factor(n.a) || factor(n.b) || n.args?.some((q) => factor(q.e || q)));
  for (const e of E) { if (seen.has(e.line)) continue; const skip = factor(e.a) || factor(e.b), w = (t) => { if (!seen.has(e.line) && (!skip || t.includes('kelvin'))) { seen.add(e.line); warn.push({ line: e.line, t }); } }, a = un(e.a, e, w), b = un(e.b, e, w); if (a && b && a !== NUM && b !== NUM && !same(a, b)) w(`the left side is in ${label(a, M.units)} and the right side in ${label(b, M.units)}`); }
  return { of: U.map((u) => u ? label(u, M.units) : ''), warn };
}
function label(u, U) {
  if (!u || u.num) return ''; const k = key(u.d); if (!k) return Math.abs(u.f - 1) < 1e-9 ? '' : u.f === 0.01 ? '%' : ''; if (k === 'K1') return U.T === 'C' ? '°C' : 'K';
  if (k === key(UF.kPa[1])) for (const q of ['kPa', 'MPa', 'bar', 'Pa']) if (Math.abs(UF[q][0] / u.f - 1) < 1e-6) return q; if (k === key(UF.kW[1])) for (const q of ['kW', 'MW', 'W']) if (Math.abs(UF[q][0] / u.f - 1) < 1e-6) return q;
  const n = NK.find((q) => q[0] === k); if (!n) return ''; const f = parseUnit(n[1]).f; return Math.abs(f / u.f - 1) < 1e-6 ? n[1].replace('^3', '³').replace('^2', '²').replace('-', '·') : '';
}

/* ---------- textbook notation ---------- */
const GR = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'eta', 'theta', 'lambda', 'mu', 'rho', 'sigma', 'tau', 'phi', 'psi', 'omega'];
export function texName(n) {
  let ix = ''; n = n.replace(/\[(-?\d+)\]$/, (m, i) => { ix = i; return ''; }).replace(/[#$]$/, ''); const p = n.split('_').filter(Boolean); let dot = p[1]?.toLowerCase() === 'dot' ? (p.splice(1, 1), true) : false; let h = p.shift() || n;
  const m = /^([A-Za-z]+)(\d+[A-Za-z]?)$/.exec(h); if (m) { h = m[1]; p.unshift(m[2]); } const dm = /^(DELTA|Delta|D)(T|P|h|s)$/.exec(h), lo = h.toLowerCase();
  let b = dm ? `\\Delta ${dm[2]}` : GR.includes(lo) ? (h[0] === h[0].toUpperCase() && ['delta', 'gamma', 'theta', 'omega', 'sigma'].includes(lo) ? `\\${h[0]}${lo.slice(1)}` : `\\${lo === 'epsilon' ? 'varepsilon' : lo}`) : h.length > 1 ? `\\mathrm{${h}}` : h; if (dot) b = `\\dot{${b}}`;
  const sub = [...p, ...(ix ? [ix] : [])].map((q) => /^\d+[a-z]?$/.test(q) || q.length === 1 ? q : `\\mathrm{${q}}`).join(','); return sub ? `${b}_{${sub}}` : b;
}
const SYM = { enthalpy: 'h', entropy: 's', temperature: 'T', pressure: 'P', volume: 'v', density: '\\rho', intenergy: 'u', quality: 'x', cp: 'c_p', specheat: 'c_p', cv: 'c_v', molarmass: 'M', t_crit: 'T_{cr}', p_crit: 'P_{cr}', t_sat: 'T_{sat}', p_sat: 'P_{sat}' };
export function toTex(n) {
  const br = (q) => { while (q.k === 'g') q = q.a; return q; }, t = toTex;
  if (n.k === 'n') return n.conv ? `\\left|\\tfrac{\\mathrm{${n.conv[1].replace(/\^(\d)/g, '^{$1}').replace('-', '\\cdot ')}}}{\\mathrm{${n.conv[0].replace(/\^(\d)/g, '^{$1}').replace('-', '\\cdot ')}}}\\right|` : n.name ? (/^pi/i.test(n.name) ? '\\pi' : n.name[0]) : String(n.v).replace(/e([+-]?\d+)/, '\\times 10^{$1}') + (n.u ? `\\ \\mathrm{${n.u.replace(/^C$/, '°C').replace(/%/g, '\\%').replace(/°/g, '^\\circ ').replace(/\^(-?\d)/g, '^{$1}').replace(/-(?=[A-Za-z])/g, '\\cdot ')}}` : '');
  if (n.k === 'v') return texName(n.n); if (n.k === 's') return `\\text{${n.v}}`; if (n.k === 'g') return `\\left(${t(n.a)}\\right)`; if (n.k === 'u') return `-${t(n.a)}`;
  if (n.k === 'b') { if (n.o === '/') return `\\frac{${t(br(n.a))}}{${t(br(n.b))}}`; if (n.o === '^') return `{${t(n.a)}}^{${t(br(n.b))}}`; if (n.o === '*') { const b = t(n.b); return `${t(n.a)}${/^[\d-]/.test(b) ? '\\times ' : '\\cdot '}${b}`; } return `${t(n.a)}${n.o}${t(n.b)}`; }
  if (n.k === 'f') return n.f === 'sqrt' ? `\\sqrt{${t(n.args[0])}}` : n.f === 'abs' ? `\\left|${t(n.args[0])}\\right|` : `${{ ln: '\\ln', exp: '\\exp', sin: '\\sin', cos: '\\cos', tan: '\\tan', min: '\\min', max: '\\max' }[n.f] || `\\operatorname{${n.f}}`}\\left(${n.args.map(t).join(',\\,')}\\right)`;
  const a = n.args.map((q, i) => i === 0 ? `\\text{${(q.e.v || q.e.n || '').replace('$', '\\$')}}` : `${q.n === 'x' ? 'x' : /^[tp]$/.test(q.n) ? q.n.toUpperCase() : q.n}{=}${t(q.e)}`); return `${SYM[n.f]}\\left(${a.join(',\\ ')}\\right)`;
}
