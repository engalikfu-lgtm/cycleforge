// CycleForge cycle solvers. Inputs in display units (K, C, MPa, kPa, %), outputs in kJ/kg, kW, MW, %.
import { fluid, air, FLUIDS } from './props.js';
import { i01, C0, conv, P, O, lin, squeeze, gasBar, realBar, gasTurbine, steamPlant, quality, gasP, CP } from './base.js';
import { GAS } from './gas.js';
import { STEAM, REF } from './vapour.js';
export const FLUID_LABEL = (k) => FLUIDS[k || 'R134a'];

/* ---------------- Brayton ---------------- */
function solveBrayton(p, lite) {
  const A = air(p.cp || 'var'), g = gasTurbine(A, p), S = Object.fromEntries(Object.entries({ 1: g.s1, '2s': g.s2s, 2: g.s2, 3: g.s3, '4s': g.s4s, 4: g.s4 }).map(([k, v]) => [k, conv(v)]));
  const wc = S[2].h - S[1].h, wt = S[3].h - S[4].h, qin = S[3].h - S[2].h, qout = S[4].h - S[1].h, wnet = wt - wc, bad = [], warn = [];
  if (S[3].T <= S[2].T + 1) bad.push('The compressor already delivers air at or above the turbine inlet temperature, so no heat can be added. Lower the pressure ratio or raise T₃.');
  else if (wnet <= 0) bad.push('The compressor uses all the turbine work: net work is zero or negative. Raise T₃ or the component efficiencies.');
  if (!bad.length && wc / wt > 0.65) warn.push('Back-work ratio above 65%: most of the turbine output only drives the compressor.');
  if (p.T3 > 1500) warn.push('Above about 1500 K the first turbine blades need cooling air, which this model does not subtract.');
  return { S, bad, warn, out: { eta: wnet / qin * 100, wnet, bwr: wc / wt * 100, qin, wc, wt, qout, W: p.m * wnet / 1e3, T4: S[4].T },
    procs: lite ? [] : [
      { a: '1', b: '2', type: 'wi', comp: 'comp', label: 'Compression', pts: squeeze(A, S[1], S[2]) },
      { a: '2', b: '3', type: 'qi', comp: 'burn', label: 'Heat addition', pts: gasBar(A, S[2].p * 1e3, S[2], S[3]) },
      { a: '3', b: '4', type: 'wo', comp: 'turb', label: 'Expansion', pts: squeeze(A, S[3], S[4]) },
      { a: '4', b: '1', type: 'qo', comp: 'cool', label: 'Heat rejection', pts: gasBar(A, 1e5, S[4], S[1]) }],
    ideal: [['1', '2s'], ['3', '4s']],
    split: [{ label: 'Net work', v: wnet, type: 'wo' }, { label: 'Exhaust heat', v: qout, type: 'qo' }], total: qin };
}

/* ---------------- Rankine ---------------- */
function solveRankine(p, lite) {
  const F = fluid('Water'), pb = p.Pb * 1e6, pc = p.Pc * 1e3, Ts = F.satP(pb).T, T3 = p.T3 + C0, bad = [], warn = [];
  if (T3 < Ts + 1) bad.push(`Steam at ${p.Pb} MPa boils at ${(Ts - C0).toFixed(0)} °C, so a ${p.T3} °C turbine inlet is not superheated. Raise T₃ or lower the boiler pressure.`);
  const g = steamPlant(F, pb, pc, Math.max(T3, Ts + 0.01), p.etaT / 100, p.etaP / 100);
  const S = Object.fromEntries(Object.entries({ 1: g.s1, '2s': g.s2s, 2: g.s2, 3: g.s3, '4s': g.s4s, 4: g.s4 }).map(([k, v]) => [k, conv(v)]));
  const wt = S[3].h - S[4].h, wp = S[2].h - S[1].h, qin = S[3].h - S[2].h, qout = S[4].h - S[1].h, wnet = wt - wp, x = quality(S[4]);
  if (!bad.length && x < 88) warn.push(`Turbine-exit quality is ${x.toFixed(1)}%. Below about 88% water droplets erode the last blades. Raise T₃ or lower the boiler pressure.`);
  return { S, bad, warn, Tsat: Ts, out: { eta: wnet / qin * 100, wt, wnet, x4: x, wp, qin, qout, bwr: wp / wt * 100, ssc: 3600 / wnet, W: p.m * wnet / 1e3 },
    procs: lite ? [] : [
      { a: '1', b: '2', type: 'wi', comp: 'pump', label: 'Pumping', pts: [S[1], S[2]] },
      { a: '2', b: '3', type: 'qi', comp: 'boil', label: 'Boiler', pts: realBar(F, pb, S[2], S[3]) },
      { a: '3', b: '4', type: 'wo', comp: 'turb', label: 'Expansion', pts: squeeze(F, S[3], S[4]) },
      { a: '4', b: '1', type: 'qo', comp: 'cond', label: 'Condenser', pts: realBar(F, pc, S[4], S[1]) }],
    ideal: [['3', '4s']],
    split: [{ label: 'Net work', v: wnet, type: 'wo' }, { label: 'Condenser heat', v: qout, type: 'qo' }], total: qin };
}

