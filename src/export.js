import { CYCLES, CHECKS, runCheck, FLUID_LABEL } from './cycles.js';
import { steps } from './theory.js';
const num = (v, d = 4) => v === undefined || !Number.isFinite(v) ? '' : String(+v.toFixed(d));
const mainStates = (r) => Object.keys(r.S).filter((k) => !k.endsWith('s'));
const uni = (o) => o.unit ? ` [${o.unit}]` : '';
const q = (s) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
export function fixedList(id, p, skip) {
  const C = CYCLES[id];
  return [...C.options.map((o) => `${o.label}: ${o.opts.find(([v]) => v === p[o.k])[1]}`), ...C.params.filter((x) => x.k !== skip && (!x.when || p[x.when[0]] === x.when[1])).map((x) => `${x.label}: ${num(p[x.k], 3)}${x.unit ? ' ' + x.unit : ''}`)];
}
export function csvStates(id, p, r) {
  const C = CYCLES[id], L = [['CycleForge', C.name + ' cycle'], ['Inputs'], ...fixedList(id, p).map((s) => s.split(': ')), [], ['State', 'T [K]', 'T [C]', 'P [kPa]', 'h [kJ/kg]', 's [kJ/kg-K]', 'v [m3/kg]', 'Quality']];
  for (const k of mainStates(r)) { const s = r.S[k]; L.push([k, num(s.T, 2), num(s.T - 273.15, 2), num(s.p, 3), num(s.h, 3), num(s.s, 5), num(s.v, 6), num(s.x, 4)]); }
  L.push([], ['Result', 'Value', 'Unit'], ...C.outputs.map((o) => [o.label, num(r.out[o.k], 4), o.unit]));
  return '\ufeff' + L.map((a) => a.map((x) => q(String(x))).join(',')).join('\r\n');
}
export function csvStudy(id, st) { // st: {p, key, curves:[{name,rows}], par}
  const C = CYCLES[id], L = [[`${C.name}: ${st.par.label} study`], ['Fixed', ...fixedList(id, st.p, st.key)], []];
  for (const c of st.curves) { if (c.name) L.push([c.name]); L.push([st.par.label + uni(st.par), 'Feasible', ...C.outputs.map((o) => o.label + uni(o))]); for (const w of c.rows) L.push([num(w.x), w.ok ? 'yes' : 'no', ...C.outputs.map((o) => w.ok ? num(w.out[o.k]) : '')]); L.push([]); }
  return '\ufeff' + L.map((a) => a.map((x) => q(String(x))).join(',')).join('\r\n');
}
const ml = (s) => s.replace(/'/g, "''");
export function matlab(id, p, r, st) {
  const C = CYCLES[id], ys = st.ys.map((k) => C.outputs.find((o) => o.k === k)), v = (a) => a.map((x) => Number.isFinite(x) ? +x.toPrecision(7) : 'NaN').join(' ');
  const L = [`%% CycleForge: ${C.name} cycle (${C.sub.toLowerCase()})`, '% States and the parametric study exported from CycleForge. Run it to redraw the four plots.', 'clear; clc; close all', '', '%% Operating point', ...fixedList(id, p).map((s) => '%   ' + s), '', '%% States', ...(id === 'combined' ? ['% Gas states 1 to 5 are listed at their own air datum, steam states 6 to 9 at the steam-table datum.'] : []),
    `state = {${mainStates(r).map((k) => `'${k}'`).join(', ')}};`];
  for (const [k, u, d] of [['T', 'K', 1], ['p', 'kPa', 1], ['h', 'kJ/kg', 1], ...(C.shift ? [] : [['s', 'kJ/kg-K', 1]])]) L.push(`${k.toUpperCase()} = [${v(mainStates(r).map((s) => r.S[s][k]))}];  % ${u}`);
  if (id !== 'combined') L.push("disp(table(state', T', P', H', S', 'VariableNames', {'State','T_K','P_kPa','h_kJkg','s_kJkgK'}))"); else L.push("disp(table(state', T', P', H', 'VariableNames', {'State','T_K','P_kPa','h_kJkg'}))");
  const hh = (k) => `H(strcmp(state,'${k}'))`;
  if (['brayton', 'rankine', 'vcr', 'combined'].includes(id)) L.push('', '%% Hand check from the state enthalpies');
  if (id === 'brayton' || id === 'rankine') L.push(`w_net = (${hh(3)}-${hh(4)}) - (${hh(2)}-${hh(1)});`, `q_in = ${hh(3)}-${hh(2)};`, "fprintf('Net work %.1f kJ/kg, efficiency %.2f %%\\n', w_net, 100*w_net/q_in)");
  if (id === 'vcr') L.push(`COP = (${hh(1)}-${hh(4)})/(${hh(2)}-${hh(1)});`, "fprintf('COP = %.3f\\n', COP)");
  if (id === 'combined') L.push(`y = (${hh(4)}-${hh(5)})/(${hh(8)}-${hh(7)});  % kg steam per kg air`, `w = (${hh(3)}-${hh(4)}) - (${hh(2)}-${hh(1)}) + y*((${hh(8)}-${hh(9)}) - (${hh(7)}-${hh(6)}));`, `fprintf('Overall efficiency %.2f %%\\n', 100*w/(${hh(3)}-${hh(2)}))`);
  L.push('', `%% Parametric study: ${st.par.label}`, `x = [${v(st.curves[0].rows.map((w) => w.x))}];`);
  st.curves.forEach((c, i) => ys.forEach((o) => L.push(`${o.k}_${i + 1} = [${v(c.rows.map((w) => w.ok ? w.out[o.k] : NaN))}];`)));
  L.push('', "figure('Color','w','Position',[80 80 1000 720])");
  ys.forEach((o, j) => { L.push(`subplot(2,2,${j + 1}); hold on; box on; grid on`); st.curves.forEach((c, i) => L.push(`plot(x, ${o.k}_${i + 1}, '-o', 'LineWidth', 1.6, 'MarkerSize', 4)`)); L.push(`xlabel('${ml(st.par.label + uni(st.par))}'); ylabel('${ml(o.label + uni(o))}')`); if (st.curves.length > 1 && j === 0) L.push(`legend({${st.curves.map((c) => `'${ml(c.name)}'`).join(', ')}}, 'Location', 'best')`); });
  return L.join('\n').replace(/[₀-₉]/g, (m) => m.charCodeAt(0) - 0x2080).replace(/ε/g, 'e').replace(/·/g, '*') + '\n';
}
/* ---------- LaTeX report: one .tex file, figures drawn by pgfplots, compiles on Overleaf ---------- */
const tx = (s) => String(s).replace(/([&%$#_{}])/g, '\\$1').replace(/°C/g, '\\textdegree{}C').replace(/[\u00a0]/g, '~').replace(/[\u2009\u202f]/g, '\\,').replace(/–/g, '--').replace(/’/g, "'").replace(/ₚ/g, '\\textsubscript{p}').replace(/꜀/g, '\\textsubscript{c}').replace(/ₜ/g, '\\textsubscript{t}').replace(/η/g, '$\\eta$').replace(/ε/g, '$\\varepsilon$').replace(/·/g, '$\\cdot$').replace(/−/g, '$-$').replace(/([₀-₉])/g, (m) => `\\textsubscript{${m.charCodeAt(0) - 0x2080}}`).replace(/Ç/g, '\\c{C}');
const tu = (u) => tx(u).replace('kg/s', 'kg/s');
const RGB = { wi: '163,40,140', qi: '210,80,15', wo: '11,143,116', qo: '36,89,176', th: '122,110,98' };
export function latex(id, p, r, st, dome, info) {
  const C = CYCLES[id], cv = (T) => C.tUnit === 'C' ? T - 273.15 : T, tl = C.tUnit === 'C' ? '\\textdegree{}C' : 'K';
  const pts = (a) => a.map((z) => `(${z.s.toFixed(4)},${cv(z.T).toFixed(2)})`).join(' '), ys = st.ys.map((k) => C.outputs.find((o) => o.k === k)), sub = mainStates(r);
  const cols = ['0,114,189', '217,83,25', '119,172,48'];
  return `% CycleForge engineering report. Compile with pdfLaTeX (works on Overleaf as a single file).
\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=24mm]{geometry}\\usepackage[T1]{fontenc}\\usepackage[utf8]{inputenc}\\usepackage{textcomp,lmodern,amsmath,array,booktabs,xcolor,pgfplots,enumitem,caption}
\\pgfplotsset{compat=1.16,every axis/.append style={tick label style={font=\\footnotesize},label style={font=\\small},grid=major,grid style={black!10}}}
\\captionsetup{font=small,labelfont=bf}\\setlist{itemsep=1pt,topsep=3pt}
${Object.entries(RGB).map(([k, v]) => `\\definecolor{p${k}}{RGB}{${v}}`).join('')}${cols.map((v, i) => `\\definecolor{c${i}}{RGB}{${v}}`).join('')}
\\title{${tx(C.name)} cycle: ${tx(C.sub.toLowerCase())}\\\\\\large Simulation and parametric study}
\\author{}\\date{Generated with CycleForge, ${info.date}}
\\begin{document}\\maketitle
\\section{Operating point}
\\begin{center}\\begin{tabular}{ll}\\toprule Input & Value\\\\\\midrule
${fixedList(id, p).map((s) => { const [a, b] = s.split(': '); return `${tx(a)} & ${tx(b)}\\\\`; }).join('\n')}
\\bottomrule\\end{tabular}\\end{center}
\\section{Assumptions}
\\begin{itemize}
${C.assume.map((a) => '\\item ' + tx(a) + '.').join('\n')}
\\end{itemize}
\\section{State properties}
${C.shift ? 'States 1 to 5 are air, states 6 to 9 are water. Entropy is left out because the two fluids use different datums.\n' : ''}\\begin{center}\\begin{tabular}{l${C.shift ? 'rrrr' : 'rrrrr'}}\\toprule State & $T$ (${tl}) & $P$ (kPa) & $h$ (kJ/kg) & ${C.shift ? '' : '$s$ (kJ/kg$\\cdot$K) & '}Quality\\\\\\midrule
${sub.map((k) => { const s = r.S[k]; return `${k} & ${cv(s.T).toFixed(1)} & ${s.p.toFixed(1)} & ${s.h.toFixed(2)} & ${C.shift ? '' : s.s.toFixed(4) + ' & '}${s.x === undefined ? '--' : s.x.toFixed(3)}\\\\`; }).join('\n')}
\\bottomrule\\end{tabular}\\end{center}
\\begin{figure}[h]\\centering\\begin{tikzpicture}\\begin{axis}[width=0.86\\linewidth,height=80mm,xlabel={${C.shift ? 'Entropy per kg of steam, gas datum shifted (kJ/K)' : '$s$ (kJ/kg$\\cdot$K)'}},ylabel={$T$ (${tl})},legend pos=north west,legend style={font=\\footnotesize}]
${dome ? `\\addplot[black!45,thin,forget plot] coordinates {${pts(dome)}};\n` : ''}${r.procs.map((q) => `\\addplot[p${q.type},very thick${q.type === 'th' ? ',dashed' : ''},forget plot] coordinates {${pts(q.pts)}};`).join('\n')}
${sub.map((k) => `\\node[circle,fill=white,draw=black,inner sep=1.2pt,font=\\scriptsize] at (axis cs:${r.S[k].s.toFixed(4)},${cv(r.S[k].T).toFixed(2)}) {${k}};`).join('\n')}
\\end{axis}\\end{tikzpicture}\\caption{$T$--$s$ diagram. Purple: work in. Orange: heat in. Green: work out. Blue: heat out.}\\end{figure}
\\section{Worked solution}
${steps(id, p, r).map((s) => `\\subsection*{${tx(s.t)}}\n${s.x ? tx(s.x) + '\n' : ''}\\begin{gather*}\n${s.tex.join('\\\\\n')}\n\\end{gather*}`).join('\n')}
\\section{Results}
\\begin{center}\\begin{tabular}{lrl}\\toprule Quantity & Value & Unit\\\\\\midrule
${C.outputs.map((o) => `${tx(o.label)} & ${r.out[o.k].toFixed(o.dec)} & ${tu(o.unit)}\\\\`).join('\n')}
\\bottomrule\\end{tabular}\\end{center}
${r.warn.length ? `\\textbf{Design checks.} ${r.warn.map(tx).join(' ')}\n` : '\\textbf{Design checks.} No limits exceeded at this operating point.\n'}
\\section{Parametric study: ${tx(st.par.label.toLowerCase())}}
All other inputs stay at the operating point above. ${tx(C.why[st.key])}
\\begin{figure}[h!]\\centering
${ys.map((o, j) => `\\begin{tikzpicture}\\begin{axis}[width=0.49\\linewidth,height=58mm,xlabel={${tx(st.par.label)}${st.par.unit ? ` (${tu(st.par.unit)})` : ''}},ylabel={${tx(o.label)}${o.unit ? ` (${tu(o.unit)})` : ''}},unbounded coords=jump${st.curves.length > 1 && j === 0 ? ',legend pos=south east,legend style={font=\\tiny}' : ''}]
${st.curves.map((c, i) => `\\addplot[c${i},thick,mark=*,mark size=1.2pt] coordinates {${c.rows.map((w) => `(${+w.x.toFixed(4)},${w.ok ? +w.out[o.k].toFixed(5) : 'nan'})`).join(' ')}};${st.curves.length > 1 && j === 0 ? `\\addlegendentry{${tx(c.name)}}` : ''}`).join('\n')}
\\end{axis}\\end{tikzpicture}${j % 2 ? '\n\n' : '\\hfill'}`).join('\n')}
\\caption{Effect of ${tx(st.par.label.toLowerCase())} on cycle performance.}\\end{figure}
\\begin{center}\\footnotesize\\begin{tabular}{*{${ys.length + 1}}{>{\\raggedleft\\arraybackslash}p{24mm}}}\\toprule ${tx(st.par.label)} & ${ys.map((o) => tx(o.label)).join(' & ')}\\\\\\midrule
${st.curves[st.mid].rows.map((w) => `${num(w.x, 2)} & ${ys.map((o) => w.ok ? w.out[o.k].toFixed(o.dec) : '--').join(' & ')}\\\\`).join('\n')}
\\bottomrule\\end{tabular}\\end{center}
${CHECKS.some((k) => k.c === id) ? `\\section{Model validation}
The solver was run on worked examples from \\c{C}engel and Boles, \\emph{Thermodynamics: An Engineering Approach}.
\\begin{center}\\begin{tabular}{>{\\raggedright\\arraybackslash}p{62mm}>{\\raggedright\\arraybackslash}p{42mm}rr}\\toprule Case & Quantity & Textbook & CycleForge\\\\\\midrule
${CHECKS.filter((k) => k.c === id).flatMap((k) => runCheck(k).map((z) => { const o = C.outputs.find((y) => y.k === z.q); return `${tx(k.t)} (${tx(k.d)}) & ${tx(o.label)}${o.unit ? ` (${tu(o.unit)})` : ''} & ${z.ref.toFixed(String(z.ref).split('.')[1]?.length || 1)} & ${z.got.toFixed(String(z.ref).split('.')[1]?.length || 1)}\\\\`; })).join('\n')}
\\bottomrule\\end{tabular}\\end{center}
` : '\\section{Model validation}\nWith a perfect regenerator the solver returns the Carnot efficiency, as theory requires.\n'}Fluid properties come from the published reference equations of state (${tx({ gas: 'air: Lemmon et al. 2000, ideal-gas part', steam: 'water: IAPWS-95', two: 'air: Lemmon et al. 2000, ideal-gas part; water: IAPWS-95', ref: FLUID_LABEL(p.fluid) + ': ' + info.eos }[C.grp])}).
\\end{document}
`;
}
