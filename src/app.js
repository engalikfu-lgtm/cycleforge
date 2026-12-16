import { CYCLES, GROUPS, CHECKS, runCheck, defaults, solve, sweep, dome, FLUID_LABEL } from './cycles.js';
import { steps } from './theory.js';
import { axes, nice, S as E, fmt } from './plot.js';
import { schematic, sprite, PLANS } from './schem.js';
import MACH from './machines.json' with { type: 'json' };
import { csvStates, csvStudy, matlab, latex, fixedList } from './export.js';
import { zip } from './zip.js';
import { TRIES } from './tries.js';
import { paintHalftones } from './halftone.js';
import { initViews } from './views.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const LS = { get(k) { try { return localStorage.getItem('cf.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('cf.' + k, v); } catch { /* private mode */ } } };
const tex = (s, d) => { if (window.katex) try { return window.katex.renderToString(s, { displayMode: !!d, throwOnError: false }); } catch { /* fall through */ } return `<span class="note">${s.replace(/\\(dot|mathrm|Delta|eta)/g, (m, a) => a === 'eta' ? 'η' : a === 'Delta' ? 'Δ' : '').replace(/[\\{}]/g, '')}</span>`; };
const ids = Object.keys(CYCLES), eos = { R134a: 'Tillner-Roth and Baehr 1994', R1234yf: 'Lemmon and Akasaka 2022', R290: 'Lemmon, McLinden and Wagner 2009', R600a: 'Bücker and Wagner 2006', Ammonia: 'Gao et al. 2023' };
const st = { cyc: 'brayton', view: 'cycle', tab: 'p1', par: {}, ref: {}, study: {}, play: !matchMedia('(prefers-reduced-motion:reduce)').matches, focus: null, side: 'results', ptab: 'in', trend: {}, speed: 1, tried: {} };
try { const s = JSON.parse(LS.get('state') || 'null'); if (s) { if (ids.includes(s.cyc)) st.cyc = s.cyc; for (const id of ids) if (s.par?.[id]) { const d = defaults(id); for (const k in d) if (typeof s.par[id][k] === typeof d[k] && s.par[id][k] !== null) d[k] = s.par[id][k]; st.par[id] = d; } } } catch { /* start fresh */ }
for (const id of ids) { const C = CYCLES[id]; st.par[id] ||= defaults(id); st.ref[id] = { p: defaults(id), name: 'baseline' }; const q = C.params[0]; st.study[id] = { key: q.k, from: q.range[0], to: q.range[1], n: 11, fam: '', ys: [...C.plots] }; }
const save = () => LS.set('state', JSON.stringify({ cyc: st.cyc, par: st.par }));
const C = () => CYCLES[st.cyc], P = () => st.par[st.cyc];
const undo = []; let undoT = 0;
const mark = (tag) => { const now = Date.now(), l = undo.at(-1); if (l && l.tag === tag && now - undoT < 900) { undoT = now; return; } undoT = now; undo.push({ tag, cyc: st.cyc, p: { ...P() } }); if (undo.length > 80) undo.shift(); $('#bUndo').disabled = false; };
let R = null, good = {}, sch = null, map = [null, null], domes = {};
const getDome = (k) => domes[k] ||= dome(k);
const domeKey = () => C().dome ? C().dome(P()) : null, isRef = () => C().grp === 'ref';
const cvT = (T) => C().tUnit === 'C' ? T - 273.15 : T, uT = () => C().tUnit === 'C' ? '°C' : 'K';
const val = (o, v) => Number.isFinite(v) ? v.toFixed(o.dec).replace('-', '−') : '–';
const typeName = { wi: 'Work in', qi: 'Heat in', wo: 'Work out', qo: 'Heat out', th: 'Throttling' };