const liqCache = new Map();
function liquidLine(F, pb, Ts) { const k = pb.toFixed(0); let a = liqCache.get(k); if (!a) { a = lin(295, Ts, 22).slice(0, -1).map((T) => [T, F.pT(pb, T, 'l').h]); if (liqCache.size > 400) liqCache.clear(); liqCache.set(k, a); } return a; }

/* ---------------- Combined Brayton-Rankine ---------------- */
function solveCombined(p, lite) {
  const A = air(p.cp || 'var'), F = fluid('Water'), g = gasTurbine(A, p), pb = p.Pb * 1e6, pc = p.Pc * 1e3, Ts = F.satP(pb).T, bad = [], warn = [];
  const T8w = Math.min(g.s4.T - p.app, p.Tsm + C0);
  if (g.s3.T <= g.s2.T + 1 || g.s3.h - g.s4.h <= g.s2.h - g.s1.h) bad.push('The gas turbine makes no net work at these conditions. Raise its inlet temperature or lower the pressure ratio.');
  if (T8w < Ts + 5 || g.s4.T < Ts + p.pin + 5) bad.push(`The ${(g.s4.T - C0).toFixed(0)} °C exhaust is too cool to make superheated steam at ${p.Pb} MPa (boils at ${(Ts - C0).toFixed(0)} °C). Lower the steam pressure, or the pressure ratio, or raise the turbine inlet temperature.`);
  const T8 = Math.max(T8w, Ts + 0.01), s = steamPlant(F, pb, pc, T8, p.etaST / 100, p.etaP / 100), hf = F.satP(pb).f.h;
  let y, s5, pp = { T: Ts, h: hf, boil: true };
  if (p.Tstack) { s5 = A.st(1e5, p.Tstack); y = (g.s4.h - s5.h) / (s.s3.h - s.s2.h); }
  else { // the gas must stay at least the pinch above the water everywhere from feedwater inlet to the start of boiling
    let lim = Infinity; for (const [T, h] of [[Ts, hf], ...liquidLine(F, pb, Ts).filter((w) => w[0] > s.s2.T && w[0] < Ts), [s.s2.T, s.s2.h]]) { const v = (g.s4.h - A.h(T + p.pin)) / (s.s3.h - h); if (v < lim - 1e-9) { lim = v; pp = { T, h, boil: T === Ts }; } }
    y = Math.max(lim, 1e-4); s5 = A.ph(1e5, g.s4.h - y * (s.s3.h - s.s2.h)); }
  const S = Object.fromEntries(Object.entries({ 1: g.s1, '2s': g.s2s, 2: g.s2, 3: g.s3, '4s': g.s4s, 4: g.s4, 5: s5, 6: s.s1, 7: s.s2, 8: s.s3, 9: s.s4, '9s': s.s4s }).map(([k, v]) => [k, conv(v)]));
  const wgt = S[3].h - S[4].h, wgc = S[2].h - S[1].h, wg = wgt - wgc, qin = S[3].h - S[2].h, qrec = S[4].h - S[5].h, qst = S[5].h - S[1].h;
  const wsk = (S[8].h - S[9].h) - (S[7].h - S[6].h), ws = y * wsk, qc = y * (S[9].h - S[6].h), w = wg + ws, x = quality(S[9]);
  if (!bad.length && qst < 0) bad.push('The feedwater is so cold that the stack gas would leave below the outside air temperature. Raise the condenser pressure or the pinch.');
  if (!bad.length) {
    if (x < 88) warn.push(`Steam-turbine exit quality is ${x.toFixed(1)}%, below the usual 88% limit. Lower the steam pressure or raise the exhaust temperature.`);
    if (!pp.boil) warn.push(`The tightest point of the HRSG is in the feedwater heater, where the water is at ${(pp.T - C0).toFixed(0)} °C, not at the start of boiling.`);
    if (S[5].T < 363) warn.push(`Stack gas at ${(S[5].T - C0).toFixed(0)} °C is below about 90 °C, where acid and water can condense in the stack.`);
  }
  // HRSG temperature-heat profile, heat counted from the steam-turbine end (hot end = 0%)
  const Q = qrec, hg = F.satP(pb).g.h / 1e3, hF = hf / 1e3, tq = { gas: [], steam: [] };
  if (!lite) for (const q of lin(0, 1, 25)) tq.gas.push([q * 100, A.Th((S[4].h - q * Q) * 1e3)]);
  if (!lite) {
  const hs = [...lin(S[8].h, hg, 10), ...lin(hF, S[7].h, 10)];
  hs.forEach((h, i) => tq.steam.push([(S[8].h - h) * y / Q * 100, i === 9 || i === 10 ? Ts : F.ph(pb, h * 1e3).T]));
  const qp = (S[8].h - pp.h / 1e3) * y / Q * 100; tq.pinch = [qp, pp.T, A.Th((S[4].h - qp / 100 * Q) * 1e3)];
  }
  const sh = (a) => a.map((q) => ({ ...q, S: S[7].s + (q.s - S[5].s) / y, gas: true })); // entropy per kg of steam, datum shifted so that 5 sits above 7
  for (const k of ['1', '2s', '2', '3', '4s', '4', '5']) Object.assign(S[k], sh([S[k]])[0]);
  return { S, bad, warn, y, tq, pp, Tsat: Ts, out: { eta: w / qin * 100, etaG: wg / qin * 100, etaS: wsk / (S[8].h - S[7].h) * 100, w, wg, ws, shG: wg / w * 100, shS: ws / w * 100, qrec, qst, qc, qin, eps: qrec / (S[4].h - S[1].h) * 100, Tst: S[5].T - C0, x9: x, y: y, T8: S[8].T - C0, W: p.m * w / 1e3 },
    procs: lite ? [] : [
      { a: '1', b: '2', type: 'wi', comp: 'comp', label: 'Compression', pts: sh(squeeze(A, S[1], S[2])) },
      { a: '2', b: '3', type: 'qi', comp: 'burn', label: 'Combustion', pts: sh(gasBar(A, S[2].p * 1e3, S[2], S[3])) },
      { a: '3', b: '4', type: 'wo', comp: 'turb', label: 'Gas turbine', pts: sh(squeeze(A, S[3], S[4])) },
      { a: '4', b: '5', type: 'qi', comp: 'hrsg', label: 'Heat recovery', pts: sh(gasBar(A, 1e5, S[4], S[5])) },
      { a: '5', b: '1', type: 'qo', comp: 'stack', label: 'Stack loss', pts: sh(gasBar(A, 1e5, S[5], S[1])) },
      { a: '6', b: '7', type: 'wi', comp: 'pump', label: 'Pumping', pts: [S[6], S[7]] },
      { a: '7', b: '8', type: 'qi', comp: 'hrsg', label: 'Steam raising', pts: realBar(F, pb, S[7], S[8]) },
      { a: '8', b: '9', type: 'wo', comp: 'sturb', label: 'Steam turbine', pts: squeeze(F, S[8], S[9]) },
      { a: '9', b: '6', type: 'qo', comp: 'cond', label: 'Condenser', pts: realBar(F, pc, S[9], S[6]) }],
    ideal: [],
    split: [{ label: 'Gas net work', v: wg, type: 'wo' }, { label: 'Steam net work', v: ws, type: 'wo2' }, { label: 'Condenser heat', v: qc, type: 'qo' }, { label: 'Stack loss', v: qst, type: 'qo2' }], total: qin };
}

