import fs from 'node:fs'; import { fluid, air } from '../src/props.js';
const ref = JSON.parse(fs.readFileSync(new URL('./reference.json', import.meta.url)));
let n = 0, bad = 0, worst = 0;
const ck = (name, a, b, tol, scale = Math.abs(b)) => { n++; const e = Math.abs(a - b) / (scale || 1); worst = Math.max(worst, e); if (!(e <= tol)) { bad++; console.log('FAIL', name, a, b, e); } };
for (const r of ref) {
  const f = fluid(r.f), z = f.satT(r.T0).f;
  if (r.kind === 'sat') { const s = f.satT(r.T); ck(r.f + ' psat ' + r.T, s.p, r.p, 1e-4);
    for (const [a, b] of [['hf', s.f.h - z.h], ['hg', s.g.h - z.h]]) ck(`${r.f} ${a} ${r.T}`, b, r[a], 2e-4, 3e5);
    for (const [a, b] of [['sf', s.f.s - z.s], ['sg', s.g.s - z.s]]) ck(`${r.f} ${a} ${r.T}`, b, r[a], 2e-4, 1e3);
    const q = f.satP(r.p); ck('satP', q.T, r.T, 1e-5);
  } else { const s = f.pT(r.p, r.T); ck(`${r.f} rho ${r.p} ${r.T}`, s.rho, r.rho, 2e-4); ck('h', s.h - z.h, r.h, 2e-4, 3e5); ck('s', s.s - z.s, r.s, 2e-4, 1e3); ck('cp', s.cp, r.cp, 1e-3);
    ck('ph T', f.ph(r.p, s.h).T, r.T, 1e-6); ck('ps T', f.ps(r.p, s.s).T, r.T, 1e-6); }
}
const A = air('var'); // published ideal-gas air table values (kJ/kg)
for (const [T, h, s] of [[300, 300.19, 1.70203], [500, 503.02, 2.21952], [800, 821.95, 2.71787], [1000, 1046.04, 2.96770], [1300, 1395.97, 3.27345], [1600, 1757.57, 3.52364]]) { ck('air h ' + T, A.h(T) / 1e3, h, 1.5e-3); ck('air s0 ' + T, A.s0(T) / 1e3, s, 1.5e-3); ck('Th', A.Th(A.h(T)), T, 1e-9); ck('Ts0', A.Ts0(A.s0(T)), T, 1e-9); }
console.log(`properties: ${n - bad}/${n} checks pass, worst relative deviation ${worst.toExponential(1)}`);
let t = performance.now(); const w = fluid('Water'); for (let i = 0; i < 200; i++) w.ps(1e4 + i, w.pT(8e6 + i, 773).s); console.log('ms per pT+ps:', ((performance.now() - t) / 200).toFixed(2));
if (bad) process.exit(1);
