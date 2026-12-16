import { CYCLES } from './cycles.js';
// Worked solution: every equation in symbols and with the live numbers. Shared by the app and the LaTeX report.
const f = (v, d = 1) => (Object.is(+v.toFixed(d), -0) ? 0 : v).toFixed(d);
const kj = '\\ \\mathrm{kJ/kg}', K = '\\ \\mathrm{K}', pc = '\\%';
const C = (T) => f(T - 273.15, 1) + '\\ ^\\circ\\mathrm{C}';
export function steps(id, p, r) {
  if (CYCLES[id].steps) return CYCLES[id].steps(p, r);
  const S = r.S, o = r.out, h = (k) => f(S[k].h), e = (v) => f(v / 100, 2);
  if (id === 'brayton') return [
    { comp: 'comp', t: 'Compressor, 1 to 2', x: 'Find the isentropic exit at the same entropy, then divide the ideal work by the efficiency.', tex: [
      p.cp === 'cst' ? `T_{2s}=T_1\\,r_p^{(k-1)/k}=${f(p.T1, 0)}\\,(${p.rp})^{0.2857}=${f(S['2s'].T)}${K}` : `s^\\circ(T_{2s})=s^\\circ(T_1)+R\\ln r_p\\;\\Rightarrow\\;T_{2s}=${f(S['2s'].T)}${K}`,
      `w_c=\\frac{h_{2s}-h_1}{\\eta_c}=\\frac{${h('2s')}-${h(1)}}{${e(p.etaC)}}=${f(o.wc)}${kj}`, `h_2=h_1+w_c=${h(2)}${kj},\\quad T_2=${f(S[2].T)}${K}`] },
    { comp: 'burn', t: 'Combustor, 2 to 3', x: 'Heat added at constant pressure.', tex: [`q_{in}=h_3-h_2=${h(3)}-${h(2)}=${f(o.qin)}${kj}`] },
    { comp: 'turb', t: 'Turbine, 3 to 4', x: 'The real turbine delivers a fraction of the isentropic enthalpy drop.', tex: [
      p.cp === 'cst' ? `T_{4s}=\\frac{T_3}{r_p^{(k-1)/k}}=${f(S['4s'].T)}${K}` : `s^\\circ(T_{4s})=s^\\circ(T_3)-R\\ln r_p\\;\\Rightarrow\\;T_{4s}=${f(S['4s'].T)}${K}`,
      `w_t=\\eta_t\\,(h_3-h_{4s})=${e(p.etaT)}\\,(${h(3)}-${h('4s')})=${f(o.wt)}${kj}`, `T_4=${f(S[4].T)}${K}`] },
    { comp: 'cool', t: 'Exhaust, 4 to 1', x: 'The hot exhaust leaves the cycle; fresh air enters at state 1.', tex: [`q_{out}=h_4-h_1=${h(4)}-${h(1)}=${f(o.qout)}${kj}`] },
    { comp: 'gen', t: 'Cycle performance', tex: [`w_{net}=w_t-w_c=${f(o.wt)}-${f(o.wc)}=${f(o.wnet)}${kj}`, `\\eta_{th}=\\frac{w_{net}}{q_{in}}=\\frac{${f(o.wnet)}}{${f(o.qin)}}=${f(o.eta)}${pc}`, `r_{bw}=\\frac{w_c}{w_t}=${f(o.bwr)}${pc}`, `\\dot W_{net}=\\dot m\\,w_{net}=${f(p.m, 0)}\\times${f(o.wnet)}=${f(o.W, 2)}\\ \\mathrm{MW}`] }];
  const xs = (k) => S[k].x !== undefined ? `,\\quad x_{${k}}=${f(S[k].x, 3)}` : `,\\quad T_{${k}}=${C(S[k].T)}\\ (\\text{superheated})`;
  if (id === 'rankine') return [
    { comp: 'pump', t: 'Pump, 1 to 2', x: 'Saturated liquid from the condenser is raised to boiler pressure.', tex: [`h_1=h_f(${p.Pc}\\ \\mathrm{kPa})=${h(1)}${kj}`, `w_p=\\frac{h_{2s}-h_1}{\\eta_p}\\approx\\frac{v_1(P_2-P_1)}{\\eta_p}=\\frac{${f(S[1].v, 5)}\\,(${f(p.Pb * 1e3, 0)}-${p.Pc})}{${e(p.etaP)}}=${f(S[1].v * (p.Pb * 1e3 - p.Pc) / p.etaP * 100, 2)}${kj}`, `h_2=h_1+w_p=${h(2)}${kj}`] },
    { comp: 'boil', t: 'Boiler, 2 to 3', x: 'Liquid is heated, boiled, then superheated at constant pressure.', tex: [`T_{sat}(${p.Pb}\\ \\mathrm{MPa})=${C(r.Tsat)}`, `q_{in}=h_3-h_2=${h(3)}-${h(2)}=${f(o.qin)}${kj}`] },
    { comp: 'turb', t: 'Turbine, 3 to 4', x: 'Expand at constant entropy first, then apply the efficiency.', tex: [`s_{4s}=s_3=${f(S[3].s, 4)}\\ \\mathrm{kJ/kg\\cdot K}\\;\\Rightarrow\\;h_{4s}=${h('4s')}${kj}`, `w_t=\\eta_t\\,(h_3-h_{4s})=${e(p.etaT)}\\,(${h(3)}-${h('4s')})=${f(o.wt)}${kj}`, `h_4=${h(4)}${kj}${xs(4)}`] },
    { comp: 'cond', t: 'Condenser, 4 to 1', x: 'The remaining latent heat goes to the cooling water.', tex: [`q_{out}=h_4-h_1=${h(4)}-${h(1)}=${f(o.qout)}${kj}`] },
    { comp: 'gen', t: 'Cycle performance', tex: [`w_{net}=w_t-w_p=${f(o.wt)}-${f(o.wp, 2)}=${f(o.wnet)}${kj}`, `\\eta_{th}=\\frac{w_{net}}{q_{in}}=\\frac{${f(o.wnet)}}{${f(o.qin)}}=${f(o.eta)}${pc}`, `\\dot W_{net}=\\dot m\\,w_{net}=${f(p.m, 0)}\\times${f(o.wnet)}=${f(o.W)}\\ \\mathrm{MW}`] }];
  if (id === 'combined') return [
    { comp: 'comp', t: 'Compressor, 1 to 2', tex: [`w_c=\\frac{h_{2s}-h_1}{\\eta_c}=\\frac{${h('2s')}-${h(1)}}{${e(p.etaC)}}=${f(S[2].h - S[1].h)}${kj}`] },
    { comp: 'burn', t: 'Combustor, 2 to 3', x: 'The only fuel in the whole plant goes in here.', tex: [`q_{in}=h_3-h_2=${h(3)}-${h(2)}=${f(o.qin)}${kj}`] },
    { comp: 'turb', t: 'Gas turbine, 3 to 4', tex: [`w_{gt}=\\eta_t\\,(h_3-h_{4s})=${e(p.etaT)}\\,(${h(3)}-${h('4s')})=${f(S[3].h - S[4].h)}${kj}`, `w_g=w_{gt}-w_c=${f(o.wg)}${kj},\\quad T_4=${f(S[4].T)}${K}`] },
    { comp: 'hrsg', t: 'Heat-recovery steam generator, 4 to 5 and 7 to 8', x: 'An energy balance from the hot end to the pinch point gives the steam made per kilogram of air.', tex: [`T_8=\\min(T_4-\\Delta T_{app},\\,T_{8,max})=${C(S[8].T)}`, r.pp.boil ? `T_{pp}=T_{sat}(P_8)+\\Delta T_{pp}=${f(r.Tsat)}+${p.pin}=${f(r.Tsat + p.pin)}${K}` : `T_{pp}=T_w+\\Delta T_{pp}=${f(r.pp.T)}+${p.pin}=${f(r.pp.T + p.pin)}${K}`, `y=\\frac{\\dot m_s}{\\dot m_g}=\\frac{h_4-h_g(T_{pp})}{h_8-${r.pp.boil ? 'h_f(P_8)' : 'h_w'}}=${f(r.y, 4)}`, `q_{rec}=h_4-h_5=y\\,(h_8-h_7)=${f(o.qrec)}${kj},\\quad T_5=${C(S[5].T)}`] },
    { comp: 'stack', t: 'Stack, 5 to 1', x: 'Heat that the steam cycle could not pick up.', tex: [`q_{stack}=h_5-h_1=${h(5)}-${h(1)}=${f(o.qst)}${kj}`, `\\varepsilon=\\frac{h_4-h_5}{h_4-h_1}=${f(o.eps)}${pc}`] },
    { comp: 'sturb', t: 'Steam turbine, 8 to 9', tex: [`w_{st}=\\eta_{st}\\,(h_8-h_{9s})=${e(p.etaST)}\\,(${h(8)}-${h('9s')})=${f(S[8].h - S[9].h)}${kj}${xs(9)}`] },
    { comp: 'pump', t: 'Feed pump, 6 to 7', tex: [`w_p=h_7-h_6=${h(7)}-${h(6)}=${f(S[7].h - S[6].h, 2)}${kj}`] },
    { comp: 'cond', t: 'Condenser, 9 to 6', tex: [`q_{cond}=y\\,(h_9-h_6)=${f(o.y, 4)}\\,(${h(9)}-${h(6)})=${f(o.qc)}${kj}`] },
    { comp: 'gen', t: 'Cycle performance, per kg of air', tex: [`w_s=y\\,(w_{st}-w_p)=${f(o.ws)}${kj}`, `\\eta_{cc}=\\frac{w_g+w_s}{q_{in}}=\\frac{${f(o.wg)}+${f(o.ws)}}{${f(o.qin)}}=${f(o.eta)}${pc}`, `\\text{shares: }\\ \\frac{w_g}{w_{net}}=${f(o.shG)}${pc},\\quad\\frac{w_s}{w_{net}}=${f(o.shS)}${pc}`] }];
  return [
    { comp: 'evap', t: 'Evaporator, 4 to 1', x: 'The refrigerant boils and takes heat from the cold space.', tex: [`P_1=P_{sat}(${p.Te}\\ ^\\circ\\mathrm{C})=${f(S[1].p)}\\ \\mathrm{kPa},\\quad h_1=${h(1)}${kj}`, `q_L=h_1-h_4=${h(1)}-${h(4)}=${f(o.qL)}${kj}`] },
    { comp: 'comp', t: 'Compressor, 1 to 2', x: 'Find the isentropic exit at condenser pressure, then apply the efficiency.', tex: [`P_2=P_{sat}(${p.Tc}\\ ^\\circ\\mathrm{C})=${f(S[2].p)}\\ \\mathrm{kPa}`, `s_{2s}=s_1=${f(S[1].s, 4)}\\ \\mathrm{kJ/kg\\cdot K}\\;\\Rightarrow\\;h_{2s}=${h('2s')}${kj}`, `w_c=\\frac{h_{2s}-h_1}{\\eta_c}=\\frac{${h('2s')}-${h(1)}}{${e(p.etaC)}}=${f(o.wc)}${kj}`, `h_2=${h(2)}${kj},\\quad T_2=${C(S[2].T)}`] },
    { comp: 'cond', t: 'Condenser, 2 to 3', x: 'Heat goes to the surroundings.', tex: [`q_H=h_2-h_3=${h(2)}-${h(3)}=${f(o.qH)}${kj}`] },
    { comp: 'valve', t: 'Expansion valve, 3 to 4', x: 'No work and no heat, so enthalpy stays the same while entropy rises.', tex: [`h_4=h_3=${h(3)}${kj},\\quad x_4=${f(S[4].x ?? 0, 3)}`] },
    { comp: 'gen', t: 'Cycle performance', tex: [p.hold === 'm' ? `\\dot Q_L=\\dot m\\,q_L=${f(p.mr, 3)}\\times${f(o.qL)}=${f(o.QL, 2)}\\ \\mathrm{kW}\\quad(\\dot m\\text{ held fixed})` : `\\dot m=\\frac{\\dot Q_L}{q_L}=\\frac{${f(p.QL, 1)}}{${f(o.qL)}}=${f(o.m / 1e3, 4)}\\ \\mathrm{kg/s}\\quad(\\dot Q_L\\text{ held fixed})`, `\\dot W_c=\\dot m\\,w_c=${f(o.W, 2)}\\ \\mathrm{kW}`, `\\mathrm{COP}_R=\\frac{q_L}{w_c}=\\frac{${f(o.qL)}}{${f(o.wc)}}=${f(o.cop, 2)}`, `\\mathrm{COP}_{Carnot}=\\frac{T_e}{T_c-T_e}=${f(o.carnot, 2)},\\quad\\eta_{II}=${f(o.eta2)}${pc}`] }];
}
