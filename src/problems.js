// Practice problems for every cycle. Each has a statement, the givens and a full worked program in the equation language.
// The same numbers go to the cycle solver, which supplies the answers that students are marked against.
import { CYCLES, defaults, solve } from './cycles.js';
const pc = (v) => +(v / 100).toFixed(4), FN = { Ammonia: 'Ammonia', R134a: 'R134a', R1234yf: 'R1234yf', R290: 'R290', R600a: 'R600a' }, RN = { R134a: 'R-134a', R1234yf: 'R-1234yf', R290: 'R-290 (propane)', R600a: 'R-600a (isobutane)', Ammonia: 'ammonia (R-717)' };
const pctA = (v, k, t) => ({ v, t, get: (r) => r.out[k] / 100, pct: 1 }), A = (v, k, t, u, f = 1) => ({ v, t, u, get: (r) => r.out[k] * f }), ST = (v, i, t, u, off = 0) => ({ v, t, u, get: (r) => r.S[i].T - off });
const gasTop = (p) => `T[1] = ${p.T1} [K]
P[1] = 100 [kPa]
r_p = ${p.rp}
eta_c = ${pc(p.etaC)}
eta_t = ${pc(p.etaT)}`;
const comp = `"Compressor: find the ideal exit first, then use the efficiency"
P[2] = r_p*P[1]
h[1] = Enthalpy(Air, T=T[1])
s[1] = Entropy(Air, T=T[1], P=P[1])
h_2s = Enthalpy(Air, s=s[1], P=P[2])
eta_c = (h_2s - h[1])/(h[2] - h[1])
h[2] = Enthalpy(Air, T=T[2])
s[2] = Entropy(Air, T=T[2], P=P[2])`;
const eng = (givens, heat, tail) => ({ u: 'K', given: (p) => `T[1] = ${p.T1} [K]
P[1] = ${p.P1} [kPa]
r = ${p.r}
${givens(p)}`, body: () => `"1 to 2: isentropic compression"
v[1] = Volume(Air, T=T[1], P=P[1])
u[1] = IntEnergy(Air, T=T[1])
s[1] = Entropy(Air, T=T[1], P=P[1])
v[2] = v[1]/r
s[2] = s[1]
T[2] = Temperature(Air, s=s[2], v=v[2])
P[2] = Pressure(Air, T=T[2], v=v[2])
u[2] = IntEnergy(Air, T=T[2])

${heat}

${tail}` });
const engEnd = (n) => `"${n} to ${n + 1}: isentropic power stroke"
s[${n}] = Entropy(Air, T=T[${n}], P=P[${n}])
s[${n + 1}] = s[${n}]
v[${n + 1}] = v[1]
T[${n + 1}] = Temperature(Air, s=s[${n + 1}], v=v[${n + 1}])
P[${n + 1}] = Pressure(Air, T=T[${n + 1}], v=v[${n + 1}])
u[${n + 1}] = IntEnergy(Air, T=T[${n + 1}])

"Cycle performance"
q_out = u[${n + 1}] - u[1]
w_net = q_in - q_out
eta = w_net/q_in
MEP = w_net/(v[1] - v[2])`;
const engA = [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), A('MEP', 'mep', 'Mean effective pressure', 'kPa')];
const steamA = [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg')];
const turb = (a, b, P, e = 'eta_t') => `h_${b}s = Enthalpy(Water, P=${P}, s=s[${a}])
${e} = (h[${a}] - h[${b}])/(h[${a}] - h_${b}s)`;
const ref1 = (f) => `F$ = '${FN[f]}'`;
export const PROBS = {
  otto: { q: (p) => `An ideal Otto engine has a compression ratio of ${p.r}. Air enters at ${p.T1} K and ${p.P1} kPa, and ${p.qin} kJ/kg of heat is added at constant volume. Use variable specific heats.`, ans: engA, ...eng((p) => `q_in = ${p.qin} [kJ/kg]`, `"2 to 3: heat added at constant volume"
u[3] = u[2] + q_in
v[3] = v[2]
T[3] = Temperature(Air, u=u[3])
P[3] = Pressure(Air, T=T[3], v=v[3])`, engEnd(3)) },
  diesel: { q: (p) => `An ideal Diesel engine has a compression ratio of ${p.r} and a cutoff ratio of ${p.rc}. Air enters at ${p.T1} K and ${p.P1} kPa. Use variable specific heats.`, ans: [...engA, ST('T[3]', 3, 'Temperature after combustion', 'K')], ...eng((p) => `r_c = ${p.rc}`, `"2 to 3: heat added at constant pressure"
P[3] = P[2]
v[3] = r_c*v[2]
T[3] = Temperature(Air, P=P[3], v=v[3])
h[2] = Enthalpy(Air, T=T[2])
h[3] = Enthalpy(Air, T=T[3])
q_in = h[3] - h[2]`, engEnd(3)) },
  dual: { q: (p) => `A dual-cycle engine has a compression ratio of ${p.r}. Combustion first raises the pressure by a factor of ${p.al} at constant volume, then continues at constant pressure with a cutoff ratio of ${p.rc}. Air enters at ${p.T1} K and ${p.P1} kPa.`, ans: engA, ...eng((p) => `alpha = ${p.al}
r_c = ${p.rc}`, `"2 to 3: heat added at constant volume"
P[3] = alpha*P[2]
v[3] = v[2]
T[3] = Temperature(Air, P=P[3], v=v[3])
u[3] = IntEnergy(Air, T=T[3])
h[3] = Enthalpy(Air, T=T[3])

"3 to 4: heat added at constant pressure"
P[4] = P[3]
v[4] = r_c*v[3]
T[4] = Temperature(Air, P=P[4], v=v[4])
h[4] = Enthalpy(Air, T=T[4])
q_in = (u[3] - u[2]) + (h[4] - h[3])`, engEnd(4)) },
  stirling: { u: 'K', q: (p) => `A Stirling engine works with air between ${p.TH} K and ${p.TL} K. The volume ratio is ${p.r} and the regenerator effectiveness is ${p.eps}%. The heater makes up what the regenerator misses.`, ans: [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), A('q_in', 'qin', 'Heat input', 'kJ/kg')], given: (p) => `T_H = ${p.TH} [K]
T_L = ${p.TL} [K]
r = ${p.r}
epsilon = ${pc(p.eps)}`, body: () => `"Gas constant of air"
R_air = R#/MolarMass(Air)

"Isothermal expansion and compression"
w_exp = R_air*T_H*ln(r)
w_comp = R_air*T_L*ln(r)

"Regenerator: at constant volume the gas needs u_H - u_L"
u_H = IntEnergy(Air, T=T_H)
u_L = IntEnergy(Air, T=T_L)
q_reg = epsilon*(u_H - u_L)

"Cycle performance"
q_in = w_exp + (1 - epsilon)*(u_H - u_L)
w_net = w_exp - w_comp
eta = w_net/q_in
eta_Carnot = 1 - T_L/T_H` },
  ericsson: { u: 'K', q: (p) => `An Ericsson cycle works with air between ${p.TH} K and ${p.TL} K. The pressure ratio is ${p.rp} and the regenerator effectiveness is ${p.eps}%.`, ans: [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), A('q_in', 'qin', 'Heat input', 'kJ/kg')], given: (p) => `T_H = ${p.TH} [K]
T_L = ${p.TL} [K]
r_p = ${p.rp}
epsilon = ${pc(p.eps)}`, body: () => `"Gas constant of air"
R_air = R#/MolarMass(Air)

"Isothermal turbine and compressor"
w_t = R_air*T_H*ln(r_p)
w_c = R_air*T_L*ln(r_p)

"Regenerator: at constant pressure the gas needs h_H - h_L"
h_H = Enthalpy(Air, T=T_H)
h_L = Enthalpy(Air, T=T_L)

"Cycle performance"
q_in = w_t + (1 - epsilon)*(h_H - h_L)
w_net = w_t - w_c
eta = w_net/q_in` },
  brayton: { u: 'K', q: (p) => `A gas turbine takes in air at 100 kPa and ${p.T1} K. The pressure ratio is ${p.rp} and the turbine inlet is at ${p.T3} K. The compressor is ${p.etaC}% efficient and the turbine ${p.etaT}%.`, ans: [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), pctA('r_bw', 'bwr', 'Back-work ratio'), ST('T[4]', 4, 'Exhaust temperature', 'K')], given: (p) => `${gasTop(p)}
T[3] = ${p.T3} [K]`, body: () => `${comp}

"Combustor: constant pressure"
P[3] = P[2]
h[3] = Enthalpy(Air, T=T[3])
s[3] = Entropy(Air, T=T[3], P=P[3])
q_in = h[3] - h[2]

"Turbine"
P[4] = P[1]
h_4s = Enthalpy(Air, s=s[3], P=P[4])
eta_t = (h[3] - h[4])/(h[3] - h_4s)
h[4] = Enthalpy(Air, T=T[4])
s[4] = Entropy(Air, T=T[4], P=P[4])

"Cycle performance"
w_c = h[2] - h[1]
w_t = h[3] - h[4]
w_net = w_t - w_c
eta = w_net/q_in
r_bw = w_c/w_t` },
  regen: { u: 'K', q: (p) => `A gas turbine with a regenerator takes in air at 100 kPa and ${p.T1} K. The pressure ratio is ${p.rp}, the turbine inlet is at ${p.T3} K and the regenerator effectiveness is ${p.eps}%. Isentropic efficiencies: compressor ${p.etaC}%, turbine ${p.etaT}%.`, ans: [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), ST('T[5]', 5, 'Air temperature after the regenerator', 'K')], given: (p) => `${gasTop(p)}
T[3] = ${p.T3} [K]
epsilon = ${pc(p.eps)}`, body: () => `${comp}

"Turbine"
P[3] = P[2]
h[3] = Enthalpy(Air, T=T[3])
s[3] = Entropy(Air, T=T[3], P=P[3])
P[4] = P[1]
h_4s = Enthalpy(Air, s=s[3], P=P[4])
eta_t = (h[3] - h[4])/(h[3] - h_4s)
h[4] = Enthalpy(Air, T=T[4])
s[4] = Entropy(Air, T=T[4], P=P[4])

"Regenerator"
epsilon = (h[5] - h[2])/(h[4] - h[2])
P[5] = P[2]
h[5] = Enthalpy(Air, T=T[5])
s[5] = Entropy(Air, T=T[5], P=P[5])

"Cycle performance"
q_in = h[3] - h[5]
w_net = (h[3] - h[4]) - (h[2] - h[1])
eta = w_net/q_in` },
  irr: { u: 'K', q: (p) => `A gas turbine has two compressor stages with intercooling, two turbine stages with reheat, and a regenerator of ${p.eps}% effectiveness. The overall pressure ratio is ${p.rp}, split equally. Air enters both compressors at ${p.T1} K and both turbines at ${p.T3} K. Efficiencies: compressors ${p.etaC}%, turbines ${p.etaT}%.`, ans: [pctA('eta', 'eta', 'Thermal efficiency'), A('w_net', 'wnet', 'Net work', 'kJ/kg'), pctA('r_bw', 'bwr', 'Back-work ratio')], given: (p) => `${gasTop(p)}
T[6] = ${p.T3} [K]
epsilon = ${pc(p.eps)}`, body: () => `"Equal pressure ratio in each stage"
r_stage = sqrt(r_p)
P[2] = r_stage*P[1]
P[4] = r_p*P[1]

"First compressor"
h[1] = Enthalpy(Air, T=T[1])
s[1] = Entropy(Air, T=T[1], P=P[1])
h_2s = Enthalpy(Air, s=s[1], P=P[2])
eta_c = (h_2s - h[1])/(h[2] - h[1])

"Intercooler, then second compressor"
T[3] = T[1]
P[3] = P[2]
h[3] = Enthalpy(Air, T=T[3])
s[3] = Entropy(Air, T=T[3], P=P[3])
h_4s = Enthalpy(Air, s=s[3], P=P[4])
eta_c = (h_4s - h[3])/(h[4] - h[3])

"First turbine"
h[6] = Enthalpy(Air, T=T[6])
s[6] = Entropy(Air, T=T[6], P=P[4])
h_7s = Enthalpy(Air, s=s[6], P=P[2])
eta_t = (h[6] - h[7])/(h[6] - h_7s)

"Reheater, then second turbine"
T[8] = T[6]
h[8] = Enthalpy(Air, T=T[8])
s[8] = Entropy(Air, T=T[8], P=P[2])
h_9s = Enthalpy(Air, s=s[8], P=P[1])
eta_t = (h[8] - h[9])/(h[8] - h_9s)

"Regenerator"
epsilon = (h[5] - h[4])/(h[9] - h[4])

"Cycle performance"
w_c = (h[2] - h[1]) + (h[4] - h[3])
w_t = (h[6] - h[7]) + (h[8] - h[9])
q_in = (h[6] - h[5]) + (h[8] - h[7])
w_net = w_t - w_c
eta = w_net/q_in
r_bw = w_c/w_t` },
  jet: { u: 'K', q: (p) => `A turbojet flies at ${p.V1} m/s where the air is at ${p.P1} kPa and ${p.T1} K. The compressor pressure ratio is ${p.rp} and the turbine inlet is at ${p.T4} K. The compressor is ${p.etaC}% efficient and the turbine ${p.etaT}%. The diffuser and nozzle are ideal.`, ans: [A('V_exit', 'V6', 'Jet speed', 'm/s'), A('F_m', 'F', 'Thrust per kg/s of air', 'N·s/kg'), pctA('eta_P', 'eta', 'Propulsive efficiency')], given: (p) => `T[1] = ${p.T1} [K]
P[1] = ${p.P1} [kPa]
V_1 = ${p.V1} [m/s]
r_p = ${p.rp}
T[4] = ${p.T4} [K]
eta_c = ${pc(p.etaC)}
eta_t = ${pc(p.etaT)}`, body: () => `"Diffuser: kinetic energy becomes enthalpy"
h[1] = Enthalpy(Air, T=T[1])
s[1] = Entropy(Air, T=T[1], P=P[1])
h[2] = h[1] + V_1^2/2*Convert(m^2/s^2, kJ/kg)
P[2] = Pressure(Air, h=h[2], s=s[1])

"Compressor"
P[3] = r_p*P[2]
h_3s = Enthalpy(Air, s=s[1], P=P[3])
eta_c = (h_3s - h[2])/(h[3] - h[2])

"Combustor"
P[4] = P[3]
h[4] = Enthalpy(Air, T=T[4])
s[4] = Entropy(Air, T=T[4], P=P[4])
q_in = h[4] - h[3]

"Turbine: it only drives the compressor"
h[4] - h[5] = h[3] - h[2]
eta_t = (h[4] - h[5])/(h[4] - h_5s)
P[5] = Pressure(Air, h=h_5s, s=s[4])
s[5] = Entropy(Air, h=h[5], P=P[5])

"Nozzle: expand to the outside pressure"
P[6] = P[1]
h[6] = Enthalpy(Air, s=s[5], P=P[6])
V_exit = sqrt(2*(h[5] - h[6])*Convert(kJ/kg, m^2/s^2))

"Engine performance"
F_m = V_exit - V_1
w_P = F_m*V_1*Convert(m^2/s^2, kJ/kg)
eta_P = w_P/q_in` },
  airref: { u: 'C', q: (p) => `An air refrigeration cycle has a pressure ratio of ${p.rp} and a low pressure of ${p.P1} kPa. Air enters the compressor at ${p.T1} °C and the turbine at ${p.T3} °C. The compressor is ${p.etaC}% efficient and the turbine ${p.etaT}%.`, ans: [{ v: 'COP', t: 'COP', get: (r) => r.out.cop }, A('q_L', 'qL', 'Refrigerating effect', 'kJ/kg'), ST('T[4]', 4, 'Coldest temperature', '°C', 273.15)], given: (p) => `T[1] = ${p.T1} [C]
T[3] = ${p.T3} [C]
P[1] = ${p.P1} [kPa]
r_p = ${p.rp}
eta_c = ${pc(p.etaC)}
eta_t = ${pc(p.etaT)}`, body: () => `${comp}

"Turbine"
P[3] = P[2]
P[4] = P[1]
h[3] = Enthalpy(Air, T=T[3])
s[3] = Entropy(Air, T=T[3], P=P[3])
h_4s = Enthalpy(Air, s=s[3], P=P[4])
eta_t = (h[3] - h[4])/(h[3] - h_4s)
T[4] = Temperature(Air, h=h[4])
s[4] = Entropy(Air, T=T[4], P=P[4])

"Cycle performance"
q_L = h[1] - h[4]
w_in = (h[2] - h[1]) - (h[3] - h[4])
COP = q_L/w_in` },
  rankine: { u: 'C', q: (p) => `A steam plant runs on a simple Rankine cycle. Steam enters the turbine at ${p.Pb} MPa and ${p.T3} °C and condenses at ${p.Pc} kPa. The turbine is ${p.etaT}% efficient and the pump ${p.etaP}%.`, ans: [...steamA, pctA('x[4]', 'x4', 'Turbine-exit quality')], given: (p) => `P[3] = ${+(p.Pb * 1e3).toFixed(3)} [kPa]
T[3] = ${p.T3} [C]
P[4] = ${p.Pc} [kPa]
eta_t = ${pc(p.etaT)}
eta_p = ${pc(p.etaP)}`, body: () => `"Pump: saturated liquid from the condenser"
P[1] = P[4]
h[1] = Enthalpy(Water, P=P[1], x=0)
s[1] = Entropy(Water, P=P[1], x=0)
P[2] = P[3]
h_2s = Enthalpy(Water, P=P[2], s=s[1])
eta_p = (h_2s - h[1])/(h[2] - h[1])
s[2] = Entropy(Water, P=P[2], h=h[2])

"Boiler"
h[3] = Enthalpy(Water, T=T[3], P=P[3])
s[3] = Entropy(Water, T=T[3], P=P[3])
q_in = h[3] - h[2]

"Turbine"
${turb(3, 4, 'P[4]')}
s[4] = Entropy(Water, P=P[4], h=h[4])
x[4] = Quality(Water, P=P[4], h=h[4])

"Cycle performance"
w_t = h[3] - h[4]
w_p = h[2] - h[1]
w_net = w_t - w_p
eta = w_net/q_in` },
  reheat: { u: 'C', q: (p) => `Steam enters the high-pressure turbine at ${p.Pb} MPa and ${p.T3} °C, is reheated at ${p.Prh} MPa to ${p.T5} °C, and condenses at ${p.Pc} kPa. Both turbine stages are ${p.etaT}% efficient and the pump is ${p.etaP}%.`, ans: [...steamA, A('q_in', 'qin', 'Total heat input', 'kJ/kg')], given: (p) => `P[3] = ${+(p.Pb * 1e3).toFixed(3)} [kPa]
T[3] = ${p.T3} [C]
P[4] = ${+(p.Prh * 1e3).toFixed(3)} [kPa]
T[5] = ${p.T5} [C]
P[6] = ${p.Pc} [kPa]
eta_t = ${pc(p.etaT)}
eta_p = ${pc(p.etaP)}`, body: () => `"Pump"
P[1] = P[6]
P[2] = P[3]
h[1] = Enthalpy(Water, P=P[1], x=0)
s[1] = Entropy(Water, P=P[1], x=0)
h_2s = Enthalpy(Water, P=P[2], s=s[1])
eta_p = (h_2s - h[1])/(h[2] - h[1])

"High-pressure turbine"
h[3] = Enthalpy(Water, T=T[3], P=P[3])
s[3] = Entropy(Water, T=T[3], P=P[3])
${turb(3, 4, 'P[4]')}

"Reheat, then low-pressure turbine"
P[5] = P[4]
h[5] = Enthalpy(Water, T=T[5], P=P[5])
s[5] = Entropy(Water, T=T[5], P=P[5])
${turb(5, 6, 'P[6]')}
x[6] = Quality(Water, P=P[6], h=h[6])

"Cycle performance"
q_in = (h[3] - h[2]) + (h[5] - h[4])
w_net = (h[3] - h[4]) + (h[5] - h[6]) - (h[2] - h[1])
eta = w_net/q_in` },
  fwh: { u: 'C', q: (p) => `Steam enters a turbine at ${p.Pb} MPa and ${p.T5} °C. Some of it is bled at ${p.Pf} MPa to an open feedwater heater, which saturated liquid leaves. The rest condenses at ${p.Pc} kPa. The turbine is ${p.etaT}% efficient and both pumps ${p.etaP}%.`, ans: [pctA('y', 'y', 'Fraction bled off'), ...steamA], given: (p) => `P[5] = ${+(p.Pb * 1e3).toFixed(3)} [kPa]
T[5] = ${p.T5} [C]
P[6] = ${+(p.Pf * 1e3).toFixed(3)} [kPa]
P[7] = ${p.Pc} [kPa]
eta_t = ${pc(p.etaT)}
eta_p = ${pc(p.etaP)}`, body: () => `"First pump: condenser to heater"
P[1] = P[7]
P[2] = P[6]
h[1] = Enthalpy(Water, P=P[1], x=0)
s[1] = Entropy(Water, P=P[1], x=0)
h_2s = Enthalpy(Water, P=P[2], s=s[1])
eta_p = (h_2s - h[1])/(h[2] - h[1])

"Second pump: heater to boiler"
P[3] = P[6]
P[4] = P[5]
h[3] = Enthalpy(Water, P=P[3], x=0)
s[3] = Entropy(Water, P=P[3], x=0)
h_4s = Enthalpy(Water, P=P[4], s=s[3])
eta_p = (h_4s - h[3])/(h[4] - h[3])

"Turbine, in two parts"
h[5] = Enthalpy(Water, T=T[5], P=P[5])
s[5] = Entropy(Water, T=T[5], P=P[5])
${turb(5, 6, 'P[6]')}
s[6] = Entropy(Water, P=P[6], h=h[6])
${turb(6, 7, 'P[7]')}

"Open feedwater heater: energy balance"
y*h[6] + (1 - y)*h[2] = h[3]

"Cycle performance"
q_in = h[5] - h[4]
q_out = (1 - y)*(h[7] - h[1])
w_net = q_in - q_out
eta = w_net/q_in` },
  cogen: { u: 'C', q: (p) => `A cogeneration plant sends ${p.y}% of its steam from the turbine to a process heater at ${p.Pp} MPa, where it leaves as saturated liquid. Steam enters the turbine at ${p.Pb} MPa and ${p.T6} °C, and the rest condenses at ${p.Pc} kPa. The boiler makes ${p.m} kg/s. The turbine is ${p.etaT}% efficient and the pumps ${p.etaP}%.`, ans: [pctA('epsilon_u', 'util', 'Utilization factor'), A('W_net', 'W', 'Net power', 'kW', 1e3), A('Q_p', 'Qp', 'Process heat', 'kW', 1e3)], given: (p) => `P[6] = ${+(p.Pb * 1e3).toFixed(3)} [kPa]
T[6] = ${p.T6} [C]
P[7] = ${+(p.Pp * 1e3).toFixed(3)} [kPa]
P[8] = ${p.Pc} [kPa]
y = ${pc(p.y)}
m_dot = ${p.m} [kg/s]
eta_t = ${pc(p.etaT)}
eta_p = ${pc(p.etaP)}`, body: () => `"Condensate pump"
h[1] = Enthalpy(Water, P=P[8], x=0)
s[1] = Entropy(Water, P=P[8], x=0)
h_2s = Enthalpy(Water, P=P[6], s=s[1])
eta_p = (h_2s - h[1])/(h[2] - h[1])

"Return pump"
h[3] = Enthalpy(Water, P=P[7], x=0)
s[3] = Entropy(Water, P=P[7], x=0)
h_4s = Enthalpy(Water, P=P[6], s=s[3])
eta_p = (h_4s - h[3])/(h[4] - h[3])

"Both streams mix before the boiler"
h[5] = y*h[4] + (1 - y)*h[2]

"Turbine"
h[6] = Enthalpy(Water, T=T[6], P=P[6])
s[6] = Entropy(Water, T=T[6], P=P[6])
${turb(6, 7, 'P[7]')}
s[7] = Entropy(Water, P=P[7], h=h[7])
${turb(7, 8, 'P[8]')}

"Plant performance"
Q_in = m_dot*(h[6] - h[5])
Q_p = m_dot*y*(h[7] - h[3])
W_t = m_dot*((h[6] - h[7]) + (1 - y)*(h[7] - h[8]))
W_pumps = m_dot*((1 - y)*(h[2] - h[1]) + y*(h[4] - h[3]))
W_net = W_t - W_pumps
epsilon_u = (W_net + Q_p)/Q_in` },
  vcr: { u: 'C', q: (p) => `A refrigerator uses ${RN[p.fluid]} and runs between ${p.Te} °C in the evaporator and ${p.Tc} °C in the condenser. ${p.sup ? `The vapour is superheated by ${p.sup} K before it` : 'Saturated vapour'} enters the compressor, which is ${p.etaC}% efficient. ${p.sub ? `Liquid leaves the condenser subcooled by ${p.sub} K.` : 'Saturated liquid leaves the condenser.'} The cooling capacity is ${p.QL} kW.`, ans: [{ v: 'COP', t: 'COP', get: (r) => r.out.cop }, A('W_dot', 'W', 'Compressor power', 'kW'), ST('T[2]', 2, 'Discharge temperature', '°C', 273.15)], given: (p) => `${ref1(p.fluid)}
T_e = ${p.Te} [C]
T_c = ${p.Tc} [C]
eta_c = ${pc(p.etaC)}
Q_L = ${p.QL} [kW]${p.sup ? `\nDT_sh = ${p.sup} [K]` : ''}${p.sub ? `\nDT_sc = ${p.sub} [K]` : ''}`, body: (p) => `"Evaporator exit: ${p.sup ? 'superheated' : 'saturated'} vapour"
P[1] = P_sat(F$, T=T_e)
${p.sup ? 'T[1] = T_e + DT_sh\nh[1] = Enthalpy(F$, T=T[1], P=P[1])\ns[1] = Entropy(F$, T=T[1], P=P[1])' : 'h[1] = Enthalpy(F$, T=T_e, x=1)\ns[1] = Entropy(F$, T=T_e, x=1)'}

"Compressor"
P[2] = P_sat(F$, T=T_c)
h_2s = Enthalpy(F$, P=P[2], s=s[1])
eta_c = (h_2s - h[1])/(h[2] - h[1])
T[2] = Temperature(F$, P=P[2], h=h[2])
s[2] = Entropy(F$, P=P[2], h=h[2])

"Condenser exit: ${p.sub ? 'subcooled' : 'saturated'} liquid, then the valve"
P[3] = P[2]
${p.sub ? 'T[3] = T_c - DT_sc\nh[3] = Enthalpy(F$, T=T[3], P=P[3])\ns[3] = Entropy(F$, T=T[3], P=P[3])' : 'h[3] = Enthalpy(F$, P=P[3], x=0)\ns[3] = Entropy(F$, P=P[3], x=0)'}
h[4] = h[3]
P[4] = P[1]
s[4] = Entropy(F$, P=P[4], h=h[4])
x[4] = Quality(F$, P=P[4], h=h[4])

"Cycle performance"
Q_L = m_dot*(h[1] - h[4])
W_dot = m_dot*(h[2] - h[1])
COP = Q_L/W_dot` },
  flash: { u: 'C', q: (p) => `A two-stage refrigerator with a flash tank uses ${RN[p.fluid]}. The evaporator is at ${p.Te} °C, the flash tank at ${p.Tm} °C and the condenser at ${p.Tc} °C. Both compressors are ${p.etaC}% efficient. The cooling capacity is ${p.QL} kW.`, ans: [{ v: 'COP', t: 'COP', get: (r) => r.out.cop }, A('W_dot', 'W', 'Total compressor power', 'kW'), { v: 'x[6]', t: 'Vapour fraction in the flash tank', get: (r) => r.S[6].x }], given: (p) => `${ref1(p.fluid)}
T_e = ${p.Te} [C]
T_m = ${p.Tm} [C]
T_c = ${p.Tc} [C]
eta_c = ${pc(p.etaC)}
Q_L = ${p.QL} [kW]`, body: () => `"Pressures"
P_m = P_sat(F$, T=T_m)
P_c = P_sat(F$, T=T_c)

"Valves and flash tank"
h[5] = Enthalpy(F$, T=T_c, x=0)
h[6] = h[5]
x[6] = Quality(F$, P=P_m, h=h[6])
h[3] = Enthalpy(F$, T=T_m, x=1)
h[7] = Enthalpy(F$, T=T_m, x=0)
h[8] = h[7]
x[8] = Quality(F$, P=P_sat(F$, T=T_e), h=h[8])

"Low-stage compressor"
h[1] = Enthalpy(F$, T=T_e, x=1)
s[1] = Entropy(F$, T=T_e, x=1)
h_2s = Enthalpy(F$, P=P_m, s=s[1])
eta_c = (h_2s - h[1])/(h[2] - h[1])

"The two vapour streams mix"
h[9] = x[6]*h[3] + (1 - x[6])*h[2]
s[9] = Entropy(F$, P=P_m, h=h[9])

"High-stage compressor"
h_4s = Enthalpy(F$, P=P_c, s=s[9])
eta_c = (h_4s - h[9])/(h[4] - h[9])

"Cycle performance, with m_H through the high stage"
Q_L = m_H*(1 - x[6])*(h[1] - h[8])
W_dot = m_H*((1 - x[6])*(h[2] - h[1]) + (h[4] - h[9]))
COP = Q_L/W_dot` },
  cascade: { u: 'C', q: (p) => `A cascade refrigerator uses ${RN[p.fluid]} in both loops. The evaporator is at ${p.Te} °C and the upper condenser at ${p.Tc} °C. In the exchanger between the loops, the lower loop condenses at ${p.Tm} °C and the upper loop boils ${p.dT} K colder. Both compressors are ${p.etaC}% efficient. The cooling capacity is ${p.QL} kW.`, ans: [{ v: 'COP', t: 'COP', get: (r) => r.out.cop }, A('W_dot', 'W', 'Total compressor power', 'kW'), A('m_H', 'm', 'Upper-loop flow', 'kg/s', 1e-3)], given: (p) => `${ref1(p.fluid)}
T_e = ${p.Te} [C]
T_m = ${p.Tm} [C]
T_c = ${p.Tc} [C]
DT = ${p.dT} [K]
eta_c = ${pc(p.etaC)}
Q_L = ${p.QL} [kW]`, body: () => `"Lower loop"
h[1] = Enthalpy(F$, T=T_e, x=1)
s[1] = Entropy(F$, T=T_e, x=1)
h_2s = Enthalpy(F$, P=P_sat(F$, T=T_m), s=s[1])
eta_c = (h_2s - h[1])/(h[2] - h[1])
h[3] = Enthalpy(F$, T=T_m, x=0)
h[4] = h[3]
x[4] = Quality(F$, P=P_sat(F$, T=T_e), h=h[4])

"Upper loop"
T_b = T_m - DT
h[5] = Enthalpy(F$, T=T_b, x=1)
s[5] = Entropy(F$, T=T_b, x=1)
h_6s = Enthalpy(F$, P=P_sat(F$, T=T_c), s=s[5])
eta_c = (h_6s - h[5])/(h[6] - h[5])
h[7] = Enthalpy(F$, T=T_c, x=0)
h[8] = h[7]
x[8] = Quality(F$, P=P_sat(F$, T=T_b), h=h[8])

"Cascade exchanger: energy balance"
m_H*(h[5] - h[8]) = m_L*(h[2] - h[3])

"Cycle performance"
Q_L = m_L*(h[1] - h[4])
W_dot = m_L*(h[2] - h[1]) + m_H*(h[6] - h[5])
COP = Q_L/W_dot` },
  combined: { u: 'K', q: (p) => `A combined plant takes in air at 100 kPa and ${p.T1} K. The gas turbine has a pressure ratio of ${p.rp} and an inlet temperature of ${p.T3} K. Its exhaust raises steam at ${p.Pb} MPa, ${p.app} K cooler than the exhaust but at most ${p.Tsm} °C, with a pinch of ${p.pin} K at the start of boiling. Steam condenses at ${p.Pc} kPa. Efficiencies: compressor ${p.etaC}%, gas turbine ${p.etaT}%, steam turbine ${p.etaST}%, pump ${p.etaP}%.`, ans: [pctA('eta', 'eta', 'Overall efficiency'), { v: 'y', t: 'Steam per kg of air', get: (r) => r.y }, A('w_gas', 'wg', 'Gas-turbine net work', 'kJ/kg'), A('w_steam', 'ws', 'Steam net work per kg of air', 'kJ/kg')], given: (p) => `${gasTop(p)}
T[3] = ${p.T3} [K]
P_b = ${+(p.Pb * 1e3).toFixed(3)} [kPa]
P_c = ${p.Pc} [kPa]
DT_pinch = ${p.pin} [K]
DT_app = ${p.app} [K]
T_max = ${+(p.Tsm + 273.15).toFixed(2)} [K]
eta_st = ${pc(p.etaST)}
eta_p = ${pc(p.etaP)}`, body: () => `${comp}

"Gas turbine"
h[3] = Enthalpy(Air, T=T[3])
s[3] = Entropy(Air, T=T[3], P=P[2])
h_4s = Enthalpy(Air, s=s[3], P=P[1])
eta_t = (h[3] - h[4])/(h[3] - h_4s)
h[4] = Enthalpy(Air, T=T[4])
w_gas = (h[3] - h[4]) - (h[2] - h[1])
q_in = h[3] - h[2]

"Pump and steam turbine"
h[6] = Enthalpy(Water, P=P_c, x=0)
s[6] = Entropy(Water, P=P_c, x=0)
h_7s = Enthalpy(Water, P=P_b, s=s[6])
eta_p = (h_7s - h[6])/(h[7] - h[6])
T[8] = min(T[4] - DT_app, T_max)
h[8] = Enthalpy(Water, T=T[8], P=P_b)
s[8] = Entropy(Water, T=T[8], P=P_b)
h_9s = Enthalpy(Water, P=P_c, s=s[8])
eta_st = (h[8] - h[9])/(h[8] - h_9s)

"HRSG: energy balance from the hot end to the pinch"
T_pp = T_sat(Water, P=P_b) + DT_pinch
h_pp = Enthalpy(Air, T=T_pp)
h_f = Enthalpy(Water, P=P_b, x=0)
h[4] - h_pp = y*(h[8] - h_f)

"Plant performance, per kg of air"
w_steam = y*((h[8] - h[9]) - (h[7] - h[6]))
eta = (w_gas + w_steam)/q_in` },
};
const dirv = (u) => `$UnitSystem SI ${u} kPa kJ`;
// Working backwards: [input key, its variable, the result that is given instead]
export const BACK = { otto: [['r', 'r', 'eta'], ['qin', 'q_in', 'MEP']], diesel: [['rc', 'r_c', 'w_net'], ['r', 'r', 'eta']], dual: [['al', 'alpha', 'w_net'], ['r', 'r', 'eta']], stirling: [['eps', 'epsilon', 'eta'], ['TH', 'T_H', 'w_net']], ericsson: [['eps', 'epsilon', 'eta'], ['rp', 'r_p', 'w_net']],
  brayton: [['T3', 'T[3]', 'w_net'], ['etaT', 'eta_t', 'eta']], regen: [['eps', 'epsilon', 'eta'], ['T3', 'T[3]', 'w_net']], irr: [['T3', 'T[6]', 'w_net'], ['eps', 'epsilon', 'eta']], jet: [['T4', 'T[4]', 'F_m'], ['etaT', 'eta_t', 'V_exit']], airref: [['rp', 'r_p', 'q_L'], ['etaC', 'eta_c', 'COP']],
  rankine: [['T3', 'T[3]', 'x[4]'], ['Pb', 'P[3]', 'eta']], reheat: [['Pb', 'P[3]', 'eta'], ['T5', 'T[5]', 'w_net']], fwh: [['Pf', 'P[6]', 'y'], ['Pb', 'P[5]', 'eta']], cogen: [['y', 'y', 'W_net'], ['T6', 'T[6]', 'Q_p']],
  vcr: [['Tc', 'T_c', 'COP'], ['etaC', 'eta_c', 'W_dot']], flash: [['Tc', 'T_c', 'COP'], ['etaC', 'eta_c', 'W_dot']], cascade: [['Tc', 'T_c', 'COP'], ['etaC', 'eta_c', 'W_dot']], combined: [['T3', 'T[3]', 'w_gas'], ['pin', 'DT_pinch', 'y']] };
