import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { CYCLES, solve, defaults, sweep, dome } from '../src/cycles.js'; import { latex, matlab, csvStates, csvStudy } from '../src/export.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-')); let bad = 0, n = 0;
for (const id in CYCLES) for (const v of [0, 1]) { const C = CYCLES[id], p = defaults(id); if (v && id === 'vcr') Object.assign(p, { fluid: 'Ammonia', hold: 'm', sup: 5 }); if (v && id === 'brayton') p.cp = 'cst'; if (v && id === 'rankine') Object.assign(p, { Pb: 15, T3: 420 });
  const sw = C.params.filter((q) => !q.nosweep), key = sw[v].k, par = sw[v], r = solve(id, p), st = { p, key, par, mid: 0, ys: C.plots, curves: (v ? [sw[2].range[0], sw[2].range[1]] : [p[sw[2].k]]).map((z) => ({ name: v ? `${sw[2].label} ${z} ${sw[2].unit}` : '', rows: sweep(id, { ...p, [sw[2].k]: z }, key, ...par.range, 9) })) };
  const t = latex(id, p, r, st, C.dome ? dome(C.dome(p)) : null, { date: '15 December 2026', eos: 'see src/fluids.json' }), f = `${id}${v}`;
  fs.writeFileSync(`${dir}/${f}.tex`, t); fs.writeFileSync(`${dir}/${f}.m`, matlab(id, p, r, st)); const c = csvStates(id, p, r) + csvStudy(id, st); n++;
  if (/undefined|NaN/.test(t + c)) { bad++; console.log('FAIL bad value in', f, (t + c).match(/.{30}(undefined|NaN).{30}/)?.[0]); }
  try { execFileSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', f + '.tex'], { cwd: dir, stdio: 'pipe' }); const log = fs.readFileSync(`${dir}/${f}.log`, 'latin1'), over = (log.match(/Overfull \\hbox \((\d+)/g) || []).filter((s) => +s.match(/\d+/)[0] > 10); console.log(f, 'compiles', over.length ? over : ''); if (over.length) bad++; }
  catch (e) { if (e.code === 'ENOENT') { console.log('pdflatex missing, skipped'); continue; } bad++; console.log('FAIL', f, String(e.stdout).split('\n').filter((l) => /^!|^l\./.test(l)).slice(0, 4)); } }
console.log(`exports: ${n} sets, ${bad} problems`, dir); if (bad) process.exit(1);