/* ---------------- Vapour compression ---------------- */
function solveVCR(p, lite) {
  const F = fluid(p.fluid || 'R134a'), Te = p.Te + C0, Tc = p.Tc + C0, E = F.satT(Te), K = F.satT(Tc), bad = [], warn = [];
  const s1 = p.sup > 0 ? F.pT(E.p, Te + p.sup, 'g') : F.mix(E, 1), s2s = F.ps(K.p, s1.s), s2 = F.ph(K.p, s1.h + (s2s.h - s1.h) / (p.etaC / 100));
  const s3 = p.sub > 0 ? F.pT(K.p, Tc - p.sub, 'l') : F.mix(K, 0), s4 = F.ph(E.p, s3.h);
  const S = Object.fromEntries(Object.entries({ 1: s1, '2s': s2s, 2: s2, 3: s3, 4: s4 }).map(([k, v]) => [k, conv(v)]));
  const wc = S[2].h - S[1].h, qL = S[1].h - S[4].h, qH = S[2].h - S[3].h, cop = qL / wc, carnot = Te / (Tc - Te);
  const m = p.hold === 'm' ? p.mr : p.QL / qL, QL = m * qL;
  if (S[1].p < 101.3) warn.push(`Evaporator pressure is ${S[1].p.toFixed(0)} kPa, below atmospheric: a leak would pull air into the system.`);
  if (S[2].T - C0 > 120) warn.push(`Discharge temperature is ${(S[2].T - C0).toFixed(0)} °C. Lubricating oil starts to break down above about 120 °C.`);
  if (cop > carnot) warn.push('Superheat and subcooling are larger than the temperature lift here, so the Carnot COP based on evaporator and condenser temperature is no longer an upper limit.');
  if (S[2].x !== undefined && S[2].x < 1) warn.push('The vapour partly condenses inside the compressor. Add a few kelvin of superheat.');
  if (S[2].p / S[1].p > 8) warn.push(`Pressure ratio is ${(S[2].p / S[1].p).toFixed(1)}: two-stage compression is usually worth it here.`);
  const path = (a, b) => lin(0, 1, 14).map((f) => i01(f, a, b) || conv(F.ph(Math.exp(Math.log(a.p) + f * Math.log(b.p / a.p)) * 1e3, a.h * 1e3)));
  return { S, bad, warn, out: { cop, wc, QL, m: m * 1e3, qL, qH, QH: m * qH, W: m * wc, TR: QL / 3.517, T2: S[2].T - C0, pr: S[2].p / S[1].p, lift: p.Tc - p.Te, carnot, eta2: cop / carnot * 100 },
    procs: lite ? [] : [
      { a: '1', b: '2', type: 'wi', comp: 'comp', label: 'Compression', pts: squeeze(F, S[1], S[2]) },
      { a: '2', b: '3', type: 'qo', comp: 'cond', label: 'Condenser', pts: realBar(F, K.p, S[2], S[3]) },
      { a: '3', b: '4', type: 'th', comp: 'valve', label: 'Throttling', pts: path(S[3], S[4]) },
      { a: '4', b: '1', type: 'qi', comp: 'evap', label: 'Evaporator', pts: realBar(F, E.p, S[4], S[1]) }],
    ideal: [['1', '2s']],
    split: [{ label: 'Heat from cold space', v: qL, type: 'qi' }, { label: 'Compressor work', v: wc, type: 'wi' }], total: qH };
}

