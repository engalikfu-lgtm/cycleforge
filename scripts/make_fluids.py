"""Extract published equation-of-state coefficients from CoolProp (MIT) into src/fluids.json,
and write independent reference points to tests/reference.json."""
import json, CoolProp.CoolProp as C
out={}
def num(x): return float(x)
for f,label in [('Water','Water / steam'),('R134a','R-134a'),('R1234yf','R-1234yf'),('R290','R-290 (propane)'),('R600a','R-600a (isobutane)'),('Ammonia','R-717 (ammonia)'),('Air','Air')]:
    d=json.loads(C.get_fluid_param_string(f,'JSON'))[0]; e=d['EOS'][0]; r=e['STATES']['reducing']
    a0=[]
    for t in e['alpha0']:
        k=t['type'].replace('IdealGasHelmholtz','')
        if k=='EnthalpyEntropyOffset': continue
        a0.append({'k':k,**{q:v for q,v in t.items() if q!='type'}})
    ar=[]
    for t in e['alphar']:
        k=t['type'].replace('ResidualHelmholtz','')
        if k=='NonAnalytic': continue   # matters only within ~1 K of the critical point
        if f=='Air': continue           # air is used as an ideal gas
        ar.append({'k':k,**{q:v for q,v in t.items() if q!='type'}})
    o={'label':label,'ref':e.get('BibTeX_EOS'),'R':e['gas_constant'],'M':e['molar_mass'],'Tr':r['T'],'rhor':r['rhomolar'],'pc':C.PropsSI('Pcrit',f) ,'Tc':C.PropsSI('Tcrit',f),'a0':a0,'ar':ar}
    if f!='Air':
        an=d['ANCILLARIES']; o['anc']={q:{z:an[q][z] for z in('T_r','n','t','reducing_value','type','using_tau_r')} for q in('pS','rhoL','rhoV')}
    out[f]=o
json.dump(out,open('src/fluids.json','w'),separators=(',',':'))
# reference points (CoolProp itself, used only by the tests); differences in h and s, so the reference state cancels
P=C.PropsSI; ref=[]
for f,Ts,hot in [('Water',[306,320,400,500,580,615],[(5e3,400),(1e4,320),(3e6,623.15),(8e6,773.15),(15e6,873.15),(15e6,673.15),(8e6,320)]),
  ('R134a',[255,268.15,283.15,303.15,328.15],[(1.6e5,270),(1e6,330),(1.5e6,350)]),('R1234yf',[255,283.15,303.15,328.15],[(1.0e6,330)]),
  ('R290',[255,283.15,303.15,328.15],[(1.4e6,340)]),('R600a',[258.15,283.15,303.15,328.15],[(5e5,330)]),('Ammonia',[258.15,283.15,303.15,328.15],[(1.5e6,400)])]:
    T0=Ts[0]; h0=P('H','T',T0,'Q',0,f); s0=P('S','T',T0,'Q',0,f)
    for T in Ts:
        ref.append(dict(f=f,kind='sat',T=T,T0=T0,p=P('P','T',T,'Q',0,f),hf=P('H','T',T,'Q',0,f)-h0,hg=P('H','T',T,'Q',1,f)-h0,sf=P('S','T',T,'Q',0,f)-s0,sg=P('S','T',T,'Q',1,f)-s0))
    for p,T in hot:
        ref.append(dict(f=f,kind='pt',p=p,T=T,T0=T0,h=P('H','P',p,'T',T,f)-h0,s=P('S','P',p,'T',T,f)-s0,rho=P('D','P',p,'T',T,f),cp=P('C','P',p,'T',T,f)))
json.dump(ref,open('tests/reference.json','w'),indent=0)
