"""Draws the CycleForge logo: a MATLAB-style surface plot of combined-cycle efficiency. Run logo_surface.mjs first for the data."""
import json, math, pathlib, re, urllib.parse
root = pathlib.Path(__file__).resolve().parent.parent; D = json.loads((root / 'scripts/logo_surface.json').read_text()); n, g = D['n'], D['g']; lo, hi = min(g), max(g)
rgb = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
def ramp(*s):
    s = [rgb(q) for q in s]
    def f(t): t = max(0, min(1, t)) * (len(s) - 1); i = min(int(t), len(s) - 2); return [s[i][k] + (s[i + 1][k] - s[i][k]) * (t - i) for k in range(3)]
    return f
DARK = dict(tile='#1C0A38', wall='#2B1456', grid='#6544A8', edge='#1C0A38', ramp=ramp('#4A17A8', '#7C3AED', '#A47CF8', '#D6C2FD', '#FFFFFF'))
LIGHT = dict(tile='#F1E9FE', wall='#FFFFFF', grid='#C9B5EE', edge='#1C0A38', ramp=ramp('#2A0A5E', '#5B21B6', '#8B5CF6', '#C9B2FB', '#F6F0FF'))
def height(u, v):
    x, y = u * (n - 1), v * (n - 1); i, j = min(n - 2, int(x)), min(n - 2, int(y)); p, q = x - i, y - j
    return (g[j * n + i] * (1 - p) * (1 - q) + g[j * n + i + 1] * p * (1 - q) + g[(j + 1) * n + i] * (1 - p) * q + g[(j + 1) * n + i + 1] * p * q - lo) / (hi - lo)
def art(c, m=8, az=-52, el=27, zh=.78, scale=39.5, cx=32, cy=32.5, ew=.7, walls=True, tile=True, rx=15, border=None, gw=.6):
    A, E = math.radians(az), math.radians(el); ca, sa, ce, se = math.cos(A), math.sin(A), math.cos(E), math.sin(E); o = []
    def P(u, v, w): x, y = u - .5, v - .5; d = ca * x + sa * y; return cx + scale * (ca * y - sa * x), cy - scale * (ce * zh * (w - .5) - se * d), d * ce + w * zh * se
    def path(Q, close=True, **k): o.append('<path d="M' + 'L'.join(f'{q[0]:.2f} {q[1]:.2f}' for q in Q) + ('Z' if close else '') + '" ' + ' '.join(f'{a.replace("_", "-")}="{b}"' for a, b in k.items()) + '/>')
    if tile: o.append(f'<rect width="64" height="64" rx="{rx}" fill="{c["tile"]}"/>')
    if border: o.append(f'<rect x="1" y="1" width="62" height="62" rx="{rx - 1}" fill="none" stroke="{border}" stroke-width="2"/>')
    if walls:
        a, b = int(ca < 0), int(sa < 0)
        for Q in ([(a, 0, 0), (a, 1, 0), (a, 1, 1), (a, 0, 1)], [(0, b, 0), (1, b, 0), (1, b, 1), (0, b, 1)], [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)]): path([P(*q) for q in Q], fill=c['wall'])
        d = ''
        for t in (0, .25, .5, .75, 1):
            for p, q in (((a, t, 0), (a, t, 1)), ((a, 0, t), (a, 1, t)), ((t, b, 0), (t, b, 1)), ((0, b, t), (1, b, t)), ((t, 0, 0), (t, 1, 0)), ((0, t, 0), (1, t, 0))): p, q = P(*p), P(*q); d += f'M{p[0]:.2f} {p[1]:.2f}L{q[0]:.2f} {q[1]:.2f}'
        o.append(f'<path d="{d}" fill="none" stroke="{c["grid"]}" stroke-width="{gw}" stroke-linecap="round"/>')
    F = []
    for j in range(m):
        for i in range(m):
            q = [(i / m, j / m), ((i + 1) / m, j / m), ((i + 1) / m, (j + 1) / m), (i / m, (j + 1) / m)]; w = [height(*t) for t in q]; R = [P(*t, z) for t, z in zip(q, w)]
            gx, gy = (w[1] + w[2] - w[0] - w[3]) / 2 * m * zh, (w[3] + w[2] - w[0] - w[1]) / 2 * m * zh; k = .78 + .275 * (gx * .5 + gy * .25 + .8) / math.sqrt(gx * gx + gy * gy + 1); F.append((sum(t[2] for t in R), R, '#%02X%02X%02X' % tuple(int(max(0, min(255, t * k))) for t in c['ramp'](sum(w) / 4))))
    for _, R, h in sorted(F, key=lambda t: t[0]): path(R, fill=h, stroke=c['edge'], stroke_width=ew, stroke_linejoin='round')
    return ''.join(o)
svg = lambda s, z=512: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{z}" height="{z}">{s}</svg>'
HEAD = lambda **k: art({**DARK, 'tile': '#2B1456', 'edge': '#2B1456'}, m=6, az=-56, zh=.82, scale=41, cy=33, ew=1.15, walls=False, border='#7B45D9', **k)
TINY = art(DARK, m=4, az=-56, zh=.86, scale=43, cy=33.6, ew=2.2, walls=False, rx=14)
if __name__ == '__main__':
    d = root / 'logo'; d.mkdir(exist_ok=True); F = {'cycleforge-logo': art(DARK), 'cycleforge-logo-light': art(LIGHT), 'cycleforge-mark': art({**DARK}, walls=False, tile=False, scale=43, cy=33)}
    for k, s in F.items(): (d / f'{k}.svg').write_text(svg(s))
    (d / 'favicon.svg').write_text(svg(TINY, 64)); h = root / 'src/index.html'; s = h.read_text()
    s = re.sub(r'<div class="brand">.*?</div>', lambda m: f'<div class="brand"><svg viewBox="0 0 64 64" aria-hidden="true">{HEAD()}</svg><span>CycleForge</span></div>', s, count=1, flags=re.S)
    s = re.sub(r'<link rel="icon"[^>]*>\n', '', s).replace('<meta name="viewport"', '<link rel="icon" href="data:image/svg+xml,' + urllib.parse.quote(svg(TINY, 64), safe="/:=' ,()") + '">\n<meta name="viewport"', 1); h.write_text(s)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        for k in F: q = b.new_page(viewport=dict(width=1024, height=1024)); q.set_content(f'<body style="margin:0;background:transparent">{svg(F[k], 1024)}'); q.screenshot(path=str(d / f'{k}.png'), omit_background=True); q.close()
        b.close()
