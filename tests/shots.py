import sys, re, pathlib, mimetypes
from playwright.sync_api import sync_playwright
import threading, http.server, functools
root=pathlib.Path(__file__).resolve().parent.parent; nm=root/'node_modules'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'dist'))); threading.Thread(target=srv.serve_forever,daemon=True).start(); BASE=f'http://127.0.0.1:{srv.server_port}/'
def fonts():
    o=["@font-face{font-family:'Archivo';font-weight:100 900;font-stretch:62% 125%;src:url(https://fonts.gstatic.com/archivo/archivo-latin-standard-normal.woff2)}"]
    for fam,pk,ws in (('IBM Plex Mono','ibm-plex-mono',(400,500,600)),):
        for w in ws:
            for st in ('normal','italic'):
                f=nm/f'@fontsource/{pk}/files/{pk}-latin-{w}-{st}.woff2'
                if f.exists(): o.append(f"@font-face{{font-family:'{fam}';font-weight:{w};font-style:{st};src:url(https://fonts.gstatic.com/{pk}/{f.name})}}")
    return '\n'.join(o)
def route(r):
    u=r.request.url
    if 'fonts.googleapis' in u: return r.fulfill(body=fonts(),content_type='text/css')
    if 'fonts.gstatic' in u: p=u.split('gstatic.com/')[1].split('/'); return r.fulfill(path=nm/('@fontsource-variable' if p[0]=='archivo' else '@fontsource')/p[0]/'files'/p[1],headers={'access-control-allow-origin':'*'})
    m=re.search(r'npm/katex@[\d.]+/(.*)',u)
    if m: return r.fulfill(path=nm/'katex'/m[1],headers={'access-control-allow-origin':'*'})
    if u.startswith('http') and not u.startswith(BASE): return r.abort()
    r.continue_()
def page(b,w,h,**k):
    c=b.new_context(viewport={'width':w,'height':h},accept_downloads=True,**k); p=c.new_page(); p.route('**/*',route); p.errs=[]
    p.on('pageerror',lambda e:p.errs.append(str(e))); p.on('console',lambda m:p.errs.append(m.text) if m.type=='error' else None)
    p.goto(BASE+'index.html'); p.wait_for_timeout(500); return p
