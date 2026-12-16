import { CYCLES, CHECKS, runCheck, solve, defaults, sweep } from '../src/cycles.js';
let n = 0, bad = 0; const ck = (m, ok, ...r) => { n++; if (!ok) { bad++; console.log('FAIL', m, ...r); } };
for (const c of CHECKS) for (const r of runCheck(c)) { ck(c.t + ' ' + r.q, r.ok, r); console.log(' ', c.c.padEnd(9), c.t.padEnd(27), r.q.padEnd(5), 'book', r.ref, 'solver', r.got.toFixed(3)); }
import { steps } from '../src/theory.js';
let seen = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // repeatable
for (const id in CYCLES) { const C = CYCLES[id], d = defaults(id), b = solve(id, d); ck(id + ' baseline ok', !b.err && !b.bad.length, b.bad, b.err?.stack);
  console.log(id.padEnd(9), C.outputs.filter((o) => o.main).map((o) => o.k + '=' + b.out[o.k]?.toFixed(2)).join(' '), b.warn.length ? b.warn : '');
  C.presets.forEach(([n, o]) => { const r = solve(id, { ...d, ...o }); ck(id + ' preset ' + n, !r.bad.length, r.bad); });
  ck(id + ' has text', C.params.every((q) => C.why[q.k]), C.params.filter((q) => !C.why[q.k]).map((q) => q.k)); ck(id + ' outputs exist', C.outputs.every((o) => Number.isFinite(b.out[o.k])), C.outputs.filter((o) => !Number.isFinite(b.out[o.k])).map((o) => o.k)); ck(id + ' main outputs', C.outputs.filter((o) => o.main).length === 4);
  const main = C.params.filter((p) => !p.nosweep), opts = C.options.reduce((a, o) => a.flatMap((x) => o.opts.map(([v]) => ({ ...x, [o.k]: v }))), [{}]);
  for (const o of opts) for (let i = 0; i < (id === 'combined' ? 1500 : 200); i++) { const p = { ...d, ...o }; main.forEach((q) => p[q.k] = q.min + rnd() * (q.max - q.min)); const r = solve(id, p), js = JSON.stringify(p); seen++;
    ck(id + ' no crash', !r.err, r.err?.message, js); if (r.err || r.bad.length) continue;
    const sum = r.split.reduce((a, x) => a + x.v, 0); ck(id + ' energy balance', Math.abs(sum - r.total) < 2e-6 * Math.abs(r.total), sum, r.total, js); ck(id + ' heat split positive', r.split.every((x) => x.v > -1e-6), js);
    const ad = ['comp', 'comp2', 'turb', 'turb2', 'hp', 'lp', 'sturb', 'pump', 'pump2', 'valve', 'v1', 'v2', 'cmp', 'exp', 'diff', 'noz']; ck(id + ' second law', r.procs.filter((q) => ad.includes(q.comp)).every((q) => r.S[q.b].s >= r.S[q.a].s - 1e-5), js);
    ck(id + ' finite paths', r.procs.every((q) => q.pts.length > 1 && q.pts.every((z) => [z.T, z.s, z.h, z.p, z.v].every(Number.isFinite))), js);
    ck(id + ' paths join states', r.procs.every((q) => Math.abs(q.pts[0].T - r.S[q.a].T) < 0.05 && Math.abs(q.pts.at(-1).T - r.S[q.b].T) < 0.05), js);
    if (i < 5) { const t = steps(id, p, r).flatMap((x) => x.tex).join(' '); ck(id + ' equations clean', !/NaN|undefined|null|Infinity/.test(t), t.match(/.{40}(NaN|undefined|null|Infinity)/)?.[0]); }
    if (r.out.carnot && r.out.eta) ck(id + ' below Carnot', r.out.eta <= r.out.carnot + 1e-6, r.out.eta, js);
    if (id === 'combined') ck('hrsg gas hotter than steam', r.tq.steam.every(([q, T]) => { const g = r.tq.gas; let j = 1; while (j < g.length - 1 && g[j][0] < q) j++; const f = (q - g[j - 1][0]) / (g[j][0] - g[j - 1][0]); return g[j - 1][1] + f * (g[j][1] - g[j - 1][1]) > T; }), js);
    if (id === 'flash' || id === 'cascade') ck(id + ' below Carnot COP', r.out.cop < r.out.carnot, js);
    if (id === 'vcr') { const lo = p.Te + p.sup + 273.15, hi = p.Tc - p.sub + 273.15; ck('below Carnot COP', hi <= lo || r.out.cop < lo / (hi - lo), js); ck('says when COP passes the Te-Tc Carnot value', r.out.cop < r.out.carnot || r.warn.some((w) => w.includes('Carnot'))); }
  } }
{ // closed-form checks with constant specific heats
  const g = (id, p) => solve(id, { ...defaults(id), cp: 'cst', ...p }).out, k = 1.4, near = (a, b) => Math.abs(a - b) < 0.02; let r = 10, rc = 2.2, al = 1.7;
  ck('otto formula', near(g('otto', { r }).eta, (1 - r ** (1 - k)) * 100)); ck('diesel formula', near(g('diesel', { r: 20, rc }).eta, (1 - 20 ** (1 - k) * (rc ** k - 1) / (k * (rc - 1))) * 100)); ck('dual formula', near(g('dual', { r, rc, al }).eta, (1 - r ** (1 - k) * (al * rc ** k - 1) / (al - 1 + k * al * (rc - 1))) * 100));
  ck('stirling = Carnot', near(g('stirling', { eps: 100 }).eta, g('stirling', { eps: 100 }).carnot)); ck('ericsson = Carnot', near(g('ericsson', { eps: 100 }).eta, g('ericsson', { eps: 100 }).carnot));
  ck('ideal regenerative formula', near(g('regen', { eps: 100, etaC: 100, etaT: 100, rp: 6, T3: 1300 }).eta, (1 - 300 / 1300 * 6 ** (0.4 / 1.4)) * 100)); ck('air refrigeration formula', Math.abs(g('airref', { etaC: 100, etaT: 100, rp: 5 }).cop - 1 / (5 ** (0.4 / 1.4) - 1)) < 1e-3);
  ck('regen with eps 0 = simple Brayton', near(solve('regen', { ...defaults('regen'), eps: 0, rp: 12 }).out.eta, solve('brayton', defaults('brayton')).out.eta)); }
