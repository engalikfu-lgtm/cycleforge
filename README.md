<img src="logo/cycleforge-logo.svg" width="96" alt="">

# CycleForge

**[Open it in your browser](https://engalikfu-lgtm.github.io/cycleforge/)** · [Download for Windows, Mac or Linux](https://github.com/engalikfu-lgtm/cycleforge/releases/latest) · [Watch the 45-second film](docs/cycleforge-promo-720p.mp4)

An interactive thermodynamics lab in one web page. Eighteen cycles, live cutaway machines, and an equation solver where students write the cycle themselves.

## What it does

| View | Use it to |
| --- | --- |
| Cycle | Move a slider and watch the plant, the T–s diagram, the second diagram and the results respond. Tap a machine for its equations. |
| Study | Sweep one input, with three curves for a second input, and read what the result means. |
| Map | Sweep two inputs at once. Contours, the best point and the 88% steam-quality limit. |
| Compare | Rank every power or refrigeration cycle and draw up to three on one T–s diagram. |
| Steps | The full hand solution with the numbers in place, checked against textbook examples. |
| Solver | Write equations in any order. The page finds the unknowns, checks units and marks the practice problems. |

Cycles: Otto, Diesel, dual, Stirling, Ericsson, Brayton, regenerative Brayton, intercooling with reheat, turbojet, air refrigeration, Rankine, reheat Rankine, regenerative Rankine, cogeneration, vapour compression, two-stage flash, cascade, and combined gas and steam.

Exports: a LaTeX report with a MATLAB script and CSV files, the T–s diagram and the plant as PNG, and solver programs as text.

## The equation solver

The syntax follows Engineering Equation Solver (EES): `P[1] = 100 [kPa]`, `h[3] = Enthalpy(Water, T=T[3], P=P[3])`, `"comments"`, `Duplicate`, `$UnitSystem`. It is an independent implementation and is not affiliated with EES. Programs have not been run in EES itself, so treat the syntax as close, not guaranteed.

How it solves: equations are matched to unknowns and split into the smallest blocks that must be solved together. Each block goes to a damped Newton method. If that fails, one variable is guessed and the rest follow one at a time until the loop closes. A run stops after four seconds.

There are 54 practice problems: for every cycle, one that asks for the results and two that work backwards from a known result to an unknown input. "New numbers" draws a fresh version each time.

## Properties

| Fluid | Source |
| --- | --- |
| Water | IAPWS-95 |
| Air | Ideal-gas part of Lemmon et al. (2000) |
| R-134a | Tillner-Roth and Baehr (1994) |
| R-1234yf | Lemmon and Akasaka (2022) |
| R-290 | Lemmon, McLinden and Wagner (2009) |
| R-600a | Bücker and Wagner (2006) |
| Ammonia | Gao et al. (2023) |

## Build and test

```
npm install
npm run build        # dist/index.html, dist/img and dist/cycleforge-offline.html
npm test             # properties, cycles, exports, solver, practice problems, experiments
npm run app          # the desktop app
npm run pack         # installers for this system, in release/
npm run test:ui      # every control on every cycle, in a real browser (needs Playwright and pdflatex)
npm run crosscheck   # against CoolProp (needs the CoolProp Python package)
```

`dist/cycleforge-offline.html` is the whole app in one file and works without a connection.

## Source

`props.js` property engine · `cycles.js`, `gas.js`, `vapour.js` cycle solvers · `eqs.js` equation solver · `problems.js` practice problems · `tries.js` experiments · `theory.js` worked steps · `schem.js` plant · `views.js` Map, Compare and Solver · `app.js` the rest of the interface · `render/` Blender scripts for the machines

## Logo

The logo is a surface plot of real data: combined-cycle efficiency against gas pressure ratio and turbine inlet temperature. `node scripts/logo_surface.mjs && python3 scripts/make_logo.py` redraws every file in `logo/`.

## Credits

Developed at King Faisal University, Mechanical Engineering Department, Class of 2024.
Support: 224035612@student.kfu.edu.sa

MIT licence.