/* ---------- parameters ---------- */
function buildParams() {
  const c = C(), p = P(), box = $('#pin'); box.replaceChildren();
  for (const o of c.options) {
    if (o.opts.length > 2) { const d = el(`<label class="sel"><span>${o.label}</span><select id="o-${o.k}">${o.opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`), s = $('select', d); s.value = p[o.k]; s.onchange = () => { mark('o' + o.k); P()[o.k] = s.value; run(); }; box.append(d); }
    else { const d = el(`<div class="sel" style="flex-wrap:wrap"><span>${o.label}</span><div class="seg" role="group" aria-label="${o.label}">${o.opts.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === p[o.k]}">${t}</button>`).join('')}</div></div>`); d.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; mark('o' + o.k); P()[o.k] = b.dataset.v; if (o.k === 'hold') { const r = solve(st.cyc, { ...P(), hold: b.dataset.v === 'm' ? 'Q' : 'm' }); if (!r.bad.length) { if (b.dataset.v === 'm') P().mr = clamp('mr', r.out.m / 1e3); else P().QL = clamp('QL', r.out.QL); } } buildParams(); run(); }; box.append(d); }
  }
  const adv = el('<details><summary>More inputs</summary></details>'); adv.open = LS.get('adv') === '1'; adv.ontoggle = () => LS.set('adv', adv.open ? '1' : '0');
  for (const q of c.params) {
    if (q.when && p[q.when[0]] !== q.when[1]) continue;
    const pc = (v) => ((v - q.min) / (q.max - q.min)).toFixed(4), dec = (String(q.step).split('.')[1] || '').length;
    const d = el(`<div class="par"><div class="r"><label for="n-${q.k}">${q.label}${tex(q.sym)}</label><div class="num"><input id="n-${q.k}" type="number" inputmode="decimal" min="${q.min}" max="${q.max}" step="${q.step}"><span>${q.unit}</span></div></div><div class="sld" style="--a:${pc(q.range[0])};--b:${pc(q.range[1])}"><input type="range" id="r-${q.k}" aria-label="${q.label}" min="${q.min}" max="${q.max}" step="${q.step}"><i></i></div></div>`);
    const [n, r] = [$('.num input', d), $('input[type=range]', d)]; const fill = () => r.style.setProperty('--v', pc(Math.min(q.max, Math.max(q.min, P()[q.k])))); n.value = +p[q.k].toFixed(dec + 1); r.value = p[q.k]; fill();
    r.oninput = () => { mark(q.k); P()[q.k] = +r.value; n.value = r.value; fill(); moved(q); run(); };
    n.onchange = () => { const v = parseFloat(n.value); if (Number.isFinite(v)) { mark(q.k); P()[q.k] = Math.min(q.max, Math.max(q.min, v)); } n.value = P()[q.k]; r.value = P()[q.k]; fill(); moved(q); run(); };
    (q.adv ? adv : box).append(d);
  }
  if (adv.children.length > 1) box.append(adv);
  box.append(el('<p class="note" style="padding-top:9px">The dots under a slider mark the range used in Study and Map.</p>')); buildTries();
}
const moved = (q) => { if (!q.nosweep && q.k !== 'm' && st.trend[st.cyc] !== q.k) { st.trend[st.cyc] = q.k; } };
function buildTries() {
  const c = C(), box = $('#ptry'), on = st.tried[st.cyc]; box.innerHTML = '<p class="lbl">Predict, then run it</p><p class="note">Make a guess first. Each one starts fresh and changes only what it says.</p>';
  TRIES[st.cyc].forEach((t, i) => { const d = el(`<div class="try${on === i ? ' on' : ''}"><p>${t.q}</p></div>`);
    if (on === i) { const a = solve(st.cyc, { ...defaults(st.cyc), ...(t.from || {}) }).out, b = solve(st.cyc, { ...defaults(st.cyc), ...(t.from || {}), ...t.set }).out; d.append(el(`<div class="ans"><b>${t.o.map(([k]) => { const o = c.outputs.find((z) => z.k === k); return `${o.label}: ${val(o, a[k])} → ${val(o, b[k])}${o.unit ? (o.unit === '%' ? '%' : ' ' + o.unit) : ''}`; }).join('<br>')}</b>${t.a}</div>`)); }
    const g = el(`<button class="btn s">${on === i ? 'Run it again' : 'Run it'}</button>`); g.onclick = () => { mark('try' + i + Date.now()); const from = { ...defaults(st.cyc), ...(t.from || {}) }; st.ref[st.cyc] = { p: from, name: t.from ? 'starting point' : 'baseline' }; st.par[st.cyc] = { ...from, ...t.set }; const k = Object.keys(t.set).find((z) => parOf(z) && !parOf(z).nosweep); if (k) st.trend[st.cyc] = k; st.tried[st.cyc] = i; buildParams(); refresh(); }; d.append(g); box.append(d); });
  const pre = el('<div class="pre" role="group" aria-label="Example machines"></div>'), opts = () => Object.fromEntries(c.options.map((o) => [o.k, P()[o.k]]));
  c.presets.forEach(([n, o]) => { const b = el(`<button class="btn s">${n}</button>`); b.onclick = () => { mark('preset' + n); delete st.tried[st.cyc]; st.par[st.cyc] = { ...defaults(st.cyc), ...opts(), ...o }; buildParams(); run(); }; pre.append(b); });
  box.append(el('<p class="lbl" style="margin-top:16px">Load an example</p>'), pre);
}
const clamp = (k, v) => { const q = C().params.find((x) => x.k === k); return Math.min(q.max, Math.max(q.min, +v.toPrecision(3))); };

/* ---------- solving and drawing ---------- */
let raf = 0; const run = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; refresh(); }); };
function refresh(quiet) {
  R = solve(st.cyc, P()); if (!R.bad.length) good[st.cyc] = R; save(); if (quiet) return;
  if (st.view === 'map') V.drawMap(); if (st.view === 'compare') V.drawCompare(); if (st.view === 'solver') V.buildSolver(), V.runSolver();
  if (st.view === 'cycle') drawCycle(); if (st.view === 'study') { clearTimeout(drawStudy.t); drawStudy.t = setTimeout(drawStudy, 30); } if (st.view === 'theory') drawTheory();
}
const shown = () => R.bad.length ? good[st.cyc] || solve(st.cyc, defaults(st.cyc)) : R;
const refR = () => { const f = st.ref[st.cyc]; const k = JSON.stringify(f.p); if (f.k !== k) { f.k = k; f.r = solve(st.cyc, f.p); } return f.r; };
const same = () => JSON.stringify(st.ref[st.cyc].p) === JSON.stringify(P());
function drawCycle() {
  const c = C(), bad = R.bad.length > 0, r = shown(), m = $('#msg'), list = bad ? R.bad : R.warn;
  m.hidden = !list.length; m.className = bad ? 'bad' : ''; m.replaceChildren(...list.map((t) => { const p = document.createElement('p'); p.textContent = t; return p; }));
  $$('.pane .dg').forEach((s) => s.classList.toggle('faded', bad));
  const sv = $('#sch'), sm = sv.clientWidth < 560 && sv.clientWidth > 0, eng = sv.classList.contains('eng'), b0 = sch.vb ||= sv.getAttribute('viewBox').split(' ').map(Number); if (!eng) { const k = sm ? Math.min((sv.clientWidth - 44) / b0[2], (sv.clientHeight - 24) / b0[3]) : 1, px = sm ? 22 / k : 0, py = sm ? 12 / k : 0; sv.setAttribute('viewBox', `${b0[0] - px} ${b0[1] - py} ${b0[2] + 2 * px} ${b0[3] + 2 * py}`); } const vb = sv.viewBox.baseVal, sc = Math.min(sv.clientWidth / vb.width, sv.clientHeight / vb.height) || 1, roomy = sc > 1.08 || (sv.classList.contains('eng') && !sm); sch.size(sc); sv.classList.toggle('sm', sm); sv.classList.toggle('xs', sm && ['cascade', 'combined', 'flash', 'cogen', 'irr', 'fwh', 'reheat', 'jet', 'regen'].includes(st.cyc));
  sch.update(r, (z) => !roomy ? `${cvT(z.T).toFixed(0)} ${uT()}` : `${cvT(z.T).toFixed(0)} ${uT()}, ${z.p >= 1000 ? (z.p / 1e3).toFixed(z.p >= 1e4 ? 0 : 1) + ' MPa' : z.p.toFixed(0) + ' kPa'}`);
  drawTS(r); drawSecond(r); kpis(bad); results(bad); statesTab(bad); inspector();
}
const refName = () => st.ref[st.cyc].name;
function delta(o, bad) { if (bad || same()) return ''; const d = R.out[o.k] - refR().out[o.k]; if (!Number.isFinite(d) || Math.abs(d) < 0.5 * 10 ** -o.dec) return '±0'; return (d > 0 ? '+' : '−') + Math.abs(d).toFixed(o.dec); }
// little trend lines: how each headline number moves with one input
const tr = { key: '', rows: null, t: 0 };
const trendKey = () => st.trend[st.cyc] ||= st.study[st.cyc].key;
function trend() {
  const k = trendKey(), q = parOf(k), p = { ...P() }; delete p[k]; const key = st.cyc + k + JSON.stringify(p); if (tr.key === key) return tr.rows; clearTimeout(tr.t);
  tr.t = setTimeout(() => { const n = 25, rows = []; let i = 0; const go = () => { const t = performance.now(); while (i < n && performance.now() - t < 14) { const x = q.range[0] + (q.range[1] - q.range[0]) * i / (n - 1), r = solve(st.cyc, { ...P(), [k]: x }, true); rows.push({ x, o: r.bad.length ? null : r.out }); i++; } if (i < n) { tr.t = setTimeout(go, 0); return; } tr.key = key; tr.rows = rows; tr.q = q; tr.cyc = st.cyc; kpis(R.bad.length > 0); }; go(); }, 50);
  return tr.cyc === st.cyc && tr.q === q ? tr.rows : null;
}
function spark(o, rows) {
  const ok = rows.filter((w) => w.o), v = ok.map((w) => w.o[o.k]); if (ok.length < 3) return ''; const lo = Math.min(...v), hi = Math.max(...v), flat = hi - lo < 2 * 10 ** -o.dec, [a, b] = tr.q.range, X = (x) => 4 + (x - a) / (b - a) * 92, Y = (y) => flat ? 12 : 21 - (y - lo) / (hi - lo) * 18; let d = '', pen = 0; for (const w of rows) { if (!w.o) { pen = 0; continue; } d += `${pen ? 'L' : 'M'}${X(w.x).toFixed(1)} ${Y(w.o[o.k]).toFixed(1)}`; pen = 1; }
  const x = P()[tr.q.k], y = R.out[o.k]; return `<svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="spk" vector-effect="non-scaling-stroke" d="${d}"/></svg>${R.bad.length || x < a || x > b ? '' : `<i class="dt" style="left:${X(x).toFixed(1)}%;top:${Math.max(1, Math.min(23, Y(y))).toFixed(1)}px"></i>`}`;
}
function kpis(bad) {
  const rows = trend(), s = $('#trk'), can = C().params.filter((q) => !q.nosweep && q.k !== 'm' && !(q.when && P()[q.when[0]] !== q.when[1])); if (s.dataset.c !== st.cyc + can.length) { s.dataset.c = st.cyc + can.length; s.innerHTML = can.map((q) => `<option value="${q.k}">${q.label.toLowerCase()}</option>`).join(''); } s.value = trendKey();
  $('#kpi').innerHTML = C().outputs.filter((o) => o.main).map((o) => { const v = R.out[o.k], d = delta(o, bad); return `<div class="${!bad && o.limit && v < o.limit ? 'lim' : ''}"><span>${o.label}</span><b>${bad ? '–' : val(o, v)}<i>${o.unit}</i></b><small><em>${o.unit}</em><b>${d || '&nbsp;'}</b></small><div class="sp">${rows ? spark(o, rows) : ''}</div></div>`; }).join('');
}
$('#trk').onchange = (e) => { st.trend[st.cyc] = e.target.value; kpis(R.bad.length > 0); };
function results(bad) {
  const box = $('#results .in'), c = C(), f = st.ref[st.cyc], r = R, tot = bad ? 1 : r.total;
  const title = bad || r.split[0].type !== 'qi' ? 'Where the heat input goes' : 'Where the rejected heat comes from';
  box.innerHTML = `<div id="refrow"><span>${same() ? `At the ${refName()}. Changes will show against it.` : `Changes are against the ${refName()}, drawn dotted.`}</span></div>` + (bad ? '' : `<div id="split"><h3>${title}</h3><div class="bar">${r.split.map((x) => `<i class="f-${x.type}" style="flex:${Math.max(x.v, 0)}"></i>`).join('')}</div><ul>${r.split.map((x) => `<li><i class="f-${x.type}"></i>${x.label}<b>${(x.v / tot * 100).toFixed(1)}%</b></li>`).join('')}</ul></div>`)
    + `<table class="res${same() ? ' nod' : ''}"><tbody>${c.outputs.map((o) => `<tr><td>${o.label}</td><td>${bad ? '–' : val(o, r.out[o.k])}</td><td>${o.unit}</td><td>${delta(o, bad)}</td></tr>`).join('')}</tbody></table>`;
  const row = $('#refrow'), pin = el('<button class="btn">Pin as reference</button>'); pin.disabled = bad || same(); pin.onclick = () => { st.ref[st.cyc] = { p: { ...P() }, name: 'pinned point' }; refresh(); toast('Pinned. Move a slider to compare.'); }; row.append(pin);
  if (f.name !== 'baseline') { const b = el('<button class="btn">Use baseline</button>'); b.onclick = () => { st.ref[st.cyc] = { p: defaults(st.cyc), name: 'baseline' }; refresh(); }; row.append(b); }
}
function statesTab(bad) {
  const r = shown(), g = C().shift, ks = Object.keys(r.S); $('#states .in').innerHTML = `${bad ? '<p class="note">Last point that could run.</p>' : ''}<div class="scroll"><table class="tab"><thead><tr><th></th><th>T<br>[${uT()}]</th><th>P<br>[kPa]</th><th>h<br>[kJ/kg]</th>${g ? '' : '<th>s<br>[kJ/kg·K]</th>'}${ks.some((k) => r.S[k].x !== undefined) ? '<th>x</th>' : ''}</tr></thead><tbody>${ks.map((k) => { const z = r.S[k]; return `<tr data-k="${k}"><td><b>${k}</b></td><td>${cvT(z.T).toFixed(1)}</td><td>${fmt(+z.p.toPrecision(5))}</td><td>${z.h.toFixed(1)}</td>${g ? '' : `<td>${z.s.toFixed(3)}</td>`}${ks.some((q) => r.S[q].x !== undefined) ? `<td>${z.x === undefined ? '' : z.x.toFixed(3)}</td>` : ''}</tr>`; }).join('')}</tbody></table></div><p class="note" style="margin-top:8px">Tap a row to stop the marker at that state. States ending in s are ideal exits.</p>`;
}
$('#states').onclick = (e) => { const k = e.target.closest('tr[data-k]')?.dataset.k, i = k ? shown().procs.findIndex((q) => q.a === k) : -1; if (i >= 0) { st.play = false; playIcon(); tp = i; place(); $$('#states tr').forEach((t) => t.classList.toggle('hi', t.dataset.k === k)); } };
function machines() { const s = steps(st.cyc, P(), shown()), m = new Map(); s.forEach((x) => { if (x.comp && PLANS && !m.has(x.comp)) m.set(x.comp, x.t); }); return m; }
function inspector() {
  sch.focus(st.focus); const box = $('#insp .in'); if (R.bad.length) { box.innerHTML = '<p class="empty">This point cannot run, so there is nothing to work out.</p>'; return; }
  const s = st.focus ? steps(st.cyc, P(), R).filter((x) => x.comp === st.focus) : [];
  if (!s.length) { box.innerHTML = `<p class="note" style="margin:4px 0 8px">Tap a machine in the plant, or pick one, to see its equations with the numbers in place.</p><div class="files">${[...machines()].map(([k, t]) => `<button data-c="${k}">${t}</button>`).join('')}</div>`; return; }
  box.innerHTML = `<button class="lnk" style="padding:0">‹ All machines</button>${s.map((x) => stepHTML(x)).join('')}`;
}
$('#insp').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c, true); else if (e.target.closest('.lnk')) { st.focus = null; drawCycle(); } };
const side = (k) => { st.side = k; $$('#stabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.s === k)); for (const q of ['results', 'states', 'insp']) $('#' + q).hidden = q !== k; }; $('#stabs').onclick = (e) => { const b = e.target.closest('button'); if (b) side(b.dataset.s); };
const ptabs = (k) => { st.ptab = k; $$('#ptabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.p === k)); $('#pin').hidden = k !== 'in'; $('#ptry').hidden = k !== 'try'; }; $('#ptabs').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) ptabs(b.dataset.p); };
const stepHTML = (s, bare) => `<div class="step">${bare ? '' : `<h3>${s.t}</h3>`}${s.x ? `<p>${s.x}</p>` : ''}${s.tex.map((t) => `<div class="eq">${tex("\\displaystyle " + t)}</div>`).join('')}</div>`;
const pick = (c, quiet) => {
  st.focus = st.focus === c && !quiet ? null : c; side('insp'); drawCycle(); if (!st.focus || quiet || innerWidth >= 1100 || R.bad.length) return;
  const s = steps(st.cyc, P(), R).filter((x) => x.comp === st.focus); if (s.length) dialog(el(`<div class="dlg exp sheet" role="dialog" aria-modal="true" aria-label="${s[0].t}"><button class="ib x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${s.map((x) => stepHTML(x)).join('')}</div>`));
};

// generic state diagram
function stateDiagram(svg, r, o) { // o: {x:fn,y:fn,xl,yl,ylog,xlog,dome,xpad}
  const rr = refR(), ghosts = !same() && !rr.bad.length, all = [...r.procs, ...(ghosts ? rr.procs : [])].flatMap((q) => q.pts), dm = o.dome || [];
  const lim = (f, log) => { const v = [...all, ...dm].map(f).filter(Number.isFinite), a = Math.min(...v), b = Math.max(...v); return log ? [a / 1.25, b * 1.3] : nice(a, b, 6); };
  const ax = axes(svg, { x: o.xd || lim(o.x, o.xlog), y: o.yd || lim(o.y, o.ylog), xl: o.xl, yl: o.yl, xlog: o.xlog, ylog: o.ylog });
  const pt = (z) => [o.x(z), o.y(z)];
  if (dm.length) ax.line(dm.map(pt), { class: o.open ? 'dome open' : 'dome' });
  if (ghosts) rr.procs.forEach((q) => ax.line(q.pts.map(pt), { class: 'ref' }));
  r.ideal.forEach(([a, b]) => ax.line([pt(r.S[a]), pt(r.S[b])], { class: 'ideal' }));
  r.procs.forEach((q) => { const on = st.focus && q.comp === st.focus; ax.line(q.pts.map(pt), { class: `proc s-${q.type} ${st.focus && st.focus !== 'gen' ? on ? 'on' : 'off' : ''}` }); const h = ax.line(q.pts.map(pt), { class: 'hitp' }); h.addEventListener('click', () => pick(q.comp)); h.addEventListener('pointermove', (e) => tip(e, `<b>${q.a} to ${q.b}: ${q.label}</b><br>${typeName[q.type]}`)); h.addEventListener('pointerleave', hideTip); });
  const seen = []; for (const k of Object.keys(r.S).filter((q) => !q.endsWith('s'))) { const z = r.S[k], [a, b] = pt(z), x = ax.X(a), y = ax.Y(b); let dx = 13, dy = -10; if (x > ax.W - 40) dx = -14; for (const q of seen) if (Math.hypot(q[0] - (x + dx), q[1] - (y + dy)) < 17) { dx = -dx; dy = 18; } seen.push([x + dx, y + dy]);
    const g = E('g', { style: 'cursor:pointer' }, [E('circle', { cx: x, cy: y, r: 15, fill: 'transparent' }), E('circle', { cx: x, cy: y, r: 4.5, class: 'sd' }), E('text', { x: x + dx, y: y + dy + 4, 'text-anchor': 'middle', class: 'pl' }, k)]);
    const s = (e) => tip(e, `<b>State ${k}</b><br>T ${cvT(z.T).toFixed(1)} ${uT()}<br>P ${fmt(+z.p.toPrecision(5))} kPa<br>h ${z.h.toFixed(1)} kJ/kg${z.gas ? '' : `<br>s ${z.s.toFixed(4)} kJ/kg·K`}${z.x !== undefined ? `<br>x ${z.x.toFixed(3)}` : ''}`); g.addEventListener('pointerenter', s); g.addEventListener('click', s); g.addEventListener('pointerleave', hideTip); ax.top.append(g); }
  const parcel = E('g', { class: 'parcel', style: 'pointer-events:none' }, [E('circle', { r: 8.5, class: 'po' }), E('circle', { r: 4, class: 'pi' })]); ax.top.append(parcel);
  // arc-length tables in screen space for the moving parcel
  const tr = r.procs.map((q) => { const s = q.pts.map(pt).map(([a, b]) => [ax.X(a), ax.Y(b)]), l = [0]; for (let i = 1; i < s.length; i++) l.push(l[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1])); return { s, l }; });
  return (i, f) => { const { s, l } = tr[i], t = f * l.at(-1); let j = 1; while (j < l.length - 1 && l[j] < t) j++; const w = l[j] - l[j - 1], u = w ? (t - l[j - 1]) / w : 0; parcel.setAttribute('transform', `translate(${s[j - 1][0] + u * (s[j][0] - s[j - 1][0])} ${s[j - 1][1] + u * (s[j][1] - s[j - 1][1])})`); };
}
const vis = (id) => $(id).getBoundingClientRect().height > 20;
function drawTS(r) {
  if (!vis('#ts')) { map[0] = null; return; } const k = domeKey(), dm = k && getDome(k);
  map[0] = stateDiagram($('#ts'), r, { x: (z) => z.s, y: (z) => cvT(z.T), xl: C().shift ? 'Entropy per kg of steam, gas shifted [kJ/K]' : 'Entropy s [kJ/kg·K]', yl: `Temperature T [${uT()}]`, dome: dm && (isRef() ? dm.filter((z) => z.T > Math.min(...r.procs.flatMap((q) => q.pts.map((y) => y.T))) - 25) : dm) });
}
const D2 = { pv: 'P–v', hs: 'h–s', ph: 'P–h', tq: 'HRSG' };
function drawSecond(r) {
  const svg = $('#d2'); map[1] = null; if (!vis('#d2')) return; const y2 = C().y2, k = domeKey();
  if (y2 === 'pv') map[1] = stateDiagram(svg, { ...r, ideal: [] }, { x: (z) => z.v, y: (z) => z.p, xlog: !C().lin, ylog: !C().lin, xl: 'Specific volume v [m³/kg]', yl: 'Pressure P [kPa]' });
  if (y2 === 'ph') { const dm = getDome(k); map[1] = stateDiagram(svg, r, { x: (z) => z.h, y: (z) => z.p, ylog: 1, xl: 'Enthalpy h [kJ/kg]', yl: 'Pressure P [kPa]', dome: dm.filter((z) => z.p > Math.min(...Object.values(r.S).map((q) => q.p)) / 2.2) }); }
  if (y2 === 'hs') map[1] = stateDiagram(svg, r, { x: (z) => z.s, y: (z) => z.h, xl: 'Entropy s [kJ/kg·K]', yl: 'Enthalpy h [kJ/kg]', open: 1, dome: getDome(k) });
  if (y2 === 'tq') {
    const q = r.tq, T = [...q.gas, ...q.steam].map((z) => z[1]), a = axes(svg, { x: [0, 100], y: nice(Math.min(...T), Math.max(...T), 6), xl: 'Heat transferred [%]', yl: 'Temperature T [K]' }), rr = refR();
    if (!same() && !rr.bad.length) { a.line(rr.tq.gas, { class: 'ref' }); a.line(rr.tq.steam, { class: 'ref' }); }
    a.line(q.gas, { class: 'proc s-qi' }); a.line(q.steam, { class: 'proc s-qo' });
    const [x, t1, t2] = q.pinch, X = a.X(x); a.top.append(E('line', { x1: X, x2: X, y1: a.Y(t2), y2: a.Y(t1), stroke: 'var(--ink)', 'stroke-width': 2 }));
    const tx = (s, x, y, an = 'start') => a.top.append(E('text', { x, y, class: 'pl', 'text-anchor': an }, s));
    const right = X > a.W * 0.8; tx(`pinch ${(t2 - t1).toFixed(0)} K`, X + (right ? -6 : 8), a.Y(t2) - (right ? 24 : 12), right ? 'end' : 'start');
    const g = q.gas[6]; tx('Exhaust gas', a.X(g[0]) + 6, a.Y(g[1]) - 8); const s0 = q.steam[9]; tx('Water and steam', a.X(s0[0] + 6), a.Y(s0[1]) + 18);
  }
}