// trends stated in the app's explanations
const tr = (id, k, o) => { const q = CYCLES[id].params.find((p) => p.k === k); return sweep(id, defaults(id), k, ...q.range, 11).filter((r) => r.ok).map((r) => r.out[o]); };
const up = (a) => a.every((v, i) => !i || v > a[i - 1]), dn = (a) => a.every((v, i) => !i || v < a[i - 1]), peak = (a) => { const i = a.indexOf(Math.max(...a)); return i > 0 && i < a.length - 1; };
ck('brayton wnet peaks in rp', peak(tr('brayton', 'rp', 'wnet'))); ck('T3 up wnet', up(tr('brayton', 'T3', 'wnet'))); ck('T3 bwr down', dn(tr('brayton', 'T3', 'bwr'))); ck('etaC qin up', up(tr('brayton', 'etaC', 'qin'))); ck('etaC eta up', up(tr('brayton', 'etaC', 'eta'))); ck('T1 hurts', dn(tr('brayton', 'T1', 'W')));
ck('Pb eta up', up(tr('rankine', 'Pb', 'eta'))); ck('Pb x4 down', dn(tr('rankine', 'Pb', 'x4'))); ck('T3 x4 up', up(tr('rankine', 'T3', 'x4'))); ck('Pc eta down', dn(tr('rankine', 'Pc', 'eta'))); ck('Pc x4 up', up(tr('rankine', 'Pc', 'x4')));
ck('cc pin eta down', dn(tr('combined', 'pin', 'eta'))); ck('cc pin stack up', up(tr('combined', 'pin', 'qst'))); ck('cc T3 eta up', up(tr('combined', 'T3', 'eta'))); ck('cc Pb qrec down', dn(tr('combined', 'Pb', 'qrec'))); ck('cc Pb etaS up', up(tr('combined', 'Pb', 'etaS')));
ck('cc rp gas share up', up(tr('combined', 'rp', 'shG'))); const R2 = [['otto','r','eta',up],['otto','qin','eta',dn],['otto','qin','mep',up],['otto','T1','mep',dn],['otto','P1','mep',up],['diesel','r','eta',up],['diesel','rc','eta',dn],['diesel','rc','wnet',up],['dual','al','wnet',up],['dual','al','Pmax',up],['dual','rc','eta',dn],['stirling','eps','eta',up],['stirling','r','eta',up],['stirling','TL','eta',dn],['ericsson','rp','eta',up],['regen','rp','eta',peak],['regen','eps','eta',up],['regen','T1','eta',dn],['irr','rp','eta',peak],['irr','eps','eta',up],['jet','V1','eta',up],['jet','V1','F',dn],['jet','T4','F',up],['jet','T1','F',dn],['jet','rp','F',peak],['airref','T1','cop',up],['airref','T3','cop',dn],['airref','rp','qL',up],['airref','rp','cop',peak],['reheat','Pb','eta',up],['reheat','T5','x6',up],['reheat','Prh','x6',(a) => a.at(-1) < a[0] && a.every((v, i) => !i || v <= a[i - 1])],['reheat','Prh','eta',peak],['fwh','Pf','eta',peak],['fwh','T5','y',dn],['cogen','y','util',up],['cogen','y','W',dn],['cogen','Pp','W',dn],['flash','Tm','cop',peak],['flash','Te','cop',up],['cascade','Tm','cop',peak],['cascade','dT','cop',dn]];
for (const [c, k, o, t] of R2) { const a = tr(c, k, o); ck(`${c}: ${o} vs ${k} as explained`, t(a), a.map((v) => +v.toFixed(3)).join(' ')); }
{ const a = tr('combined', 'T1', 'ws'); ck('cc T1 leaves ws alone', Math.max(...a) - Math.min(...a) < 1e-6); ck('cc T1 eta down', dn(tr('combined', 'T1', 'w'))); } ck('cc app T8 down', dn(tr('combined', 'app', 'T8')), tr('combined','app','T8')); ck('cc app y up', up(tr('combined', 'app', 'y')));
ck('vcr Te cop up', up(tr('vcr', 'Te', 'cop'))); ck('vcr Te qL up', up(tr('vcr', 'Te', 'qL'))); ck('vcr Tc cop down', dn(tr('vcr', 'Tc', 'cop'))); ck('vcr sub cop up', up(tr('vcr', 'sub', 'cop')));
const best = (id, o) => { const q = CYCLES[id].params[0]; const a = sweep(id, defaults(id), 'rp', q.min, q.max, 45).filter((r) => r.ok); return a.reduce((m, r) => r.out[o] > m.out[o] ? r : m).x; };
console.log('best rp: brayton wnet', best('brayton', 'wnet'), 'eta', best('brayton', 'eta'), 'combined eta', best('combined', 'eta')); ck('cc best rp below gas turbine best rp', best('combined', 'eta') < best('brayton', 'eta'));
console.log(`cycles: ${n - bad}/${n} checks pass over ${seen} random operating points`);
for (const id in CYCLES) { const d = defaults(id), t = performance.now(); for (let i = 0; i < 30; i++) solve(id, { ...d, T3: (d.T3 || 0) + i * .1, Te: (d.Te || 0) + i * .01 }, i % 2); console.log(id, ((performance.now() - t) / 30).toFixed(2), 'ms/solve'); }
if (bad) process.exit(1);
