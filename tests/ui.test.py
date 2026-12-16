"""Drives the built page: every cycle, control and export, on desktop and phone. Needs playwright and the dev packages."""
import sys, zipfile, subprocess, tempfile, shutil, csv, io
sys.path.insert(0,__file__.rsplit('/',1)[0]); from shots import *
def num(p,sel): return float(p.inner_text(sel).replace('−','-').split()[0])
with sync_playwright() as pw:
    b=pw.chromium.launch(); p=page(b,1440,900); out=tempfile.mkdtemp()
    assert p.locator('.mc').count()==18; assert p.evaluate('[...document.querySelectorAll(".mc image")].every(i=>i.href.baseVal)'); p.locator('.mc',has_text='Turbojet').click(); assert p.evaluate('CF.st.cyc')=='jet'; assert p.locator('.dlg').count()==0
    p.click('#bMenu'); p.fill('#wfind','r-134a'); assert p.locator('.mc:visible').count()==3; p.fill('#wfind','zzz'); assert p.is_visible('#wnone'); p.fill('#wfind','feedwater'); p.press('#wfind','Enter'); assert p.evaluate('CF.st.cyc')=='fwh'; p.evaluate("CF.goCycle('jet')"); p.click('#bBig'); p.wait_for_timeout(100); assert p.locator('#p0.big').count()==1; p.keyboard.press('Escape'); assert p.locator('#p0.big').count()==0
    for g in ('steam','ref','two','gas'): p.click(f'[data-g={g}]'); assert p.evaluate('document.querySelector("#grps [aria-selected=true]").dataset.g')==g
    ALL=p.evaluate('Object.keys(CF.st.par)'); assert len(ALL)==18
    for c in ([] if 'quick' in sys.argv else ALL):
        p.evaluate('c=>{CF.goCycle(c)}',c); p.wait_for_timeout(250)
        k=p.evaluate("()=>CF.st.cyc"); assert k==c
        base=p.inner_text('#kpi'); s=p.locator('#pin input[type=range]').first; s.focus(); 
        for _ in range(4): p.keyboard.press('ArrowRight')
        p.wait_for_timeout(150); assert p.inner_text('#kpi')!=base, c+' slider did nothing'
        assert p.locator('#ts .ref').count()>0, 'no reference ghost'
        p.click('#bUndo'); p.wait_for_timeout(150); assert p.inner_text('#kpi')==base, c+' undo'
        p.click('[data-p=try]')
        for i in range(3): p.locator('.try .btn').nth(i).click(); p.wait_for_timeout(120); assert '→' in p.inner_text('.try.on .ans') and p.evaluate('CF.R.bad.length')==0,(c,'try',i)
        for i in range(p.locator('.pre .btn').count()): p.locator('.pre .btn').nth(i).click(); p.wait_for_timeout(120); assert p.evaluate('CF.R.bad.length')==0, (c,i)
        p.click('[data-s=results]'); p.click('text=Pin as reference'); p.wait_for_timeout(100); assert 'pinned' in p.inner_text('#refrow'); p.click('text=Use baseline'); p.click('#bReset'); p.click('[data-p=in]'); p.click('[data-s=states]'); p.locator('#states tr[data-k]').first.click(); p.wait_for_timeout(650); assert p.locator('#kpi .spk').count()==4,c+' trend lines'; p.click('#play')
        for comp in p.eval_on_selector_all('#sch .cmp','e=>[...new Set(e.map(x=>x.dataset.c))]'):
            p.evaluate("c=>document.querySelector(`#sch .cmp[data-c=${c}]`).dispatchEvent(new MouseEvent('click',{bubbles:true}))",comp); assert p.locator('#insp .katex').count()>0,(c,comp); p.click('#insp .lnk')
        p.click('[data-v=study]'); opts=p.eval_on_selector_all('#sk option','e=>e.map(x=>x.value)')
        for o in opts: p.select_option('#sk',o); p.wait_for_timeout(350); assert p.locator('#plots .sl').count()==4; assert p.inner_text('#find h2')
        p.select_option('#sk',opts[0]); p.select_option('#sf',opts[1]); p.wait_for_timeout(500); assert p.locator('#plots .sl').count()==12
        p.click('[data-v=map]'); p.wait_for_function("document.querySelector('#mp')?.hidden && document.querySelector('#msay h2')",timeout=60000); assert p.locator('#mapsvg image').count()==1 and p.locator('#mapsvg .iso').count()>2,c; p.click('#mgo'); p.wait_for_timeout(80); assert p.evaluate('CF.R.bad.length')==0; p.click('#bUndo'); p.mouse.click(*p.evaluate("()=>{const b=document.querySelector('#mapsvg').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}")); p.wait_for_timeout(80); p.click('#bUndo')
        p.click('[data-v=solver]')
        for m in ('0','1','2'):
            p.select_option('#skind',m); p.wait_for_timeout(60); assert 'The given values are in' in p.inner_text('#sstat'),(c,m,p.inner_text('#sstat'))
            p.click('#sfull'); p.wait_for_timeout(150); assert 'Solved.' in p.inner_text('#sstat') and 'All correct' in p.inner_text('#schk'),(c,m,p.inner_text('#sstat'),p.inner_text('#schk'))
            assert p.locator('#sout .katex-error').count()==0; p.click('[data-t=ts]'); assert p.locator('#tts .sd').count()>=2 or c in ('stirling','ericsson'),(c,m); p.click('[data-t=par]'); assert p.locator('#sout .sl').count()==2 and 'no solution' not in p.inner_text('#sout tbody tr:nth-child(6)'),(c,m); p.click('[data-t=eqs]')
            p.click('#sfresh'); p.wait_for_timeout(60); p.click('#sfull'); p.wait_for_timeout(120); assert 'All correct' in p.inner_text('#schk'),(c,m,'fresh',p.input_value('#scode'))
        p.click('[data-v=theory]'); p.wait_for_timeout(200); assert p.locator('.katex-error').count()==0; assert '✗' not in p.inner_text('#theory')
        p.click('#bExp')
        for i in range(5):
            with p.expect_download() as d: p.locator('.exp .rw .btn').nth(i).click()
            d.value.save_as(f'{out}/{d.value.suggested_filename}')
        p.keyboard.press('Escape'); z=zipfile.ZipFile(f'{out}/cycleforge-{c}.zip'); assert z.testzip() is None; z.extractall(f'{out}/{c}')
        r=subprocess.run(['pdflatex','-interaction=nonstopmode','-halt-on-error','report.tex'],cwd=f'{out}/{c}',capture_output=True); assert r.returncode==0, r.stdout[-600:]
        if shutil.which('octave-cli'):
            m=f'cycleforge_{c}.m'; t=open(f'{out}/{c}/{m}').read().replace("clear; clc; close all","graphics_toolkit gnuplot; set(0,'defaultfigurevisible','off');").replace("disp(table(","%disp(table("); open(f'{out}/{c}/t.m','w').write(t); r=subprocess.run(['octave-cli','--no-gui','t.m'],cwd=f'{out}/{c}',capture_output=True,text=True); print('  matlab script:',r.stdout.strip()[:90],r.stderr.strip()[:160])
        p.click('[data-v=cycle]'); print(c,'ok')
    p.evaluate("CF.goCycle('vcr')")
    for f in ('R1234yf','R290','R600a','Ammonia'): p.select_option('#o-fluid',f); p.wait_for_timeout(200); assert p.evaluate('CF.R.bad.length')==0; print(' ',f,p.inner_text('#kpi b >> nth=0'))
    p.click('[data-v=m]'); p.wait_for_timeout(150); assert p.locator('#n-mr').count()==1
    ms=p.evaluate("()=>{CF.goCycle('combined');const r=document.querySelector('#r-rp');let t=performance.now();for(let i=0;i<20;i++){r.value=8+i*.5;r.dispatchEvent(new Event('input'));}return new Promise(q=>{let n=0,t=performance.now();const f=()=>{r.value=8+n*.5;r.dispatchEvent(new Event('input'));if(++n<30)requestAnimationFrame(f);else q((performance.now()-t)/30)};requestAnimationFrame(f)})}"); print('ms per live update',round(ms,1))
    p.fill('#n-rp','999'); p.press('#n-rp','Enter'); assert p.input_value('#n-rp')=='25'
    p.reload(); p.wait_for_timeout(400); assert p.evaluate("CF.st.par.combined.rp")==25; assert not p.errs, p.errs
    # compare, and the student's own work in the solver
    p.keyboard.press('Escape'); p.click('[data-v=compare]'); p.wait_for_timeout(300); assert p.locator('.cr').count()==14; p.locator('.cr').nth(0).click(); p.locator('.cr').nth(3).click(); assert p.locator('.cr.sel').count()==3; p.click('[data-k=cool]'); p.wait_for_timeout(200); assert p.locator('.cr').count()==4
    p.evaluate("CF.goCycle('brayton')"); p.click('[data-v=solver]'); p.select_option('#skind','0'); w=p.evaluate("()=>{document.querySelector('#sfull').click();return document.querySelector('#scode').value}"); p.click('[data-v=cycle]'); p.click('[data-v=solver]'); assert 'solved' not in p.inner_text('#sprog'),p.inner_text('#sprog'); p.click('#sclr'); p.fill('#scode',w); p.wait_for_timeout(900); assert '1 of 54' in p.inner_text('#sprog'),p.inner_text('#sprog'); p.fill('#scode',re.sub(r'eta_c = [\d.]+','eta_c = 0.6',w)); p.press('#scode','Control+Enter'); assert p.locator('.chkl .n').count()>=2
    p.fill('#scode','x^2 = 2\ny = oops(x)'); p.press('#scode','F2'); assert p.locator('.gut .er').count()==1; p.click('#snew'); p.fill('#scode','a + b = 10\na - b = 2\n'); p.press('#scode','F2'); p.wait_for_timeout(50); assert '6' in p.inner_text('#ssol'); p.fill('#sname','Homework 3'); p.click('#sprop'); p.click('.dlg .btn'); assert 'Enthalpy(' in p.input_value('#scode')
    p.reload(); p.wait_for_timeout(500); p.keyboard.press('Escape'); p.click('[data-v=solver]'); p.wait_for_timeout(200); assert 'Homework 3' in p.inner_text('#sfiles'); p.locator('#sfiles button',has_text='Homework 3').click(); assert 'a - b = 2' in p.input_value('#scode'); p.click('#sdel'); assert 'Homework 3' not in p.inner_text('#sfiles')
    p.click('[data-v=cycle]'); p.locator('h3').first; p.keyboard.press(']'); p.keyboard.press('3'); assert p.evaluate('CF.st.view')=='map'; p.keyboard.press('1'); assert not p.errs, p.errs; print('solver, map, compare and shortcuts ok')
    for w,h in ((360,740),(390,844),(700,900),(820,1100),(1100,700),(1920,1080)):
        q=page(b,w,h); q.keyboard.press('Escape')
        for c in ('brayton','combined','vcr','dual','stirling','jet','irr','cogen','cascade'):
            q.evaluate('c=>{CF.goCycle(c)}',c)
            for v in ('cycle','study','map','compare','theory','solver'): q.click(f'[data-v={v}]'); q.wait_for_timeout(150); assert q.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,c,v)
        assert not q.errs; q.close()
    # hosted: the save goes through the platform's downloads capability
    c=b.new_context(); q=c.new_page(); q.route('**/*',route); q.add_init_script("window.saved=[];window.claude={use:async n=>n==='downloads'?{save:async r=>{saved.push([r.filename,r.data.size||r.data.length]);return{status:'saved'}}}:null}"); q.goto(BASE+'index.html'); q.wait_for_timeout(300); q.keyboard.press('Escape'); q.click('#bExp'); q.locator('.exp .rw .btn').nth(0).click(); q.locator('.exp .rw .btn').nth(3).click(); q.wait_for_timeout(900); print('hosted saves',q.evaluate('saved'))
    print('ui: all checks pass',out); b.close()