const CORE = {
  brayton: {
    id: 'brayton', name: 'Brayton', sub: 'Gas turbine', fluid: 'Air', tUnit: 'K', solve: solveBrayton, y2: 'pv',
    params: [...gasP,
      P('etaC', 'Compressor efficiency', '\\eta_c', '%', 70, 100, 1, 85, [75, 95]), P('etaT', 'Turbine efficiency', '\\eta_t', '%', 70, 100, 1, 87, [75, 95]),
      P('T1', 'Ambient temperature', 'T_1', 'K', 273, 325, 1, 300, [280, 320], { adv: 1 }), P('m', 'Air flow', '\\dot m', 'kg/s', 1, 500, 1, 100, [10, 500], { adv: 1 })],
    options: [CP],
    outputs: [O('eta', 'Thermal efficiency', '\\eta_{th}', '%', 1, { main: 1 }), O('wnet', 'Net specific work', 'w_{net}', 'kJ/kg', 1, { main: 1 }), O('bwr', 'Back-work ratio', 'r_{bw}', '%', 1, { main: 1, low: 1 }), O('qin', 'Heat input', 'q_{in}', 'kJ/kg', 1, { main: 1, neu: 1 }),
      O('wt', 'Turbine work', 'w_t', 'kJ/kg', 1), O('wc', 'Compressor work', 'w_c', 'kJ/kg', 1, { low: 1 }), O('qout', 'Exhaust heat', 'q_{out}', 'kJ/kg', 1, { low: 1 }), O('T4', 'Exhaust temperature', 'T_4', 'K', 0, { neu: 1 }), O('W', 'Net power', '\\dot W_{net}', 'MW', 2)],
    best: 'wnet', plots: ['eta', 'wnet', 'bwr', 'qin'], fam: 'T3',
    presets: [['Baseline', {}], ['Al-Ahsa summer, 46 °C', { T1: 319 }], ['High firing', { T3: 1600, rp: 20 }], ['Worn machine', { etaC: 76, etaT: 78 }]],
    assume: ['Air-standard, steady flow; kinetic and potential energy neglected', 'Air is an ideal gas; compressor inlet at 100 kPa', 'No pressure drop in the combustor or the exhaust', 'Combustion is modelled as external heat addition; blade cooling air is ignored'],
    why: {
      rp: 'A higher pressure ratio raises the average temperature of heat addition, so efficiency climbs. But the air also leaves the compressor hotter, which leaves less room for heat before the T₃ limit, so net work rises to a peak and then falls. With real component losses, efficiency peaks too.',
      T3: 'A hotter turbine inlet makes the turbine produce more work while the compressor work stays the same. Net work rises almost linearly and the back-work ratio drops.',
      etaC: 'A better compressor needs less work for the same pressure ratio. The air leaves it cooler, so heat input rises slightly, but the saved work wins and efficiency improves.',
      etaT: 'Every point of turbine efficiency goes straight to net work, because heat input does not change. Net work is a small difference of two large numbers, so it reacts strongly.',
      T1: 'Hot inlet air takes more work to compress. This is why gas turbines in Saudi Arabia lose output in summer, and why inlet-air cooling pays off there.', m: 'Air flow scales the power only. Every per-kilogram result stays the same.' } },
  rankine: {
    id: 'rankine', name: 'Rankine', sub: 'Steam power', fluid: 'Water', tUnit: 'C', solve: solveRankine, y2: 'hs',
    params: [P('Pb', 'Boiler pressure', 'P_3', 'MPa', 1, 16, 0.25, 6, [3, 15]), P('T3', 'Turbine inlet temperature', 'T_3', '°C', 300, 650, 5, 500, [400, 600]), P('Pc', 'Condenser pressure', 'P_4', 'kPa', 4, 50, 0.5, 10, [5, 20]),
      P('etaT', 'Turbine efficiency', '\\eta_t', '%', 70, 100, 1, 87, [75, 95], { adv: 1 }), P('etaP', 'Pump efficiency', '\\eta_p', '%', 60, 100, 1, 85, [70, 95], { adv: 1 }), P('m', 'Steam flow', '\\dot m', 'kg/s', 1, 500, 1, 100, [10, 500], { adv: 1 })],
    options: [],
    outputs: [O('eta', 'Thermal efficiency', '\\eta_{th}', '%', 1, { main: 1 }), O('wnet', 'Net specific work', 'w_{net}', 'kJ/kg', 1, { main: 1 }), O('wt', 'Turbine work', 'w_t', 'kJ/kg', 1, { main: 1 }), O('x4', 'Turbine-exit quality', 'x_4', '%', 1, { main: 1, limit: 88 }),
      O('qin', 'Heat input', 'q_{in}', 'kJ/kg', 1, { neu: 1 }), O('qout', 'Condenser heat', 'q_{out}', 'kJ/kg', 1, { low: 1 }), O('wp', 'Pump work', 'w_p', 'kJ/kg', 2, { low: 1 }), O('bwr', 'Back-work ratio', 'r_{bw}', '%', 2, { low: 1 }), O('ssc', 'Steam rate', 'SSC', 'kg/kWh', 2, { low: 1 }), O('W', 'Net power', '\\dot W_{net}', 'MW', 1)],
    best: 'eta', plots: ['eta', 'wnet', 'wt', 'x4'], fam: 'T3',
    presets: [['Baseline', {}], ['Hot-day condenser, 20 kPa', { Pc: 20 }], ['High pressure, 15 MPa', { Pb: 15, T3: 600 }], ['Wet exhaust', { Pb: 15, T3: 420 }]],
    assume: ['Steady flow; kinetic and potential energy neglected', 'Saturated liquid leaves the condenser', 'No pressure drop in the boiler, condenser or pipes', 'Adiabatic turbine and pump with fixed isentropic efficiencies'],
    why: {
      Pb: 'A higher boiler pressure raises the boiling temperature, so heat goes in at a higher average temperature and efficiency climbs. The expansion line also shifts left on the T–s diagram, so the steam leaves the turbine wetter.',
      T3: 'More superheat helps twice: heat goes in at a higher average temperature, and the steam leaves the turbine drier. The limit is the boiler tube and blade material, about 600 °C.',
      Pc: 'A higher condenser pressure means heat is rejected at a higher temperature, so work and efficiency fall. Hot cooling water in summer causes exactly this. The exit quality does improve slightly.',
      etaT: 'Turbine losses turn work into entropy. The steam leaves with more enthalpy: drier, but with less work taken out.', etaP: 'Pump work is tiny for a liquid, so pump efficiency hardly moves the cycle.', m: 'Steam flow scales the power only. Every per-kilogram result stays the same.' } },
  combined: {
    id: 'combined', name: 'Combined', sub: 'Gas and steam', fluid: 'Air + water', tUnit: 'K', solve: solveCombined, y2: 'tq',
    params: [P('rp', 'Gas pressure ratio', 'r_p', '', 4, 25, 0.5, 12, [8, 20]), P('T3', 'Gas turbine inlet temp.', 'T_3', 'K', 1000, 1700, 10, 1400, [1100, 1500]), P('Pb', 'Steam pressure', 'P_8', 'MPa', 1, 14, 0.25, 6, [3, 12]),
      P('pin', 'HRSG pinch', '\\Delta T_{pp}', 'K', 3, 60, 1, 10, [5, 40]),
      P('app', 'Superheater approach', '\\Delta T_{app}', 'K', 10, 80, 5, 30, [10, 60], { adv: 1 }), P('Tsm', 'Max steam temperature', 'T_{8,max}', '°C', 400, 620, 5, 565, [450, 600], { adv: 1 }), P('Pc', 'Condenser pressure', 'P_9', 'kPa', 4, 50, 0.5, 10, [5, 20], { adv: 1 }),
      P('etaC', 'Compressor efficiency', '\\eta_c', '%', 70, 100, 1, 85, [75, 95], { adv: 1 }), P('etaT', 'Gas turbine efficiency', '\\eta_t', '%', 70, 100, 1, 87, [75, 95], { adv: 1 }), P('etaST', 'Steam turbine efficiency', '\\eta_{st}', '%', 70, 100, 1, 87, [75, 95], { adv: 1 }), P('etaP', 'Pump efficiency', '\\eta_p', '%', 60, 100, 1, 85, [70, 95], { adv: 1 }),
      P('T1', 'Ambient temperature', 'T_1', 'K', 273, 325, 1, 300, [280, 320], { adv: 1 }), P('m', 'Air flow', '\\dot m_g', 'kg/s', 1, 900, 1, 400, [50, 900], { adv: 1 })],
    options: [CP],
    outputs: [O('eta', 'Overall efficiency', '\\eta_{cc}', '%', 1, { main: 1 }), O('shS', 'Steam power share', '\\dot W_s/\\dot W', '%', 1, { main: 1, neu: 1 }), O('qrec', 'Recovered heat', 'q_{rec}', 'kJ/kg', 1, { main: 1 }), O('qst', 'Exhaust loss', 'q_{stack}', 'kJ/kg', 1, { main: 1, low: 1 }),
      O('shG', 'Gas power share', '\\dot W_g/\\dot W', '%', 1, { neu: 1 }), O('w', 'Total net work', 'w_{net}', 'kJ/kg', 1), O('wg', 'Gas net work', 'w_g', 'kJ/kg', 1), O('ws', 'Steam net work', 'w_s', 'kJ/kg', 1), O('etaG', 'Gas turbine alone', '\\eta_{g}', '%', 1), O('etaS', 'Steam cycle alone', '\\eta_{s}', '%', 1), O('eps', 'Heat-recovery effectiveness', '\\varepsilon', '%', 1), O('Tst', 'Stack temperature', 'T_5', '°C', 0, { neu: 1 }), O('T8', 'Steam temperature', 'T_8', '°C', 0, { neu: 1 }), O('x9', 'Steam exit quality', 'x_9', '%', 1, { limit: 88 }), O('y', 'Steam-to-air ratio', 'y', '', 4, { neu: 1 }), O('qin', 'Heat input', 'q_{in}', 'kJ/kg', 1, { neu: 1 }), O('W', 'Net power', '\\dot W_{net}', 'MW', 1)],
    best: 'eta', plots: ['eta', 'shS', 'qrec', 'qst'], fam: 'T3',
    presets: [['Baseline', {}], ['Al-Ahsa summer, 46 °C', { T1: 319 }], ['Tight pinch, 5 K', { pin: 5 }], ['Loose pinch, 40 K', { pin: 40 }]],
    assume: ['Gas side: air-standard with ideal-gas air, compressor inlet at 100 kPa', 'Single-pressure HRSG, adiabatic, no pressure drop on either side', 'Steam leaves the HRSG at the exhaust temperature minus the approach, capped at the maximum steam temperature', 'Steam flow is the most that keeps the pinch temperature difference everywhere in the HRSG; the tightest point is normally the start of boiling', 'Saturated liquid leaves the condenser'],
    why: {
      rp: 'A higher pressure ratio makes the gas turbine more efficient but its exhaust cooler, so less steam can be raised. That is why a combined cycle runs best at a lower pressure ratio than a gas turbine alone.',
      T3: 'A hotter turbine inlet lifts both cycles: more gas-turbine work, and hotter exhaust that raises more and better steam.',
      Pb: 'A higher steam pressure makes the steam cycle more efficient, but water then boils at a higher temperature, so the gas leaves the HRSG hotter and less heat is recovered. The two effects pull against each other.',
      pin: 'A smaller pinch needs a larger HRSG but recovers more exhaust heat, so there is more steam and a smaller stack loss. This is the direct way to see the value of better heat recovery.',
      app: 'A smaller approach gives hotter steam, but slightly less of it.', Tsm: 'The cap protects the steam turbine. It only matters when the exhaust is hotter than the cap plus the approach.', Pc: 'A higher condenser pressure cuts the steam cycle’s work. The gas side does not notice.',
      etaC: 'A better compressor raises gas-turbine work directly.', etaT: 'A better gas turbine takes more work out, and leaves cooler exhaust for the steam cycle.', etaST: 'Better steam expansion adds work at no extra fuel.', etaP: 'Pump work is small, so this barely matters.', T1: 'Hot inlet air takes more work to compress, so the gas turbine loses output. The exhaust temperature depends on T₃ and the pressure ratio, so the steam cycle keeps its output and softens the loss.', m: 'Air flow scales the power only.' } },
  vcr: {
    id: 'vcr', name: 'Refrigeration', sub: 'Vapour compression', fluid: 'R134a', tUnit: 'C', solve: solveVCR, y2: 'ph',
    params: [P('Te', 'Evaporator temperature', 'T_e', '°C', -30, 15, 1, -5, [-15, 10]), P('Tc', 'Condenser temperature', 'T_c', '°C', 25, 65, 1, 40, [30, 55]), P('etaC', 'Compressor efficiency', '\\eta_c', '%', 60, 100, 1, 80, [70, 90]),
      P('QL', 'Cooling capacity', '\\dot Q_L', 'kW', 1, 200, 1, 10, [5, 100], { when: ['hold', 'Q'], nosweep: 1 }), P('mr', 'Refrigerant flow', '\\dot m', 'kg/s', 0.005, 1, 0.005, 0.07, [0.02, 0.2], { when: ['hold', 'm'], nosweep: 1 }),
      P('sup', 'Superheat', '\\Delta T_{sh}', 'K', 0, 25, 1, 0, [0, 15], { adv: 1 }), P('sub', 'Subcooling', '\\Delta T_{sc}', 'K', 0, 15, 1, 0, [0, 10], { adv: 1 })],
    options: [{ k: 'fluid', label: 'Refrigerant', def: 'R134a', opts: [['R134a', 'R-134a'], ['R1234yf', 'R-1234yf'], ['R290', 'R-290 propane'], ['R600a', 'R-600a isobutane'], ['Ammonia', 'R-717 ammonia']] }, { k: 'hold', label: 'Hold fixed', def: 'Q', opts: [['Q', 'Cooling capacity'], ['m', 'Refrigerant flow']] }],
    outputs: [O('cop', 'COP', '\\mathrm{COP}_R', '', 2, { main: 1 }), O('wc', 'Compressor work', 'w_c', 'kJ/kg', 1, { main: 1, low: 1 }), O('QL', 'Cooling capacity', '\\dot Q_L', 'kW', 2, { main: 1 }), O('m', 'Refrigerant flow', '\\dot m', 'g/s', 1, { main: 1, neu: 1 }),
      O('W', 'Compressor power', '\\dot W_c', 'kW', 2, { low: 1 }), O('qL', 'Refrigerating effect', 'q_L', 'kJ/kg', 1), O('QH', 'Condenser heat', '\\dot Q_H', 'kW', 2, { neu: 1 }), O('TR', 'Capacity in tons', '\\dot Q_L', 'TR', 2), O('lift', 'Temperature lift', 'T_c-T_e', 'K', 0, { neu: 1 }), O('pr', 'Pressure ratio', 'P_2/P_1', '', 2, { low: 1 }), O('T2', 'Discharge temperature', 'T_2', '°C', 1, { low: 1 }), O('carnot', 'Carnot COP', '\\mathrm{COP}_C', '', 2), O('eta2', 'Second-law efficiency', '\\eta_{II}', '%', 1)],
    best: 'cop', plots: ['cop', 'wc', 'QL', 'm'], plotsHoldQ: ['cop', 'wc', 'W', 'm'], plotsHoldM: ['cop', 'wc', 'QL', 'W'], fam: 'Tc',
    presets: [['Baseline', {}], ['Air conditioning', { Te: 7, Tc: 45 }], ['Saudi summer, 55 °C condenser', { Te: 5, Tc: 55 }], ['Cold store', { Te: -15, Tc: 40 }]],
    assume: ['Steady flow; kinetic and potential energy neglected', 'No pressure drop in the evaporator, condenser or lines', 'Adiabatic compressor with a fixed isentropic efficiency', 'Throttling valve is isenthalpic: h₄ = h₃'],
    why: {
      Te: 'A warmer evaporator cuts the temperature lift, so each kilogram needs less compressor work while its cooling effect grows a little. COP rises quickly.',
      Tc: 'A hotter condenser raises the discharge pressure: more work per kilogram, and more flash vapour after the valve, so less cooling. This is the Saudi summer penalty for air-cooled condensers.',
      etaC: 'Compressor losses end up as hotter discharge gas. The cooling effect per kilogram does not change, so COP is directly proportional to compressor efficiency.',
      sup: 'Superheat protects the compressor from liquid. Its effect on COP is small and depends on the refrigerant.', sub: 'Subcooling means less flash vapour after the valve: more cooling for the same compressor work, so it is free COP.',
      QL: 'Capacity scales the flow and the power. COP stays the same.', mr: 'Flow scales the capacity and the power. COP stays the same.' } },
};
Object.assign(CORE.brayton, { name: 'Brayton', sub: 'Simple gas turbine' }); Object.assign(CORE.rankine, { sub: 'Simple steam plant', dome: () => 'Water' });
Object.assign(CORE.combined, { name: 'Combined cycle', sub: 'Gas turbine with steam bottoming', dome: () => 'Water', shift: true }); Object.assign(CORE.vcr, { name: 'Vapour compression', sub: 'Single-stage refrigerator', dome: (p) => p.fluid });
export const CYCLES = { ...CORE, ...GAS, ...STEAM, ...REF };
export const GROUPS = [
  { id: 'gas', name: 'Air and gas', note: 'The fluid stays a gas all the way round', cycles: ['otto', 'diesel', 'dual', 'stirling', 'ericsson', 'brayton', 'regen', 'irr', 'jet', 'airref'] },
  { id: 'steam', name: 'Water and steam', note: 'Water boils and condenses in the loop', cycles: ['rankine', 'reheat', 'fwh', 'cogen'] },
  { id: 'ref', name: 'Refrigerants', note: 'R-134a and four others move heat uphill', cycles: ['vcr', 'flash', 'cascade'] },
  { id: 'two', name: 'Gas and steam', note: 'Two working fluids in one plant', cycles: ['combined'] }];