/* ---------- animation ---------- */
let ph = 0, tp = 0, lt = 0, spinT = 0;
function tick(t) { requestAnimationFrame(tick); const dt = Math.min(60, t - lt) / 1e3 * st.speed; lt = t; if (st.view !== 'cycle' || document.hidden) return; if (st.play) { ph = (ph + dt * 0.42) % 1; spinT += dt; tp += dt * (['otto', 'diesel', 'dual', 'stirling'].includes(st.cyc) ? 0.7 : 0.42); } else if (tick.still) return; tick.still = !st.play; if (st.play || 1) place(); }
function place() { if (!sch || !R) return; const r = shown(), n = r.nloop || r.procs.length; if (vis('#sch')) sch.flow(ph, spinT); const u = tp % n, i = Math.floor(u), f = u - i; sch.at(i, f); map.forEach((m) => m && m(i, f)); }
const playIcon = () => { const b = $('#play'); b.innerHTML = st.play ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4.500v15l12-7.500z"/></svg>'; b.setAttribute('aria-label', st.play ? 'Pause the flow' : 'Run the flow'); };
const spd = () => { $('#speed').textContent = `${st.speed === 0.25 ? '¼' : st.speed}×`; }; $('#speed').onclick = () => { st.speed = { 1: 2, 2: 0.25, 0.25: 1 }[st.speed]; spd(); };
$('#play').onclick = () => { st.play = !st.play; tick.still = false; playIcon(); };

/* ---------- study ---------- */
const parOf = (k) => C().params.find((x) => x.k === k);
function buildStudy() {
  const s = st.study[st.cyc], c = C(), can = c.params.filter((q) => !q.nosweep && q.k !== 'm'), box = $('#sctl'), opt = (a, v) => a.map((q) => `<option value="${q.k}"${q.k === v ? ' selected' : ''}>${q.label}</option>`).join('');
  const q = parOf(s.key), u = q.unit ? ` [${q.unit}]` : '';
  box.innerHTML = `<label>Vary<select id="sk">${opt(can, s.key)}</select></label><label>From${u}<input id="sa" type="number" inputmode="decimal" value="${s.from}"></label><label>To${u}<input id="sb" type="number" inputmode="decimal" value="${s.to}"></label><label>Points<select id="sn">${[5, 7, 9, 11, 15, 21, 31].map((n) => `<option${n === s.n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Compare curves for<select id="sf"><option value="">One curve</option>${opt(can.filter((z) => z.k !== s.key), s.fam)}</select></label>`;
  $('#sk').onchange = (e) => { const z = parOf(e.target.value); Object.assign(s, { key: z.k, from: z.range[0], to: z.range[1] }); if (s.fam === z.k) s.fam = ''; buildStudy(); drawStudy(); };
  const lim = (v, d) => { const z = parOf(s.key); v = parseFloat(v); return Number.isFinite(v) ? Math.min(z.max, Math.max(z.min, v)) : d; };
  $('#sa').onchange = (e) => { s.from = lim(e.target.value, s.from); fix(); }; $('#sb').onchange = (e) => { s.to = lim(e.target.value, s.to); fix(); };
  const fix = () => { if (s.from > s.to) [s.from, s.to] = [s.to, s.from]; if (s.from === s.to) [s.from, s.to] = parOf(s.key).range; buildStudy(); drawStudy(); };
  $('#sn').onchange = (e) => { s.n = +e.target.value; drawStudy(); }; $('#sf').onchange = (e) => { s.fam = e.target.value; drawStudy(); };
  const ps = $('#plots'); ps.replaceChildren(...s.ys.map((y, i) => { const d = el(`<div class="card plot"><div class="hd"><select aria-label="Plot ${i + 1} quantity">${c.outputs.map((o) => `<option value="${o.k}"${o.k === y ? ' selected' : ''}>${o.label}${o.unit ? ` [${o.unit}]` : ''}</option>`).join('')}</select></div><svg role="img" aria-label="Study plot ${i + 1}"></svg></div>`); $('select', d).onchange = (e) => { s.ys[i] = e.target.value; drawStudy(); }; return d; }));
}
function studyData(id = st.cyc) {
  const s = st.study[id], p = st.par[id], c = CYCLES[id], par = c.params.find((x) => x.k === s.key), f = s.fam && c.params.find((x) => x.k === s.fam);
  const fv = f ? [f.range[0], +((f.range[0] + f.range[1]) / 2).toFixed(2), f.range[1]] : [null];
  return { p, key: s.key, par, ys: s.ys, fam: f, mid: f ? 1 : 0, curves: fv.map((v) => ({ v, name: f ? `${f.label} ${fmt(v)}${f.unit ? ' ' + f.unit : ''}` : '', rows: sweep(id, v === null ? p : { ...p, [f.k]: v }, s.key, s.from, s.to, s.n) })) };
}
function drawStudy() {
  if (st.view !== 'study') return; const D = studyData(), c = C(), s = st.study[st.cyc], cur = P()[s.key], u = D.par.unit ? ' ' + D.par.unit : '';
  $$('#plots svg').forEach((svg, i) => {
    const o = c.outputs.find((z) => z.k === s.ys[i]), v = D.curves.flatMap((q) => q.rows.filter((w) => w.ok).map((w) => w.out[o.k]));
    const flat = v.length && Math.max(...v) - Math.min(...v) < 10 ** -o.dec * 2, yd = v.length ? flat ? [Math.min(...v) * 0.9, Math.max(...v) * 1.1 || 1] : nice(Math.min(...v), Math.max(...v), 4, 0.06) : [0, 1];
    const a = axes(svg, { x: [s.from, s.to], y: yd, xl: D.par.label + (D.par.unit ? ` [${D.par.unit}]` : ''), yl: o.unit ? `${o.label} [${o.unit}]` : o.label });
    if (D.curves.length === 1) { const q = D.curves[0].rows; q.forEach((w, j) => { if (!w.ok) { const h = (s.to - s.from) / (s.n - 1) / 2, x0 = a.X(Math.max(s.from, w.x - h)), x1 = a.X(Math.min(s.to, w.x + h)); a.plot.append(E('rect', { x: x0, y: a.T, width: x1 - x0, height: a.H - a.T - a.B, class: 'zone' })); if (j === 0 || q[j - 1].ok) a.plot.append(E('text', { x: Math.min(x0 + 6, a.W - 100), y: a.T + 18, class: 'lt' }, 'not possible')); } }); }
    if (o.limit && o.limit > yd[0] && o.limit < yd[1]) { a.plot.append(E('line', { x1: a.L, x2: a.W, y1: a.Y(o.limit), y2: a.Y(o.limit), class: 'lim' }), E('text', { x: a.W - a.R - 6, y: a.Y(o.limit) + 16, 'text-anchor': 'end', class: 'lt' }, `${o.limit}% limit`)); }
    if (cur >= s.from && cur <= s.to) a.plot.append(E('line', { x1: a.X(cur), x2: a.X(cur), y1: a.T, y2: a.H, class: 'now' }));
    D.curves.forEach((q, j) => { const col = `var(--c${j})`; a.line(q.rows.map((w) => [w.x, w.ok ? w.out[o.k] : NaN]), { class: 'sl', style: `stroke:${col}` }); q.rows.forEach((w) => { if (w.ok) a.top.append(E('circle', { cx: a.X(w.x), cy: a.Y(w.out[o.k]), r: 4, class: 'mk', style: `fill:${col}` })); }); });
    const cross = E('line', { y1: a.T, y2: a.H - a.B, stroke: 'var(--ink)', 'stroke-width': 1, visibility: 'hidden' }); a.plot.append(cross);
    svg.onpointermove = svg.onpointerdown = (e) => { const b = svg.getBoundingClientRect(), n = Math.round((e.clientX - b.left - a.L) / (a.W - a.L - a.R) * (s.n - 1)); if (n < 0 || n >= s.n) { cross.setAttribute('visibility', 'hidden'); return hideTip(); } const x = D.curves[0].rows[n].x; cross.setAttribute('visibility', 'visible'); cross.setAttribute('x1', a.X(x)); cross.setAttribute('x2', a.X(x)); tip(e, `<b>${D.par.label} ${fmt(+x.toPrecision(4))}${u}</b>${D.curves.map((q, j) => `<br><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--c${j})"></i> ${q.rows[n].ok ? val(o, q.rows[n].out[o.k]) + ' ' + o.unit : 'not possible'}${D.fam ? ` <span style="color:var(--dim)">${fmt(q.v)}${D.fam.unit}</span>` : ''}`).join('')}`); };
    svg.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); hideTip(); };
  });
  findings(D);
  const rows = D.curves[D.mid].rows, ys = s.ys.map((k) => c.outputs.find((z) => z.k === k));
  $('#sdata').innerHTML = `${D.fam ? `<p class="note">${D.curves[D.mid].name}. The CSV export holds all three curves.</p>` : ''}<table class="tab"><thead><tr><th>${D.par.label}${u ? ` [${D.par.unit}]` : ''}</th>${ys.map((o) => `<th>${o.label}${o.unit ? ` [${o.unit}]` : ''}</th>`).join('')}</tr></thead><tbody>${rows.map((w) => `<tr class="${w.ok ? '' : 'no'}"><td>${fmt(+w.x.toPrecision(4))}</td>${ys.map((o) => `<td>${w.ok ? val(o, w.out[o.k]) : 'not possible'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function findings(D) {
  let best = null; const c = C(), s = st.study[st.cyc], b = c.outputs.find((o) => o.k === c.best), u = D.par.unit ? ' ' + D.par.unit : '', pn = D.par.label.toLowerCase();
  const fine = sweep(st.cyc, { ...D.p, ...(D.fam ? { [D.fam.k]: D.curves[D.mid].v } : {}) }, s.key, s.from, s.to, 49), ok = fine.filter((w) => w.ok), lim = c.outputs.find((o) => o.limit), box = $('#find'); let h, t = [];
  if (!ok.length) { h = 'No point in this range can run'; t.push('Widen the range or change the fixed inputs on the Cycle tab.'); }
  else {
    const hi = best = ok.reduce((m, w) => w.out[b.k] > m.out[b.k] ? w : m), lo = ok.reduce((m, w) => w.out[b.k] < m.out[b.k] ? w : m), i = ok.indexOf(hi), span = hi.out[b.k] - lo.out[b.k], f = (w) => `${val(b, w.out[b.k])}${b.unit ? (b.unit === '%' ? '%' : ' ' + b.unit) : ''}`, at = (w) => `${fmt(+w.x.toPrecision(3))}${u}`;
    if (span < 2 * 10 ** -b.dec) h = `${b.label} hardly depends on ${pn}`;
    else if (i > 0 && i < ok.length - 1) h = `${b.label} peaks at ${f(hi)}, near ${pn} ${at(hi)}`;
    else h = `${b.label} ${i ? 'rises' : 'falls'} from ${f(ok[0])} to ${f(ok.at(-1))}`;
    if (D.fam) h += `, at ${fmt(D.curves[D.mid].v)}${D.fam.unit ? ' ' + D.fam.unit : ''}`;
    t.push(c.why[s.key]);
    if (lim) { const pass = ok.filter((w) => w.out[lim.k] >= lim.limit); if (pass.length < ok.length) { if (!pass.length) t.push(`Every point in this range is below the ${lim.limit}% quality limit.`); else { const g = best = pass.reduce((m, w) => w.out[b.k] > m.out[b.k] ? w : m); t.push(`Keeping exit quality at ${lim.limit}% or better, the best point is ${at(g)}: ${b.label.toLowerCase()} ${f(g)}, quality ${g.out[lim.k].toFixed(1)}%.`); } } }
    if (ok.length < fine.length) t.push('The shaded part of the range cannot run with the other inputs as they are.');
  }
  box.innerHTML = `<div><h2></h2>${t.map(() => '<p></p>').join('')}${D.fam ? `<div id="key">${D.curves.map((q, j) => `<span><i style="background:var(--c${j})"></i>${q.name}</span>`).join('')}</div>` : ''}</div><div><p class="note"></p></div>`;
  $('h2', box).textContent = h; t.forEach((x, i) => $$('p', box)[i].textContent = x); $('.note', box).textContent = 'Held fixed: ' + fixedList(st.cyc, D.p, s.key).filter((x) => !D.fam || !x.startsWith(D.fam.label + ':')).join(', ') + '.';
  if (best) { const g = el('<div class="row"><button class="btn s">Use the best point</button></div>'); $('button', g).onclick = () => { mark('best'); const q = D.par; P()[s.key] = +Math.min(q.max, Math.max(q.min, Math.round(best.x / q.step) * q.step)).toFixed(4); if (D.fam) P()[D.fam.k] = D.curves[D.mid].v; buildParams(); refresh(); toast(`${q.label} set to ${fmt(P()[s.key])}${u}`); }; box.firstElementChild.append(g); }
}

/* ---------- solution ---------- */
function drawTheory() {
  const c = C(), box = $('#theory'), p = P(); if (R.bad.length) { box.innerHTML = `<div class="card pad l"><h2>No solution at this point</h2><p>${R.bad.join(' ')}</p></div>`; }
  else box.innerHTML = `<div class="card pad l"><h2>Worked solution</h2><p class="note">${fixedList(st.cyc, p).join(', ')}</p>${steps(st.cyc, p, R).map((x) => stepHTML(x)).join('')}</div>
  <div class="card pad"><h2>State properties</h2><div class="scroll"><table class="tab"><thead><tr><th>State</th><th>T [${uT()}]</th><th>P [kPa]</th><th>h [kJ/kg]</th>${c.shift ? '' : '<th>s [kJ/kg·K]</th>'}<th>Quality</th></tr></thead><tbody>${Object.keys(R.S).map((k) => { const z = R.S[k]; return `<tr><td>${k}</td><td>${cvT(z.T).toFixed(1)}</td><td>${fmt(+z.p.toPrecision(5))}</td><td>${z.h.toFixed(1)}</td>${c.shift ? '' : `<td>${z.s.toFixed(4)}</td>`}<td>${z.x === undefined ? '' : z.x.toFixed(3)}</td></tr>`; }).join('')}</tbody></table></div><p class="note" style="margin-top:8px">States ending in s are the ideal, constant-entropy exits.${c.shift ? ' States 1 to 5 are air and 6 to 9 are water, each on its own datum.' : ''}</p></div>`;
  box.append(el(`<div class="card pad"><h2>Assumptions</h2><ul>${c.assume.map((a) => `<li>${a}.</li>`).join('')}</ul></div>`));
  const rows = CHECKS.filter((k) => k.c === st.cyc).flatMap((k) => (k.res ||= runCheck(k)).map((z, i) => { const o = c.outputs.find((y) => y.k === z.q), d = String(z.ref).split('.')[1]?.length || 1; return `<tr><td style="white-space:normal">${i ? '' : `${k.t}<br><span class="note">${k.d}</span>`}</td><td style="white-space:normal;text-align:left">${o.label}</td><td>${z.ref.toFixed(d)}</td><td>${z.got.toFixed(d)}</td><td class="${z.ok ? 'ok' : ''}">${z.ok ? '✓' : '✗'}</td></tr>`; })).join('');
  const src = { gas: 'Air uses the ideal-gas part of Lemmon et al. (2000).', steam: 'Water and steam use IAPWS-95.', two: 'Air uses the ideal-gas part of Lemmon et al. (2000); water and steam use IAPWS-95.', ref: `${FLUID_LABEL(p.fluid)} uses ${eos[p.fluid]}, with h = 0 and s = 0 for saturated liquid at −40 °C.` }[c.grp];
  box.append(el(`<div class="card pad"><h2>Checked against the textbook</h2><p>Solved again in this page for worked examples in Çengel and Boles, <i>Thermodynamics: An Engineering Approach</i>.</p><div class="scroll"><table class="tab"><thead><tr><th>Example</th><th style="text-align:left">Quantity</th><th>Book</th><th>Here</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="note" style="margin-top:8px">${src}</p></div>`));
}

/* ---------- export ---------- */
let dl; try { dl = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null); } catch { dl = Promise.resolve(null); }
const hosted = !!window.claude?.use;
async function saveFile(filename, data) {
  if (hosted) { const d = await Promise.race([dl, new Promise((r) => setTimeout(r, 8000, null))]); if (!d) return toast('Saving is not available in this view. Open the page in a browser while signed in.'); try { await d.save({ filename, data }); toast('Saved ' + filename); } catch (e) { toast(e?.code === 'declined' ? 'Not saved' : e?.code === 'rate_limited' ? 'Wait a moment, then try again' : 'This app could not save the file. Try the page in a browser.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Saved ' + filename);
}
const texReport = () => { const d = domeKey(); let dm = d && getDome(d); if (isRef()) dm = dm.filter((z) => z.T > Math.min(...Object.values(R.S).map((q) => q.T)) - 25); return latex(st.cyc, P(), R, studyData(), dm, { date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), eos: eos[P().fluid] }); };
const pics = {}, inl = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight }); c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.9); };
async function png(svg, name) {
  const w = svg.clientWidth || 640, h = svg.clientHeight || 400, c = svg.cloneNode(true), src = [svg, ...svg.querySelectorAll('*')], dst = [c, ...c.querySelectorAll('*')];
  src.forEach((e, i) => { const s = getComputedStyle(e); for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-size', 'font-weight', 'font-family', 'paint-order']) dst[i].style.setProperty(k, s.getPropertyValue(k)); });
  c.querySelectorAll('.parcel').forEach((e) => e.remove());
  for (const im of c.querySelectorAll('image')) { const u = im.getAttribute('href'); if (u && !u.startsWith('data:')) im.setAttribute('href', pics[u] ||= await inl(u)); } c.setAttribute('width', w); c.setAttribute('height', h); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)); await img.decode(); const k = 3, cv = Object.assign(document.createElement('canvas'), { width: w * k, height: h * k }), g = cv.getContext('2d'); g.fillStyle = getComputedStyle(svg).getPropertyValue('--plot'); g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((r) => cv.toBlob(r, 'image/png'));
}
function exportDlg() {
  if (R.bad.length) return toast('This point cannot run. Fix the inputs first.');
  const n = `cycleforge-${st.cyc}`, s = st.study[st.cyc], pl = parOf(s.key).label.toLowerCase();
  const rows = [['Report and scripts', 'A zip with the LaTeX report (upload it to Overleaf as it is), the MATLAB script and both CSV files', () => saveFile(`${n}.zip`, zip({ 'report.tex': texReport(), [`${n.replace(/-/g, '_')}.m`]: matlab(st.cyc, P(), R, studyData()), 'states.csv': csvStates(st.cyc, P(), R), 'study.csv': csvStudy(st.cyc, studyData()) }))],
    ['States and results', 'CSV for Excel at the current operating point', () => saveFile(`${n}-states.csv`, csvStates(st.cyc, P(), R))], ['Parametric study', `CSV for Excel: ${pl}, every output`, () => saveFile(`${n}-study.csv`, csvStudy(st.cyc, studyData()))],
    ['T–s diagram', 'PNG at three times screen size', async () => { if (st.view !== 'cycle') setView('cycle'); const t = st.tab; st.tab = 'p1'; tabs(); drawCycle(); const b = await png($('#ts'), n); st.tab = t; tabs(); drawCycle(); saveFile(`${n}-ts.png`, b); }],
    ['Plant picture', 'PNG of the machines with their state values', async () => { if (st.view !== 'cycle') setView('cycle'); const t = st.tab; st.tab = 'p0'; tabs(); drawCycle(); try { const b = await png($('#sch'), n); saveFile(`${n}-plant.png`, b); } catch { toast('This browser will not turn the plant into a picture. Take a screenshot instead.'); } st.tab = t; tabs(); drawCycle(); }]];
  const d = el('<div class="dlg exp" role="dialog" aria-modal="true" aria-label="Export"><button class="ib x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2>Export</h2></div>');
  rows.forEach(([a, b, f], i) => { const r = el(`<div class="rw"><div><b>${a}</b><span>${b}</span></div><button class="btn${i ? '' : ' p'}">Save</button></div>`); $('button', r).onclick = f; d.append(r); });
  const cp = el('<div class="rw"><div><b>Copy as text</b><span>Paste straight into Overleaf or MATLAB</span></div><button class="btn">LaTeX</button><button class="btn">MATLAB</button></div>'); const [x, y] = $$('button', cp); x.onclick = () => copy(texReport()); y.onclick = () => copy(matlab(st.cyc, P(), R, studyData())); d.append(cp); dialog(d);
}
const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('The browser blocked copying'); } };
function dialog(d) { const b = el('<div class="back"></div>'), from = document.activeElement, close = () => { b.remove(); removeEventListener('keydown', k); from?.focus?.(); }, k = (e) => { if (e.key === 'Escape') close(); }; b.append(d); b.onclick = (e) => { if (e.target === b) close(); }; $('.x', d).onclick = close; addEventListener('keydown', k); document.body.append(b); $('.x', d).focus({ preventScroll: true }); return close; }

