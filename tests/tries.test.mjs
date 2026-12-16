import { CYCLES, defaults, solve } from '../src/cycles.js'; import { TRIES } from '../src/tries.js';
let n = 0, bad = 0;
for (const id in CYCLES) { if ((TRIES[id] || []).length !== 3) { bad++; console.log('FAIL', id, 'needs three'); continue; }
  for (const t of TRIES[id]) { const a = { ...defaults(id), ...t.from }, b = { ...a, ...t.set }, A = solve(id, a), B = solve(id, b); if (A.bad.length || B.bad.length) { bad++; console.log('FAIL', id, t.q, A.bad, B.bad); continue; }
    for (const [k, d] of t.o) { n++; const o = CYCLES[id].outputs.find((q) => q.k === k), x = A.out[k], y = B.out[k], c = y - x, ok = o && (d === '=' ? Math.abs(c) < 1e-6 * Math.max(1, Math.abs(x)) : d === '+' ? c > 0.5 * 10 ** -o.dec : c < -0.5 * 10 ** -o.dec); if (!ok) { bad++; console.log('FAIL', id, '|', t.q, '|', k, x, '->', y, 'expected', d); } }
    for (const k in t.set) { const q = CYCLES[id].params.find((z) => z.k === k); if (q && (t.set[k] < q.min || t.set[k] > q.max)) { bad++; console.log('FAIL range', id, k); } } } }
const e = (rp) => solve('combined', { ...defaults('combined'), rp }).out.eta; console.log('combined eta 12 vs 20:', e(12).toFixed(2), e(20).toFixed(2));
console.log(`try-this experiments: ${n - bad}/${n} claims hold`); if (bad) process.exit(1);