GROUPS.forEach((g) => g.cycles.forEach((c) => { CYCLES[c].id = c; CYCLES[c].grp = g.id; }));
export const defaults = (id) => { const c = CYCLES[id], o = {}; c.params.forEach((p) => o[p.k] = p.def); c.options.forEach((q) => o[q.k] = q.def); return o; };
export function solve(id, p, lite) { try { const r = CYCLES[id].solve(p, lite); if (!Object.values(r.out).every(Number.isFinite)) r.bad.push('These inputs have no physical solution.'); return r; } catch (e) { return { bad: ['These inputs have no physical solution.'], warn: [], out: {}, S: {}, procs: [], split: [], err: e }; } }
export function sweep(id, p, key, from, to, n) { return lin(from, to, n).map((x) => { const r = solve(id, { ...p, [key]: x }, true); return { x, ok: !r.bad.length, warn: r.warn.length > 0, out: r.out }; }); }
export function dome(key) { // saturation line, liquid then vapour
  const F = fluid(key), lo = key === 'Water' ? 274 : 233.15 - 5, f = [], g = [];
  for (const u of lin(0, 1, 60)) { const T = lo + (F.Tc * 0.9985 - lo) * (1 - (1 - u) ** 2), S = F.satT(T); f.push(conv(S.f)); g.push(conv(S.g)); }
  const a = f.at(-1), b = g.at(-1), m = (k) => (a[k] + b[k]) / 2;
  return [...f, { T: F.Tc, p: F.pc / 1e3, h: m('h'), s: m('s'), v: m('v') }, ...g.reverse()];
}
// published worked examples the solver is checked against
const tsat = (kPa) => fluid('R134a').satP(kPa * 1e3).T - C0;
export const CHECKS = [
  { c: 'brayton', t: 'Ideal gas turbine', d: 'rₚ 8, 300 K to 1300 K', p: { rp: 8, T3: 1300, etaC: 100, etaT: 100, T1: 300 }, e: { eta: [42.6, 0.5], bwr: [40.3, 0.5] } },
  { c: 'brayton', t: 'Real gas turbine', d: 'same, η꜀ 80%, ηₜ 85%', p: { rp: 8, T3: 1300, etaC: 80, etaT: 85, T1: 300 }, e: { eta: [26.6, 0.5], wnet: [210.4, 1.5], bwr: [59.2, 0.5] } },
  { c: 'rankine', t: 'Simple ideal Rankine', d: '3 MPa, 350 °C, 75 kPa', p: { Pb: 3, T3: 350, Pc: 75, etaT: 100, etaP: 100 }, e: { eta: [26.0, 0.3], x4: [88.6, 0.3] } },
  { c: 'rankine', t: 'Lower condenser pressure', d: '3 MPa, 350 °C, 10 kPa', p: { Pb: 3, T3: 350, Pc: 10, etaT: 100, etaP: 100 }, e: { eta: [33.4, 0.3], x4: [81.3, 0.3] } },
  { c: 'rankine', t: 'More superheat', d: '3 MPa, 600 °C, 10 kPa', p: { Pb: 3, T3: 600, Pc: 10, etaT: 100, etaP: 100 }, e: { eta: [37.3, 0.3], x4: [91.5, 0.3] } },
  { c: 'rankine', t: 'High boiler pressure', d: '15 MPa, 600 °C, 10 kPa', p: { Pb: 15, T3: 600, Pc: 10, etaT: 100, etaP: 100 }, e: { eta: [43.0, 0.3], x4: [80.4, 0.3] } },
  { c: 'combined', t: 'Gas–steam combined cycle', d: '7 MPa, 500 °C steam, 450 K stack', p: { rp: 8, T3: 1300, etaC: 80, etaT: 85, T1: 300, Pb: 7, Tsm: 500, Pc: 5, etaST: 100, etaP: 100, Tstack: 450 }, e: { eta: [48.7, 0.6], y: [0.131, 0.002] } },
  { c: 'vcr', t: 'Ideal R-134a refrigerator', d: '0.14 to 0.8 MPa, 0.05 kg/s', p: () => ({ Te: tsat(140), Tc: tsat(800), etaC: 100, hold: 'm', mr: 0.05 }), e: { cop: [3.97, 0.04], QL: [7.18, 0.05], W: [1.81, 0.03] } },
];
CHECKS.push(
  { c: 'otto', t: 'Ideal Otto engine', d: 'r 8, 290 K, 800 kJ/kg', p: { r: 8, T1: 290, qin: 800 }, e: { eta: [52.3, 0.4], wnet: [418.2, 3], mep: [574, 5] } },
  { c: 'diesel', t: 'Ideal Diesel engine', d: 'r 18, cutoff 2, constant cp', p: { r: 18, rc: 2, T1: 300, cp: 'cst' }, e: { eta: [63.2, 0.2] } },
  { c: 'regen', t: 'Gas turbine with regenerator', d: 'rₚ 8, 1300 K, ε 80%', p: { rp: 8, T3: 1300, eps: 80, etaC: 80, etaT: 85, T1: 300 }, e: { eta: [36.9, 0.5] } },
  { c: 'irr', t: 'Intercooling and reheat, ideal regenerator', d: 'rₚ 8, 300 K to 1300 K', p: { rp: 8, T3: 1300, eps: 100, etaC: 100, etaT: 100, T1: 300 }, e: { eta: [69.6, 0.5], bwr: [30.4, 0.5] } },
  { c: 'irr', t: 'The same without a regenerator', d: 'ε 0%', p: { rp: 8, T3: 1300, eps: 0, etaC: 100, etaT: 100, T1: 300 }, e: { eta: [35.8, 0.5] } },
  { c: 'jet', t: 'Ideal turbojet', d: '259 m/s, 34.5 kPa, 233 K, rₚ 10', p: { V1: 259.1, P1: 34.47, T1: 233.3, rp: 10, T4: 1366.5, etaC: 100, etaT: 100, cp: 'cst' }, e: { eta: [22.5, 0.4] } },
  { c: 'reheat', t: 'Ideal reheat Rankine', d: '15 MPa, 600 °C, reheat at 4 MPa', p: { Pb: 15, T3: 600, Prh: 4, T5: 600, Pc: 10, etaT: 100, etaP: 100 }, e: { eta: [45.0, 0.3], x6: [89.6, 0.3] } },
  { c: 'fwh', t: 'Ideal regenerative Rankine', d: '15 MPa, 600 °C, heater at 1.2 MPa', p: { Pb: 15, T5: 600, Pf: 1.2, Pc: 10, etaT: 100, etaP: 100 }, e: { eta: [46.3, 0.3], y: [22.7, 0.2] } },
  { c: 'cascade', t: 'Two-stage R-134a cascade', d: '0.14, 0.32 and 0.8 MPa', p: () => ({ Te: tsat(140), Tm: tsat(320), Tc: tsat(800), dT: 0, etaC: 100 }), e: { cop: [4.46, 0.05] } },
  { c: 'flash', t: 'Two-stage R-134a with flash chamber', d: '0.14, 0.32 and 0.8 MPa', p: () => ({ Te: tsat(140), Tm: tsat(320), Tc: tsat(800), etaC: 100 }), e: { cop: [4.47, 0.05] } });
export const runCheck = (k) => { const p = { ...defaults(k.c), ...(typeof k.p === 'function' ? k.p() : k.p) }, r = solve(k.c, p); return Object.entries(k.e).map(([q, [ref, tol]]) => ({ q, ref, got: r.out[q], ok: Math.abs(r.out[q] - ref) <= tol })); };
