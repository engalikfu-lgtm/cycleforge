import sys,os,json,math; sys.path.insert(0,os.path.dirname(__file__))
import kit; from kit import *; import machines; from machines import M
names=sys.argv[1].split(',') if sys.argv[1]!='all' else list(M); out=sys.argv[2]; scale=float(sys.argv[3]) if len(sys.argv)>3 else 3; only=len(sys.argv)>4
os.makedirs(out,exist_ok=True); import time
for n in names:
    f,bb,fr,loop=M[n]; kit.FRAME=0; bb=(bb[0]-16,bb[1]-16,bb[2]+16,bb[3]+16); reset(); kit.PORTS={}; f(); json.dump(dict(bbox=bb,frames=fr,ports={k:[round(q,1) for q in scr(v)] for k,v in kit.PORTS.items()}),open(f'{out}/{n}.json','w')); t=time.time()
    for k in range(1 if only else fr):
        if n in('engine','stirling') and k: P=kit.PORTS; kit.FRAME=k; reset(); f()
        if n=='engine' and only: pass
        for e,ax in kit.SPIN: 
            a=math.radians(loop*k/fr); e.rotation_euler=(a,0,0) if ax=='X' else (0,a,0)
        shoot(f'{out}/{n}_{k}.png',bb,scale)
    print('DONE',n,round(time.time()-t,1),flush=True)
