import { build } from 'esbuild'; import fs from 'node:fs';
const r = await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022', loader: { '.json': 'json' } });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const logo = 'data:image/png;base64,' + fs.readFileSync('src/kfu.png').toString('base64');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => fs.readFileSync('src/style.css', 'utf8')).replace('%KFU%', () => logo).replace('/*JS*/', () => js);
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html); console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');
fs.cpSync('img', 'dist/img', { recursive: true }); fs.copyFileSync('logo/cycleforge-logo.png', 'dist/logo.png');
// the same app as one offline file, with the machine pictures inside
const pics = Object.fromEntries(fs.readdirSync('img').map((f) => [f.replace('.webp', ''), 'data:image/webp;base64,' + fs.readFileSync('img/' + f).toString('base64')]));
const K = 'node_modules/katex/dist/', css = fs.readFileSync(K + 'katex.min.css', 'utf8').replace(/src:url\(fonts\/([^)]+\.woff2)\)[^;}]*/g, (m, f) => `src:url(data:font/woff2;base64,${fs.readFileSync(K + 'fonts/' + f).toString('base64')})`);
const F = 'node_modules/@fontsource', b64 = (f) => fs.readFileSync(f).toString('base64'), face = (n, w, st, f, x = '') => `@font-face{font-family:"${n}";font-weight:${w};font-style:${st};${x}src:url(data:font/woff2;base64,${b64(f)})}`;
const fonts = face('Archivo', '100 900', 'normal', F + '-variable/archivo/files/archivo-latin-standard-normal.woff2', 'font-stretch:62% 125%;') + [[400, 'normal'], [500, 'normal'], [600, 'normal'], [400, 'italic']].map(([w, st]) => face('IBM Plex Mono', w, st, `${F}/ibm-plex-mono/files/ibm-plex-mono-latin-${w}-${st}.woff2`)).join('');
fs.writeFileSync('dist/cycleforge-offline.html', html.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/, () => `<style>${fonts}</style>`).replace(/<link rel="stylesheet" href="https:\/\/cdn[^>]+>/, () => `<style>${css}</style>`).replace(/<script defer src="https:[^>]+><\/script>/, () => `<script>${fs.readFileSync(K + 'katex.min.js', 'utf8')}</script>`).replace(/<script>(?=[^<]*$|"use strict"|\(\(\)=>)/, () => '<script>window.CF_IMG=' + JSON.stringify(pics) + '</script>\n<script>'));
