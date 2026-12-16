"""Independent re-solution of the baselines in CoolProp, compared with the app's solver."""
import json, subprocess, CoolProp.CoolProp as C
P=C.PropsSI
js=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {solve,defaults} from './src/cycles.js';const o={};for(const f of ['R134a','R1234yf','R290','R600a','Ammonia'])o[f]=solve('vcr',{...defaults('vcr'),fluid:f,Te:-10,Tc:50,sup:6,sub:4}).out;o.rankine=solve('rankine',{...defaults('rankine'),Pb:12,T3:560}).out;const c=solve('combined',defaults('combined'));o.cc={...c.out,h4:c.S[4].h,h1:c.S[1].h,qinA:c.out.qin,wg:c.out.wg};console.log(JSON.stringify(o))"]))
bad=0
def ck(n,a,b,t=2e-3):
    global bad; e=abs(a/b-1); bad+=e>t; print(f'{n:22s} app {a:10.4f}  CoolProp {b:10.4f}  {e*100:.3f}%')
for f in ('R134a','R1234yf','R290','R600a','Ammonia'):
    pe,pc=P('P','T',263.15,'Q',1,f),P('P','T',323.15,'Q',1,f); h1,s1=[P(k,'P',pe,'T',269.15,f) for k in 'HS']; h2=h1+(P('H','P',pc,'S',s1,f)-h1)/.8; h3=P('H','P',pc,'T',319.15,f); ck('COP '+f,js[f]['cop'],(h1-h3)/(h2-h1)); ck('  T2 (C) '+f,js[f]['T2'],P('T','P',pc,'H',h2,f)-273.15)
W='Water'
def st(pb,T3,pc,et,ep):
    h1,s1=P('H','P',pc,'Q',0,W),P('S','P',pc,'Q',0,W); h2=h1+(P('H','P',pb,'S',s1,W)-h1)/ep; h3,s3=P('H','P',pb,'T',T3,W),P('S','P',pb,'T',T3,W); h4=h3-et*(h3-P('H','P',pc,'S',s3,W)); return h1,h2,h3,h4
h=st(12e6,833.15,1e4,.87,.85); ck('Rankine efficiency',js['rankine']['eta'],(h[2]-h[3]-h[1]+h[0])/(h[2]-h[1])*100); ck('Rankine exit quality',js['rankine']['x4'],P('Q','P',1e4,'H',h[3],W)*100)
# combined: real-gas air from CoolProp at the same points (air is an ideal gas in the app, so allow 1%)
A='Air'; a1,s1=P('H','P',1e5,'T',300,A),P('S','P',1e5,'T',300,A); a2=a1+(P('H','P',12e5,'S',s1,A)-a1)/.85; a3,s3=P('H','P',12e5,'T',1400,A),P('S','P',12e5,'T',1400,A); a4=a3-.87*(a3-P('H','P',1e5,'S',s3,A)); T4=P('T','P',1e5,'H',a4,A)
h=st(6e6,min(T4-30,838.15),1e4,.87,.85); Ts=P('T','P',6e6,'Q',0,W); y=(a4-P('H','P',1e5,'T',Ts+10,A))/(h[2]-P('H','P',6e6,'Q',0,W)); w=(a3-a4)-(a2-a1)+y*(h[2]-h[3]-h[1]+h[0]); ck('Combined efficiency',js['cc']['eta'],w/(a3-a2)*100,.01); ck('Steam-to-air ratio',js['cc']['y'],y,.01); ck('Brayton efficiency',js['cc']['etaG'],((a3-a4)-(a2-a1))/(a3-a2)*100,.01)
J=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {solve,defaults} from './src/cycles.js';const o={};for(const c of ['reheat','fwh','cogen','flash','cascade','jet','otto','irr'])o[c]=solve(c,defaults(c)).out;console.log(JSON.stringify(o))"]))
def H(p,**k): (a,b),=k.items(); return P('H','P',p,a,b,W)
def ex(p1,h1,p2,et=.87): return h1-et*(h1-P('H','P',p2,'S',P('S','P',p1,'H',h1,W),W))
def pu(p1,h1,p2,ep=.85): return h1+(P('H','P',p2,'S',P('S','P',p1,'H',h1,W),W)-h1)/ep
k=1e4; a=H(k,Q=0)
b=pu(k,a,12e6); c=H(12e6,T=813.15); d=ex(12e6,c,2.5e6); e=H(2.5e6,T=813.15); g=ex(2.5e6,e,k); ck('Reheat efficiency',J['reheat']['eta'],(c-d+e-g-b+a)/(c-b+e-d)*100)
b=pu(k,a,8e5); c=H(8e5,Q=0); d=pu(8e5,c,8e6); e=H(8e6,T=813.15); g=ex(8e6,e,8e5); h_=ex(8e5,g,k); y=(c-b)/(g-b); ck('Feedwater-heater eff.',J['fwh']['eta'],(1-(1-y)*(h_-a)/(e-d))*100); ck('Bleed fraction',J['fwh']['y'],y*100)
b=pu(k,a,7e6); c=H(5e5,Q=0); d=pu(5e5,c,7e6); e=H(7e6,T=793.15); g=ex(7e6,e,5e5); h_=ex(5e5,g,k); y=.4; q=e-y*d-(1-y)*b; ck('Cogen utilization',J['cogen']['util'],(1-(1-y)*(h_-a)/q)*100)
R='R134a'; pe,pm,pk=[P('P','T',t+273.15,'Q',0,R) for t in(-25,4,40)]
def cp(p1,h1,p2): return h1+(P('H','P',p2,'S',P('S','P',p1,'H',h1,R),R)-h1)/.8
h1=P('H','P',pe,'Q',1,R); h2=cp(pe,h1,pm); h3=P('H','P',pm,'Q',1,R); h5=P('H','P',pk,'Q',0,R); x=P('Q','P',pm,'H',h5,R); h7=P('H','P',pm,'Q',0,R); h9=x*h3+(1-x)*h2; h4=cp(pm,h9,pk); ck('Flash COP',J['flash']['cop'],(1-x)*(h1-h7)/((1-x)*(h2-h1)+h4-h9))
pn=P('P','T',272.15,'Q',0,R); h5b=P('H','P',pn,'Q',1,R); y=(h2-h7)/(h5b-h5); ck('Cascade COP',J['cascade']['cop'],(h1-h7)/(h2-h1+y*(cp(pn,h5b,pk)-h5b)))
print('crosscheck:', 'FAIL' if bad else 'all agree'); raise SystemExit(bad)
