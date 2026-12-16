// The logo is real data: combined-cycle efficiency against gas pressure ratio and turbine inlet temperature.
import { defaults, solve } from '../src/cycles.js'; import fs from 'fs';
const n = 41, rp = [2.5, 32], T3 = [1210, 1760], g = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.push(+solve('combined', { ...defaults('combined'), rp: rp[0] + (rp[1] - rp[0]) * (i / (n - 1)) ** 1.5, T3: T3[0] + (T3[1] - T3[0]) * j / (n - 1) }, true).out.eta.toFixed(2));
fs.writeFileSync(new URL('logo_surface.json', import.meta.url), JSON.stringify({ n, rp, T3, spacing: 'rp ~ i^1.5', g }));