/* ---------- welcome: the machine hall ---------- */
const FACE = { otto: ['engine', 2], diesel: ['engine', 7], dual: ['engine', 18], stirling: ['stirling', 0], ericsson: ['heatex', 0], brayton: ['turbine', 0], regen: ['combustor', 0], irr: ['compressor', 0], jet: ['jet', 0], airref: ['coilevap', 0], rankine: ['steam', 0], reheat: ['boiler', 0], fwh: ['fwh', 0], cogen: ['condenser', 0], vcr: ['recip', 0], flash: ['flash', 0], cascade: ['coilcond', 0], combined: ['hrsg', 0] };
function portrait(svg, m, k = 0) { const q = MACH[m], sp = sprite(m, 0, 0, 1); svg.setAttribute('viewBox', `${q.x - 4} ${q.y - 4} ${q.w + 8} ${q.h + 8}`); svg.append(sp); if (k) sp.frame(k); return sp; }
function welcome() {
  const d = $('#tw').content.firstElementChild.cloneNode(true), hero = portrait($('#wsv', d), 'jet'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, hov = { sp: null, k: 0 };
  $('#wc', d).append(...GROUPS.map((g) => { const b = el(`<section><h2>${g.name}</h2><p>${g.note}</p><div class="cards"></div></section>`); $('.cards', b).append(...g.cycles.map((id) => { const c = CYCLES[id], [m, k] = FACE[id], e = el(`<button class="mc${id === st.cyc ? ' here' : ''}"><svg aria-hidden="true"></svg><b>${c.short || c.name}</b><span>${c.sub}</span></button>`), sp = portrait($('svg', e), m, k); e.onclick = () => { close(); setCycle(id); setView('cycle'); }; if (sp.n > 1) { e.onpointerenter = () => { hov.sp = sp; hov.k = k; }; e.onpointerleave = () => { if (hov.sp === sp) hov.sp = null; }; } return e; })); return b; }));
  const secs = $$('#wc section', d); let idx; $('#wfind', d).oninput = (e) => { const q = e.target.value.trim().toLowerCase().replace(/r-(\d)/g, 'r$1'); idx ||= GROUPS.map((g) => g.cycles.map((id) => `${CYCLES[id].name} ${CYCLES[id].short || ''} ${CYCLES[id].sub} ${g.name} ${steps(id, defaults(id), solve(id, defaults(id))).map((x) => x.t).join(' ')} ${g.id === 'ref' ? 'refrigerant r134a r1234yf r290 r600a ammonia propane cooling fridge' : ''} ${CYCLES[id].params.map((z) => z.label).join(' ')}`.toLowerCase().replace(/r-(\d)/g, 'r$1'))); let n = 0; secs.forEach((s, i) => { let m = 0; $$('.mc', s).forEach((c, j) => { const ok = q.split(/\s+/).every((w) => idx[i][j].includes(w)); c.hidden = !ok; m += ok; }); s.hidden = !m; n += m; }); $('#wnone', d).hidden = n > 0; };
  $('#wfind', d).onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(), $$('.mc', d).find((c) => !c.hidden)?.click(); };
  let t0 = 0; const spin = (t) => { if (!d.isConnected) return; requestAnimationFrame(spin); if (still || t - t0 < 75) return; t0 = t; hero.frame(Math.floor(t / 75)); if (hov.sp) hov.sp.frame(++hov.k); };
  const close = dialog(d); requestAnimationFrame(spin); const c = $('#wshow', d); c.checked = LS.get('welcome') !== 'off'; c.onchange = () => LS.set('welcome', c.checked ? 'on' : 'off');
}

