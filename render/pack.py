"""Trim the rendered frames, lay them out as WebP sheets and write src/machines.json."""
import sys,json,glob,os,math; from PIL import Image
raw,out=sys.argv[1],sys.argv[2]; os.makedirs(out,exist_ok=True); D={}
for j in sorted(glob.glob(raw+'/*.json')):
    n=os.path.basename(j)[:-5]; m=json.load(open(j)); fr=m['frames']; F=[f'{raw}/{n}_{k}.png' for k in range(fr)]
    if not all(map(os.path.exists,F)): print('skip',n); continue
    I=[Image.open(f).convert('RGBA') for f in F]; W,H=I[0].size; x0,y0,x1,y1=m['bbox']; s=W/(x1-x0)
    parts=[(n,I)] if n!='stirling' else [('stirling',I[:1]),('pistonh',I[1:2]),('pistonc',I[2:3])]
    for nm,im in parts:
        B=[i.getchannel('A').point(lambda a:255 if a>6 else 0).getbbox() for i in im]; b=(min(q[0] for q in B),min(q[1] for q in B),max(q[2] for q in B),max(q[3] for q in B)); b=(b[0]-4,b[1]-4,b[2]+4,b[3]+4); c=[i.crop(b) for i in im]  # clear margin, so neighbouring frames never bleed in
        k=2.3/s if nm=='engine' else 1
        w,h=c[0].size; w2,h2=round(w*k),round(h*k); c=[i.resize((w2,h2),Image.LANCZOS) if k!=1 else i for i in c]; cols=min(len(c),6); S=Image.new('RGBA',(cols*w2,math.ceil(len(c)/cols)*h2))
        for q,i in enumerate(c): S.paste(i,((q%cols)*w2,(q//cols)*h2))
        S.save(f'{out}/{nm}.webp',quality=84,method=6,alpha_quality=90); D[nm]=dict(x=round(x0+b[0]/s,1),y=round(y0+b[1]/s,1),w=round(w/s,1),h=round(h/s,1),f=len(c),c=cols,p=m['ports'] if nm==n else {}); print(nm,S.size,os.path.getsize(f'{out}/{nm}.webp')//1024,'KB')
json.dump(D,open('src/machines.json','w'),separators=(',',':'))