const low = (t) => (/^[A-Z]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1)).replace('temp.', 'temperature');
export const kinds = (id) => ['Find the results', ...BACK[id].map(([k]) => `Find the ${low(CYCLES[id].params.find((q) => q.k === k).label)}`)];
/** A problem built from a set of inputs: statement, starter text, worked program, answers. Mode 1 and 2 hide an input and give a result instead. */
export function problem(id, p, mode = 0) {
  const q = PROBS[id], r = solve(id, p, true), body = q.body(p), hints = body.match(/"[^"]*"/g) || []; let given = q.given(p), text = q.q(p), ans = q.ans.map((a) => ({ ...a, value: a.get(r) }));
  if (mode) {
    const [k, v, by] = BACK[id][mode - 1], a = ans.find((z) => z.v === by), L = given.split('\n'), i = L.findIndex((l) => l.startsWith(v + ' = ')), [, num, , u] = /= (-?[\d.]+)( \[(.+)\])?/.exec(L[i]), par = CYCLES[id].params.find((z) => z.k === k), val = +a.value.toPrecision(5);
    L[i] = `${by} = ${val}${a.u && !a.u.includes('/kg-') ? ` [${a.u}]` : ''}`; given = L.join('\n'); text = `${q.q({ ...p, [k]: '____' })} The blank is not known. What is known is the ${low(a.t)}: ${val}${a.u ? ' ' + a.u : ''}.`;
    ans = [{ v, t: par.label, u: u === 'C' ? '°C' : u, value: +num, pct: par.unit === '%', tol: u === 'C' || u === 'K' ? 0.5 : 0 }];
  }
  const top = `"${CYCLES[id].name}"\n${dirv(q.u)}\n\n"Given"\n${given}\n`;
  return { id, p, mode, units: { T: q.u, P: 'kPa' }, text, starter: `${top}\n${hints.map((h) => `${h}\n`).join('\n')}`, worked: `${top}\n${body}\n`, ans };
}
/** Inputs the problem can express: variable cp, capacity held fixed. */
export const plain = (id, p) => ({ ...p, ...(p.cp ? { cp: 'var' } : {}), ...(p.hold ? { hold: 'Q' } : {}) });
/** Fresh numbers inside the study ranges that give a working, warning-free cycle. */
export function fresh(id, rnd = Math.random) {
  const C = CYCLES[id]; let last = null;
  for (let k = 0; k < 400; k++) {
    const p = plain(id, defaults(id)); for (const q of C.params) { if (q.k === 'm' || (q.when && q.when[1] === 'm')) continue; const [a, b] = q.adv ? [q.def - (q.def - q.range[0]) * 0.4, q.def + (q.range[1] - q.def) * 0.4] : q.range, dec = (String(q.step).split('.')[1] || '').length; p[q.k] = +(Math.round((a + rnd() * (b - a)) / q.step) * q.step).toFixed(dec); }
    if ('fluid' in p) p.fluid = ['R134a', 'R134a', 'R1234yf', 'R290', 'R600a', 'Ammonia'][Math.floor(rnd() * 6)];
    const r = solve(id, p, true); if (r.bad.length || (id === 'combined' && !r.pp.boil)) continue; last = p; if (!r.warn.length || k > 200) return p;
  } return last || plain(id, defaults(id));
}
export const correct = (a, v) => Number.isFinite(v) && [a.value, ...(a.pct ? [a.value * 100] : [])].some((w) => Math.abs(v - w) <= Math.max(a.tol || 0, 0.005 * Math.max(Math.abs(w), 1e-3)));