/* ---------- shell ---------- */
function tip(e, h) { const t = $('#tip'); t.innerHTML = h; t.hidden = false; const b = t.getBoundingClientRect(); t.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, e.clientX + 14)) + 'px'; t.style.top = (e.clientY - b.height - 14 < 6 ? e.clientY + 18 : e.clientY - b.height - 14) + 'px'; clearTimeout(tip.t); if (e.pointerType === 'touch') tip.t = setTimeout(hideTip, 3500); }
const hideTip = () => { $('#tip').hidden = true; };
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2800); }
function tabs() { const n = { p0: 'Plant', p1: 'T–s', p2: D2[C().y2] }; $('#tabs').innerHTML = Object.entries(n).map(([k, t]) => `<button role="tab" data-t="${k}" aria-selected="${k === st.tab}">${t}</button>`).join(''); $$('.pane').forEach((p) => p.classList.toggle('show', p.id === st.tab)); }
$('#tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { st.tab = b.dataset.t; LS.set('tab', st.tab); tabs(); drawCycle(); place(); } };
function setCycle(id) { st.cyc = id; st.focus = null; V.SV.sel = 'prac'; chips(id); face(id); sch = schematic($('#sch'), id, pick); $('#p0').dataset.c = id; tp = 0; tick.still = false; tabs(); buildParams(); buildStudy(); if (st.view === 'map') V.buildMap(); refresh(); place(); }
const VIEWS = ['cycle', 'study', 'map', 'compare', 'theory', 'solver'];
const face = (id) => { const s = $('#face'); s.replaceChildren(); portrait(s, ...FACE[id]); $('#cnow').textContent = CYCLES[id].short || CYCLES[id].name; $('#gnow').textContent = GROUPS.find((g) => g.id === CYCLES[id].grp).name; };
function setView(v) { st.view = v; $$('#views button').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === v)); if (v === 'map') V.buildMap(); for (const k of VIEWS) $('#' + k).hidden = k !== v; tick.still = false; refresh(); place(); scrollTo(0, 0); }
const lastIn = {};
function chips(id) { const g = GROUPS.find((q) => q.id === CYCLES[id].grp); lastIn[g.id] = id; $('#grps').innerHTML = GROUPS.map((q) => `<button role="tab" data-g="${q.id}" aria-selected="${q === g}">${q.name}<span>${q.cycles.length}</span></button>`).join(''); $('#cycs').innerHTML = g.cycles.map((c) => `<button role="tab" data-c="${c}" aria-selected="${c === id}">${CYCLES[c].short || CYCLES[c].name}</button>`).join(''); const a = $('#cycs [aria-selected=true]'), n = $('#cycs'); n.scrollLeft = a.offsetLeft - n.offsetLeft - 24; $('#cname').textContent = CYCLES[id].name; }
$('#grps').onclick = (e) => { const b = e.target.closest('button'); if (b) { const g = GROUPS.find((q) => q.id === b.dataset.g); goCycle(lastIn[g.id] || g.cycles[0]); } };
const goCycle = (c) => { if (c === st.cyc) return; setCycle(c); try { history.replaceState(null, '', '#' + c); } catch { /* framed */ } };
$('#cycs').onclick = (e) => { const b = e.target.closest('button'); if (b) goCycle(b.dataset.c); };
$('#views').onclick = (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
const order = GROUPS.flatMap((g) => g.cycles), hop = (d) => goCycle(order[(order.indexOf(st.cyc) + d + order.length) % order.length]); $('#bPrev').onclick = () => hop(-1); $('#bNext').onclick = () => hop(1);
$('#bReset').onclick = () => { mark('reset'); delete st.tried[st.cyc]; st.par[st.cyc] = defaults(st.cyc); st.ref[st.cyc] = { p: defaults(st.cyc), name: 'baseline' }; buildParams(); refresh(); };
const doUndo = () => { const u = undo.pop(); $('#bUndo').disabled = !undo.length; if (!u) return; st.par[u.cyc] = u.p; if (u.cyc !== st.cyc) setCycle(u.cyc); else { buildParams(); refresh(); } };
$('#bUndo').onclick = doUndo; $('#bUndo').disabled = true; addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches?.('input:not([type=range]),textarea')) { e.preventDefault(); doUndo(); } });
const look = (v) => { document.documentElement.dataset.look = v; }; look(LS.get('look') === 'dark' ? 'dark' : 'ivory');
$('#bTheme').onclick = () => { const v = document.documentElement.dataset.look === 'dark' ? 'ivory' : 'dark'; look(v); LS.set('look', v); if (st.view === 'map') V.repaintMap(); };
$('#bMenu').onclick = welcome; const big = (v) => { $('#p0').classList.toggle('big', v); $('#bBig').setAttribute('aria-label', v ? 'Leave full screen' : 'Show the plant full screen'); document.body.classList.toggle('lock', v); drawCycle(); place(); if (v) { const p = $('#p0 .sc'); p.scrollLeft = (p.scrollWidth - p.clientWidth) / 2; } }; $('#bBig').onclick = () => big(!$('#p0').classList.contains('big')); addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#p0').classList.contains('big')) big(false); });
$('#bExp').onclick = exportDlg;
addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || $('.back') || e.target.matches?.('input:not([type=range]):not([type=checkbox]),textarea,select')) return; const k = e.key.toLowerCase(), i = '123456'.indexOf(k); if (k === ' ' && st.view === 'cycle' && !e.target.closest?.('button,summary,.cmp')) { e.preventDefault(); $('#play').click(); } else if (k === 'f' && st.view === 'cycle') $('#bBig').click(); else if (k === '[') hop(-1); else if (k === ']') hop(1); else if (k === 'm') welcome(); else if (i >= 0) setView(VIEWS[i]); });
const fromHash = () => { const h = location.hash.slice(1); return ids.includes(h) ? h : null; }; addEventListener('hashchange', () => { const h = fromHash(); if (h && h !== st.cyc) setCycle(h); });
const t0 = LS.get('tab'); if (['p0', 'p1', 'p2'].includes(t0)) st.tab = t0; else st.tab = 'p0';
paintHalftones(); const V = initViews({ $, $$, el, st, LS, tip, hideTip, toast, val, tex, dialog, mark, buildParams, refresh, goCycle, setView, saveFile, copy, portrait, FACE, R: () => R }); playIcon(); side('results'); ptabs('in'); setCycle(fromHash() || st.cyc); setView('cycle');
let rs; const redo = () => { clearTimeout(rs); rs = setTimeout(() => { if (st.view === 'cycle') { drawCycle(); place(); } else if (st.view === 'map') V.repaintMap(); else if (st.view === 'study') drawStudy(); else if (st.view === 'compare' && redo.w !== innerWidth) V.drawCompare(); redo.w = innerWidth; }, 60); }; redo.w = innerWidth; addEventListener('resize', redo); const ro = new ResizeObserver(redo); $$('.pane').forEach((p) => ro.observe(p));
const late = () => { buildParams(); refresh(); }; if (!window.katex) { addEventListener('DOMContentLoaded', late); addEventListener('load', late); }
requestAnimationFrame(tick); if (LS.get('welcome') !== 'off') welcome();
window.CF = { seek(t) { tp = t; place(); }, st, solve, PLANS, setCycle, goCycle, setView, V, get R() { return R; } };
