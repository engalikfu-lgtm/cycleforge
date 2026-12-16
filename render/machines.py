from kit import *
import kit
M={}
def machine(bbox,frames=1,loop=0):
    def d(f): M[f.__name__]=(f,bbox,frames,loop); return f
    return d
CUT=(150,395)   # casing covers everything but a window from about 35 to 150 degrees (top front)
def case(prof_out,th,m,cap,cut=CUT): # outer contour [(x,r)], wall thickness
    n=len(prof_out); a,b=prof_out[0],prof_out[-1]; L=a[0]==prof_out[1][0]; R=b[0]==prof_out[-2][0]; inn=[]
    for i,(x,r) in enumerate(prof_out):
        if L and i<2: inn.append((x+th,r if i==0 else r-th))
        elif R and i>=n-2: inn.append((x-th,r if i==n-1 else r-th))
        else: inn.append((x,r-th))
    return rev(prof_out+inn[::-1],m,cap,a0=cut[0],a1=cut[1],seg=128)
def ring(x,r,w=.07,h=.09,m='steel',cut=CUT,n=26):
    rev([(x-w,r-.02),(x-w,r+h),(x+w,r+h),(x+w,r-.02)],m,m,a0=cut[0],a1=cut[1],seg=128); bolts(x+w-.01,r+h*.55,n,.022,a0=cut[0],a1=cut[1],depth=.035)
def feet(xs,r,z,m='iron'):
    for x in xs: box((x,0,z+.12),(.2,r*1.3,.5),m,.03); box((x,0,z-.1),(.34,r*1.7,.1),m,.02)
def rotor(stages,drum,bm,stag,hot=-99):
    e=empty(); rev([(drum[0][0],.0005)]+drum+[(drum[-1][0],.0005)],'steel',parent=e,seg=96)
    for x,r0,r1,n,c in stages: blades(x,r0,r1,n,c,stag,'hotblade' if x<hot else bm,e); rev([(x-c*.42,r0-.04),(x-c*.42,r0+.015),(x+c*.42,r0+.015),(x+c*.42,r0-.04)],'dark',parent=e)
    kit.SPIN.append((e,'X')); return e
def stators(rows,stag,m='steel',cut=CUT):
    for x,r0,r1,n,c in rows:
        o=blades(x,r0,r1,n,c,stag,m); me=o.data; import bmesh; bm=bmesh.new(); bm.from_mesh(me); kill=[]
        for v in bm.verts:
            a=math.degrees(math.atan2(-v.co.y,v.co.z))%360
            if cut[1]-360<a<cut[0]: kill.append(v)
        bmesh.ops.delete(bm,geom=kill,context='VERTS'); bm.to_mesh(me); bm.free()
@machine((-96,-94,82,92),6,15)
def compressor():
    R=lambda x:1.18-.5*(x+1.2)/2.2
    case([(-1.55,1.42),(-1.42,1.3),(-1.2,1.27),(1.0,.77),(1.02,.95),(1.36,.95),(1.36,.6)],.085,'cream','wi'); ring(-1.16,1.25); ring(-.1,1.01); ring(1.0,.8,h=.2)
    d=[(-1.3,.2),(-1.12,.5),(-.9,.56),(1.0,.5),(1.25,.3)]; rx=[-1.02,-.72,-.43,-.15,.12,.38,.63,.86]; hub=lambda x:.565-.03*(x+.9)
    rotor([(x,hub(x),R(x)-.03,24 if i<3 else 48 if i>4 else 24,.2-.012*i) for i,x in enumerate(rx)],d,'blade',38)
    stators([(x+.14,hub(x)+.03,R(x+.14)-.02,30,.12) for x in rx[:-1]],-25)
    rev([(-1.72,.0005),(-1.68,.1),(-1.55,.22),(-1.3,.34),(-1.12,.5),(-1.12,.0005)],'alu'); disc(1.2,1.62,.13,'shaft')
    for a in range(6): t=a*PI/3+.5; tube([(-1.35,-.28*math.sin(t),.28*math.cos(t)),(-1.4,-1.28*math.sin(t),1.28*math.cos(t))],.028,'steel',bend=0)
    flange((1.19,0,1.5),'up',.22,ln=.7); feet((-.95,.85),.6,-1.42); kit.PORTS={'in':(-1.6,0,0),'out':(1.19,0,1.5),'sr':(1.6,0,0),'sl':(-1.6,0,0)}
def gt(cap='wo'):
    R=lambda x:.78+.42*(x+.85)/1.6
    case([(-1.3,.6),(-1.3,.95),(-.95,.95),(-.93,.82),(.82,1.26),(1.0,1.3),(1.42,1.3),(1.42,.7)],.1,'grey',cap); ring(-.93,.84,h=.17); ring(.9,1.27)
    rx=[-.62,-.17,.28,.72]; rotor([(x,.52-.02*i,R(x)-.03,24,.27+.02*i) for i,x in enumerate(rx)],[(-1.2,.25),(-.95,.5),(.95,.47),(1.2,.22)],'blade',-38,0.1)
    stators([(x-.23,.55,R(x-.23)-.02,20,.2) for x in rx],30,'steel'); disc(-1.62,-1.15,.13,'shaft'); disc(1.15,1.75,.13,'shaft')
    flange((-1.12,0,1.5),'up',.2,ln=.65,pm='grey'); flange((1.2,0,1.62),'up',.26,ln=.5,pm='grey'); feet((-.8,.85),.62,-1.42)
    kit.PORTS={'in':(-1.12,0,1.5),'out':(1.2,0,1.62),'sl':(-1.6,0,0),'sr':(1.75,0,0)}
@machine((-84,-100,94,92),6,15)
def turbine(): gt()
@machine((-88,-92,94,98),6,15)
def steam():
    R=lambda x:.5+.72*((x+1.2)/2.1)**1.15 if x>-1.2 else .5
    xs=[-1.2+.15*i for i in range(15)]; case([(-1.5,.3),(-1.5,.72),(-1.12,.72)]+[(x,R(x)+.11) for x in xs[1:]]+[(1.0,1.42),(1.5,1.42),(1.5,.5)],.1,'green','wo'); ring(-1.1,.66,h=.13,n=18); ring(-.2,.83); ring(.95,1.36,h=.1,n=34)
    rx=[-.92,-.68,-.43,-.16,.14,.47,.82]; rotor([(x,.34+.01*i,R(x)-.02,48 if i<3 else 24,.14+.028*i) for i,x in enumerate(rx)],[(-1.4,.16),(-1.1,.33),(.95,.4),(1.2,.2)],'blade',-40)
    stators([(x-.13-.01*i,.37,R(x-.13)-.02,26,.09+.015*i) for i,x in enumerate(rx)],30); disc(-1.75,-1.35,.12,'shaft'); disc(1.15,1.85,.12,'shaft')
    flange((-1.3,0,1.5),'up',.17,ln=.85,pm='green'); flange((1.22,0,-1.75),'down',.34,ln=.5,pm='green',n=10); flange((.05,0,-1.35),'down',.14,ln=.6,pm='green'); box((-1.3,0,-.95),(.22,.9,.6),'iron',.03)
    kit.PORTS={'in':(-1.3,0,1.5),'out':(1.22,0,-1.75),'ext':(.05,0,-1.35),'sl':(-1.75,0,0),'sr':(1.85,0,0)}
@machine((-82,-50,82,46))
def combustor():
    cut=(140,400); rev([(-1.45,.2),(-1.2,.62),(-1.05,.7),(1.05,.7),(1.2,.62),(1.45,.2),(1.45,.11),(1.14,.53),(1.02,.61),(-1.02,.61),(-1.14,.53),(-1.45,.11)],'cream','qi',a0=cut[0],a1=cut[1],seg=128)
    rev([(-.95,.12),(-.8,.42),(.75,.42),(1.1,.2),(1.1,.17),(.74,.385),(-.79,.385),(-.93,.1)],'hotblade','hotblade',a0=cut[0]+8,a1=cut[1]-8,seg=96)
    for x in(-.55,-.25,.05,.35,.6):
        for a in range(150,395,20): t=math.radians(a); rev([(0,.0005),(0,.035),(.012,.035),(.012,.0005)],'black',axis='Y',at=(x,-.425*math.sin(t),.425*math.cos(t)),seg=12)
    rev([(-.78,.0005),(-.7,.13),(-.4,.27),(-.05,.25),(.35,.15),(.8,.05),(1.0,.0005)],'glow',seg=48); rev([(-.79,.0005),(-.72,.07),(-.45,.16),(0,.11),(.4,.0005)],'glowy',seg=48); rev([(-.98,.0005),(-.98,.09),(-.74,.15),(-.74,.0005)],'brass')
    for x in(-1.05,1.05): ring(x,.69,cut=cut,n=18)
    tube([(-.86,0,.1),(-.86,0,.98)],.06,'brass'); disc(.86,1.0,.12,'brass','Z',(-.86,0,0)); flange((-1.62,0,0),'left',.2,ln=.3); flange((1.62,0,0),'right',.2,ln=.3)
    kit.PORTS={'in':(-1.62,0,0),'out':(1.62,0,0),'fuel':(-.86,0,1.0)}
@machine((-72,-66,84,60))
def generator():
    rev([(-1.1,.25),(-1.1,.82),(-1.0,.88),(1.0,.88),(1.1,.82),(1.1,.25)],'navy',seg=96)
    for i in range(34): t=2*PI*i/34; box((0,-.9*math.sin(t),.9*math.cos(t)),(1.72,.045,.13),'navy',.012,rot=(t,0,0))
    for x in(-1.04,1.04): rev([(x-.07,.3),(x-.07,.97),(x+.07,.97),(x+.07,.3)],'steel',seg=96); bolts(x+.06,.9,20,.028)
    rev([(1.1,.16),(1.1,.6),(1.24,.5),(1.28,.16)],'dark'); disc(1.1,1.36,.17,'steel'); disc(-1.75,-1.05,.12,'shaft'); rev([(-1.24,.14),(-1.2,.45),(-1.1,.5),(-1.1,.14)],'dark')
    box((.1,-.1,1.03),(.85,.6,.36),'cream',.04); [tube([(.1+q,-.1,1.15),(.1+q,-.1,1.36)],.05,'brass') for q in(-.25,0,.25)]; feet((-.7,.7),.6,-1.02); box((.1,-.9,.1),(.5,.03,.28),'brass',.01)
    kit.PORTS={'sl':(-1.75,0,0)}
@machine((-92,-112,96,96))
def boiler():
    box((0,.75,-.2),(2.9,.16,3.1),'grey',.03); box((-1.45,0,-.2),(.16,1.6,3.1),'grey',.03); box((1.45,0,-.2),(.16,1.6,3.1),'grey',.03); box((0,0,-1.72),(3.06,1.7,.18),'iron',.03); box((0,.1,1.36),(3.06,1.5,.14),'grey',.03)
    for x in(-1.45,1.45): box((x,-.82,-.2),(.17,.03,3.1),'qi',.005)
    box((0,-.66,1.36),(3.06,.04,.15),'qi',.005); box((0,.62,-.2),(2.7,.1,3.0),'brick',0)
    for i in range(13): x=-1.28+i*.213; tube([(x,.5,-1.6),(x,.5,1.25)],.05,'copper',bend=0)
    for j in range(5):
        z=.15+j*.2; tube([(-1.2,.1-.0*j,z),(1.2,.1,z)],.062,'steel',bend=0)
        s=1 if j%2 else -1
        if j<4: tube([(s*1.2,.1,z),(s*1.34,.1,z+.1),(s*1.2,.1,z+.2)],.062,'steel',bend=.1)
    for i,x in enumerate((-.85,-.28,.28,.85)):
        rev([(-1.5,.16),(-1.38,.16),(-1.3,.1),(-1.3,.0005),(-1.5,.0005)],'dark',axis='Z',at=(x,-.1,0)); h=.95+.16*(i%2); rev([(-1.32,.0005),(-1.25,.13),(-1.0,.2),(-.75,.16),(-1.3+h*.8,.06),(-1.3+h,.0005)],'glow',axis='Z',at=(x,-.1,0)); rev([(-1.3,.0005),(-1.2,.08),(-1.0,.11),(-.62,.0005)],'glowy',axis='Z',at=(x,-.14,0))
    D=[(1.15+.3*math.sin(q*PI/24),.38*math.cos(q*PI/24)+.0005) for q in range(13)]; rev([(-a,b) for a,b in D[::-1]]+D,'steel',at=(0,.1,1.72)); [rev([(x-.04,.37),(x-.04,.41),(x+.04,.41),(x+.04,.37)],'dark',at=(0,.1,1.72)) for x in(-1.1,0,1.1)]
    flange((.9,0.1,2.45),'up',.17,ln=.45,pm='steel'); flange((-1.85,0,-1.25),'left',.15,ln=.4,pm='steel'); kit.PORTS={'in':(-1.85,0,-1.25),'out':(.9,.1,2.45)}
def VW(x,r,d,t,k=9):
    """Closed wall section of a vessel with elliptical heads: half length x, radius r, head depth d, wall t."""
    o=[(x+d*math.sin(q*PI/2/k),r*math.cos(q*PI/2/k)+.0005) for q in range(k+1)]; i=[(x+(d-t)*math.sin(q*PI/2/k),(r-t)*math.cos(q*PI/2/k)+.0005) for q in range(k+1)]
    return [(-a,b) for a,b in o[::-1]]+o+i[::-1]+[(-a,b) for a,b in i]
def shell(cap,body,tube_m,L=1.5,r=.72):
    cut=(150,390); rev([(-L,r*.9),(-L,r),(L,r),(L,r*.9)],body,cap,a0=cut[0],a1=cut[1],seg=128)
    for x in(-L,L): rev([(x-.06,.2),(x-.06,r+.14),(x+.06,r+.14),(x+.06,.2)],'steel',seg=96); bolts(x+.05,r+.07,22,.028)
    H=[(L+.06+.46*math.sin(q*PI/24),r*.95*math.cos(q*PI/24)+.0005) for q in range(13)]; rev(H+[(L+.06,.0005)],body); rev([(-a,b) for a,b in H]+[(-L-.06,.0005)],body)
    for i in range(-5,6):
        for j in range(-5,6):
            y,z=i*.118+(j%2)*.059,j*.104
            if y*y+z*z<(r*.84)**2: tube([(-L,y,z),(L,y,z)],.036,tube_m,bend=0,res=6)
    for k,x in enumerate((-.8,-.27,.27,.8)): rev([(x-.015,.0005),(x-.015,r*.89),(x+.015,r*.89),(x+.015,.0005)],'steel','steel',a0=150+(60 if k%2 else 0),a1=330+(60 if k%2 else 0))
    for x in(-L*.6,L*.6): box((x,0,-r-.12),(.2,r*1.3,.4),'iron',.03)
@machine((-112,-62,114,62))
def condenser():
    shell('qo','navy','copper'); flange((.55,0,1.12),'up',.28,ln=.45,pm='navy',n=10); flange((.0,0,-1.12),'down',.15,ln=.45,pm='navy'); flange((1.75,0,-1.0),'down',.12,ln=.45,pm='navy',n=6); flange((-1.75,0,1.0),'up',.12,ln=.45,pm='navy',n=6)
    kit.PORTS={'in':(.55,0,1.12),'out':(0,0,-1.12),'cw1':(1.75,0,-1.0),'cw2':(-1.75,0,1.0),'l':(-2.0,0,0),'r':(2.0,0,0)}
@machine((-112,-62,114,62))
def heatex():
    shell('qi','cream','copper'); flange((1.0,0,1.12),'up',.17,ln=.45); flange((-1.0,0,-1.12),'down',.17,ln=.45); flange((-2.3,0,0),'left',.17,ln=.32); flange((2.3,0,0),'right',.17,ln=.32)
    kit.PORTS={'ht':(1.0,0,1.12),'hb':(-1.0,0,-1.12),'in':(-2.3,0,0),'out':(2.3,0,0)}
@machine((-86,-62,62,58),6,60)
def pump():
    cut=(120,420); rev([(-.26,.6),(-.26,.74),(-.2,.8),(.2,.8),(.26,.74),(.26,.6)],'navy',axis='Y',seg=96,at=(.35,.2,0)); rev([(-.1,.0005),(-.1,.7),(0,.7),(0,.0005)],'wi',axis='Y',seg=64,at=(.35,.2,0)); rev([(-.34,.74),(-.34,.84),(-.22,.84),(-.22,.74)],'steel',axis='Y',seg=96,at=(.35,.2,0)); bolts(-.37,.79,16,.028,'Y',(.35,.2,0))
    e=empty((.35,0,0)); rev([(-.02,.0005),(-.02,.62),(.04,.62),(.04,.0005)],'brass',axis='Y',parent=e,seg=64)
    for b in range(6):
        P=[(.16+.46*t,b*PI/3+1.25*t) for t in[i/9 for i in range(10)]]; V=[];F=[]
        for r,a in P: V+=[(r*math.sin(a),-.02,r*math.cos(a)),(r*math.sin(a),-.15,r*math.cos(a))]
        for i in range(9): F.append((2*i,2*i+1,2*i+3,2*i+2))
        me=bpy.data.meshes.new('v'); me.from_pydata(V,[],F); o=obj(me,e,('brass',),60); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.035; s.offset=0
    rev([(-.22,.0005),(-.2,.07),(-.15,.11),(-.02,.13),(-.02,.0005)],'steel',axis='Y',parent=e); kit.SPIN.append((e,'Y'))
    box((-.62,.2,0),(.5,.34,.5),'steel',.08); rev([(-1.6,.12),(-1.6,.42),(-1.52,.47),(-.72,.47),(-.66,.42),(-.66,.12)],'navy',at=(0,.2,0))
    for i in range(22): t=2*PI*i/22; box((-1.1,.2-.48*math.sin(t),.48*math.cos(t)),(.72,.03,.09),'navy',.008,rot=(t,0,0))
    box((-1.1,.1,.6),(.4,.3,.22),'cream',.03); flange((.82,.2,1.1),'up',.15,ln=.75,pm='navy'); flange((1.2,.2,0),'right',.15,ln=.3,pm='navy'); box((-.35,.2,-.92),(2.2,.9,.14),'iron',.03); box((.35,.25,-.75),(.4,.4,.3),'iron',.03); box((-1.1,.25,-.65),(.5,.4,.45),'iron',.03)
    kit.PORTS={'in':(1.2,.2,0),'out':(.82,.2,1.1)}
@machine((-140,-88,140,66))
def hrsg():
    box((0,.8,0),(4.3,.1,1.9),'alu',.02); box((0,0,-1.0),(4.3,1.7,.12),'iron',.02); box((0,.1,1.0),(4.3,1.5,.12),'alu',.02); box((0,-.67,1.0),(4.3,.04,.13),'qi',.005); box((0,-.86,-1.0),(4.3,.04,.13),'qi',.005)
    V=[(2.15,-.85,-.95),(2.15,.8,-.95),(2.15,.8,1),(2.15,-.65,1),(2.6,-.35,-.1),(2.6,.35,-.1),(2.6,.35,.6),(2.6,-.35,.6)]; 
    for s,mm in((1,'alu'),(-1,'alu')):
        me=bpy.data.meshes.new('d'); me.from_pydata([(s*x,y,z) for x,y,z in V],[],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); o=obj(me,None,(mm,),20); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.05
        rev([(min(s*2.6,s*2.78),.26),(min(s*2.6,s*2.78),.48),(max(s*2.6,s*2.78),.48),(max(s*2.6,s*2.78),.26)],'steel',at=(0,0,.25),seg=64)
    for g,(cx,mm,n) in enumerate(((1.4,'hotblade',5),(.1,'steel',6),(-1.35,'copper',5))):
        for i in range(n):
            x=cx+(i-(n-1)/2)*.2; tube([(x,.1,-.95),(x,.1,.95)],.06,mm,bend=0); tube([(x+.1,.45,-.95),(x+.1,.45,.95)],.06,mm,bend=0)
            rev([q for k in range(26) for q in((-.86+k*.068,.06),(-.855+k*.068,.088),(-.838+k*.068,.088),(-.833+k*.068,.06))]+[(.9,.05),(-.87,.05)],mm,axis='Z',at=(x,.1,0),seg=24,smooth=20)
        w=n*.2; tube([(cx-w/2,.1,1.12),(cx+w/2,.1,1.12)],.09,'steel',bend=0); tube([(cx-w/2,.1,-.9),(cx+w/2,.1,-.9)],.08,'steel',bend=0)
    D=[(.58+.2*math.sin(q*PI/24),.26*math.cos(q*PI/24)+.0005) for q in range(13)]; rev([(-a,b) for a,b in D[::-1]]+D,'steel',at=(.1,.1,1.42)); 
    flange((1.4,.1,-1.3),'down',.13,ln=.35,pm='steel'); flange((-1.35,.1,-1.3),'down',.13,ln=.35,pm='steel'); kit.PORTS={'gin':(2.78,0,.25),'gout':(-2.78,0,.25),'win':(-1.35,.1,-1.3),'sout':(1.4,.1,-1.3)}
@machine((-72,-72,72,62))
def recip():
    box((0,0,-.42),(1.9,1.2,.95),'dark',.16); box((0,0,-.98),(2.1,1.4,.12),'iron',.03)
    for s in(-1,1):
        rev([(.1,.34),(.1,.44),(.75,.44),(.75,.34)],'dark','wi',axis='Z',at=(s*.5,0,0),a0=0 if s<0 else 0,a1=360,seg=48)
        for k in range(6): disc(.14+k*.1,.18+k*.1,.53,'alu','Z',(s*.5,0,0),b=.008)
        box((s*.5,0,.86),(.92,.92,.2),'wi',.05); [rev([(.95,.0005),(.95,.05),(1.0,.05),(1.0,.0005)],'steel',axis='Z',at=(s*.5+a*.34,b*.34,0),seg=6,smooth=10) for a in(-1,1) for b in(-1,1)]
    tube([(-.5,0,.95),(-.5,0,1.18),(.5,0,1.18),(.5,0,.95)],.09,'copper',bend=.12); flange((0,0,1.52),'up',.1,ln=.38,pm='copper',n=6); flange((1.4,0,-.35),'right',.12,ln=.5,pm='steel',n=6)
    rev([(-.63,.0005),(-.63,.34),(-.58,.36),(-.55,.0005)],'steel',axis='Y',at=(-.45,0,-.42)); bolts(-.66,.29,8,.028,'Y',(-.45,0,-.42)); rev([(-.68,.0005),(-.68,.13),(-.6,.13),(-.6,.0005)],'brass',axis='Y',at=(.5,0,-.55)); rev([(-.7,.0005),(-.7,.1),(-.66,.1),(-.66,.0005)],'water',axis='Y',at=(.5,0,-.55)); box((-1.1,0,-.3),(.36,.6,.5),'cream',.04)
    kit.PORTS={'in':(1.4,0,-.35),'out':(0,0,1.52)}
@machine((-34,-46,34,34))
def valve():
    rev([(-.5,.0005),(-.5,.15),(-.28,.15),(-.2,.22),(.2,.22),(.28,.15),(.5,.15),(.5,.0005)],'brass'); [rev([(x-.07,.0005),(x-.07,.22),(x+.07,.22),(x+.07,.0005)],'brass',seg=6,smooth=10) for x in(-.46,.46)]
    disc(0,.42,.14,'brass','Z'); disc(.36,.46,.2,'brass','Z',seg=6,smooth=10); rev([(.46,.0005),(.46,.2),(.5,.36),(.54,.4),(.58,.36),(.64,.2),(.66,.0005)],'steel',axis='Z'); tube([(0,0,.66),(0,0,.78),(.42,0,.82),(.5,0,.5),(.62,0,.3)],.022,'copper',bend=.14); disc(-.4,-.15,.12,'brass','Z',seg=6,smooth=10)
    kit.PORTS={'l':(-.53,0,0),'r':(.53,0,0)}
def coil(cap,fm,fans):
    W=3.3; box((0,.5,0),(W+.2,.1,1.75),'grey',.03); box((-W/2-.06,.1,0),(.1,.95,1.75),cap,.03); box((W/2+.06,.1,0),(.1,.95,1.75),cap,.03); box((0,.1,.86),(W+.22,.95,.08),'grey',.02); box((0,.1,-.86),(W+.22,.95,.08),'grey',.02)
    for i in range(74): box((-W/2+.04+i*(W-.08)/73,.1,0),(.012,.62,1.6),fm,0)
    for j in range(7):
        z=-.66+j*.22; tube([(-W/2-.12,-.12,z),(W/2+.12,-.12,z)],.05,'copper',bend=0)
        if j<6: s=1 if j%2==0 else -1; tube([(s*(W/2+.1),-.12,z),(s*(W/2+.26),-.12,z),(s*(W/2+.26),-.12,z+.22),(s*(W/2+.1),-.12,z+.22)],.05,'copper',bend=.1)
    for x in fans:
        rev([(-.55,.6),(-.55,.68),(-.3,.68),(-.3,.6)],'black',axis='Y',at=(x,0,0),seg=64); e=empty((x,-.42,0)); rev([(-.1,.0005),(-.08,.12),(.06,.14),(.06,.0005)],'steel',axis='Y',parent=e)
        for b in range(5):
            V=[];F=[]
            for i in range(7):
                r=.12+.45*i/6
                for k in range(5): a=b*2*PI/5+(k/4-.5)*(.95-.35*i/6)+.25*i/6; V.append((r*math.sin(a),.07*(k/2-1),r*math.cos(a)))
            for i in range(6):
                for k in range(4): F.append((i*5+k,i*5+k+1,(i+1)*5+k+1,(i+1)*5+k))
            me=bpy.data.meshes.new('f'); me.from_pydata(V,[],F); o=obj(me,e,('alu',),60); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.02
        kit.SPIN.append((e,'Y')); [tube([(x+.62*q[0],-.55,.62*q[1]),(x-.62*q[0],-.55,-.62*q[1])],.012,'steel',bend=0) for q in((1,0),(0,1),(.707,.707),(.707,-.707))]; [rev([(-.56,r-.008),(-.56,r+.008),(-.545,r+.008),(-.545,r-.008)],'steel',axis='Y',at=(x,0,0)) for r in(.2,.34,.48,.6)]
    kit.PORTS={'lt':(-W/2-.3,-.12,.66),'lb':(-W/2-.3,-.12,-.66),'rt':(W/2+.3,-.12,.66),'rb':(W/2+.3,-.12,-.66)}; tube([(-W/2,-.12,-.66),(-W/2-.3,-.12,-.66)],.065,'copper'); tube([(-W/2,-.12,.66),(-W/2-.3,-.12,.66)],.065,'copper')
@machine((-112,-58,112,58),6,72)
def coilcond(): coil('qo','alu',(-.78,.78))
@machine((-112,-58,112,58),6,72)
def coilevap(): coil('qi','alu',(0,)) # [rev([(0,.0005),(0,.03+.02*random.random()),(.02,.0005)],'white',axis='Y',at=(random.uniform(-1.5,1.5),-.23,random.choice([-.66+.22*j for j in range(7)])),seg=8) for _ in range(40)]
@machine((-78,-72,78,62))
def fwh():
    cut=(150,390); rev(VW(.95,.6,.4,.06),'white','qi',a0=cut[0],a1=cut[1],seg=128,at=(0,0,-.3))
    rev([(-1.1,.0005),(-1.06,.4),(-.9,.52),(.9,.52),(1.06,.4),(1.1,.0005)],'water',a0=100,a1=260,seg=64,at=(0,0,-.34)); rev([(.2,.0005),(.2,.4),(.75,.4),(.88,.32),(.95,.0005)],'white',axis='Z',at=(0,0,0)); rev([(.3,.39),(.3,.47),(.37,.47),(.37,.39)],'steel',axis='Z'); bolts(.36,.43,14,.02,'Z')
    for i in range(5): tube([(-.5+.25*i,0,.1),(-.5+.25*i,0,-.28)],.012,'glowb',bend=0)
    for x in(-.75,.75): rev([(x-.05,.6),(x-.05,.64),(x+.05,.64),(x+.05,.6)],'dark','dark',a0=cut[0],a1=cut[1],at=(0,0,-.3)); box((x,0,-1.0),(.18,.8,.36),'iron',.03)
    flange((0,0,1.2),'up',.13,ln=.35,pm='white',n=6); flange((-1.5,0,-.3),'left',.13,ln=.3,pm='white',n=6); flange((1.5,0,-.3),'right',.13,ln=.3,pm='white',n=6); flange((.3,0,-1.3),'down',.13,ln=.5,pm='white',n=6); kit.PORTS={'t':(0,0,1.2),'l':(-1.5,0,-.3),'r':(1.5,0,-.3),'b':(.3,0,-1.3)}
@machine((-52,-84,52,82))
def flash():
    cut=(150,390); rev(VW(.8,.58,.35,.06),'steel','qo',axis='Z',a0=150,a1=390,seg=128); rev([(-1.06,.0005),(-1.02,.26),(-.9,.45),(-.78,.5),(-.15,.5),(-.15,.0005)],'water',axis='Z',seg=64)
    for z in(-.8,.8): rev([(z-.04,.57),(z-.04,.62),(z+.04,.62),(z+.04,.57)],'dark','dark',axis='Z',a0=150,a1=390)
    for i in range(16): a,r=random.random()*6.28,random.random()*.4; rev([(0,.0005),(.02,.025),(.05,.0005)],'white',axis='Z',at=(r*math.cos(a),-.3-.1*random.random(),-.12+random.random()*.2),seg=10)
    for x in(-.4,.4): tube([(x,0,-.9),(x*1.3,0,-1.4)],.05,'iron'); 
    flange((0,0,1.5),'up',.11,ln=.4,pm='steel',n=6); flange((0,0,-1.5),'down',.11,ln=.4,pm='steel',n=6); flange((.92,0,.25),'right',.11,ln=.4,pm='steel',n=6); flange((-.92,0,.25),'left',.11,ln=.4,pm='steel',n=6); kit.PORTS={'t':(0,0,1.5),'b':(0,0,-1.5),'r':(.92,0,.25),'l':(-.92,0,.25)}

@machine((-232,-92,226,88),6,15)
def jet():
    c=(150,392)
    def seg(p,m,cap,th=.07): rev(p+[(x,r-th) for x,r in reversed(p)],m,cap,a0=c[0],a1=c[1],seg=144)
    rev([(-4.2,1.0),(-4.27,1.06),(-4.2,1.13),(-3.9,1.25),(-3.0,1.42),(-3.0,1.2),(-3.5,1.12),(-4.1,1.0)],'alu','qo',a0=c[0],a1=c[1],seg=144)
    seg([(-3.0,1.33),(-2.2,1.2),(-1.2,1.02),(-.7,.95)],'cream','wi'); seg([(-.7,.95),(-.5,1.12),(-.3,1.2),(1.0,1.2),(1.25,1.08)],'grey','qi'); seg([(1.25,1.02),(1.6,1.08),(2.2,1.2)],'grey','wo',.08); seg([(2.2,1.2),(3.0,1.12),(4.3,.82)],'hotblade','qo',.05)
    for x,r in((-3.0,1.35),(-.7,1.0),(1.25,1.12),(2.2,1.22)): ring(x,r,cut=c,n=36,h=.08)
    R=lambda x:1.28-.36*(x+3.0)/2.3; H=lambda x:.42+.2*(x+3)/2.3; rx=[-2.78,-2.45,-2.13,-1.83,-1.55,-1.29,-1.05]
    e=rotor([(x,H(x),R(x)-.07,24 if i<4 else 48,.21-.013*i) for i,x in enumerate(rx)],[(-2.95,.38),(-.95,.6),(-.7,.45),(.9,.45),(1.3,.5),(2.1,.48),(2.2,.3)],'blade',38)
    for i,x in enumerate((1.5,1.95)): blades(x,.5,R(-2.6)-.2+.06*i,24,.26,-38,'hotblade',e)
    stators([(x+.16,H(x)+.03,R(x+.16)-.08,30,.12) for x in rx[:-1]],-25,cut=c); stators([(1.28,.52,.94,24,.17),(1.73,.52,1.0,24,.17)],30,'hotblade',c)
    rev([(-3.6,.0005),(-3.5,.14),(-3.25,.3),(-2.95,.4),(-2.95,.0005)],'alu',parent=e); rev([(2.2,.0005),(2.2,.46),(2.7,.38),(3.3,.16),(3.6,.0005)],'steel')
    for a in range(0,360,45):
        t=math.radians(a+20); C=lambda x,r=.8:(x,-r*math.sin(t),r*math.cos(t))
        v=(a+20)%360; 
        def can(p,m,**k): rev(p,m,at=(0,-.79*math.sin(t),.79*math.cos(t)),seg=40,**k)
        can([(-.45,.0005),(-.4,.12),(-.2,.23),(.75,.23),(1.1,.16),(1.1,.0005)] if not(0<v<160) else [(-.45,.05),(-.4,.12),(-.2,.23),(.75,.23),(1.1,.16),(1.1,.14),(.74,.21),(-.2,.21),(-.39,.1)],'hotblade',**({} if not(0<v<160) else dict(a0=170,a1=400,cap='hotblade')))
        if 0<v<160: can([(-.3,.0005),(-.15,.1),(.2,.15),(.7,.1),(1.05,.0005)],'glow'); can([(-.3,.0005),(-.12,.06),(.15,.1),(.5,.0005)],'glowy')
    for z in(1.45,): box((.2,.35,z-.12),(.9,.3,.2),'dark',.03); tube([(-2.2,0,1.28),(-1.6,0,1.45),(-.2,.2,1.38),(.2,.2,1.3)],.03,'copper'); tube([(.5,0,1.28),(1.0,0,1.36),(2.0,0,1.3)],.03,'steel')
    for x in(2.9,3.4,3.9): rev([(x-.03,1.12-.23*(x-3)-.0),(x-.03,1.17-.23*(x-3)),(x+.03,1.17-.23*(x-3)),(x+.03,1.12-.23*(x-3))],'dark','dark',a0=c[0],a1=c[1])
    kit.PORTS={'s1':(-4.6,0,0),'s2':(-3.0,0,0),'s3':(-.75,0,0),'s4':(1.15,0,0),'s5':(2.15,0,0),'s6':(4.3,0,0)}
@machine((-72,-124,72,112),24,360)
def engine():
    c=(160,380); z0=.35; r=.62; th=2*PI*kit.FRAME/24; cr=.5; L=1.35; cz=-1.15; pz=cz+cr*math.cos(th)+math.sqrt(L*L-(cr*math.sin(th))**2)   # frame 0 is top dead centre
    top=cz+cr+L+.42
    rev([(-.35,r),(-.35,r+.1),(top,r+.1),(top,r)],'steel','red',axis='Z',a0=c[0],a1=c[1],seg=128); rev([(-.32,r+.32),(-.32,r+.44),(top,r+.44),(top,r+.32)],'grey','red',axis='Z',a0=c[0],a1=c[1],seg=128); rev([(-.3,r+.1),(-.3,r+.32),(top-.04,r+.32),(top-.04,r+.1)],'water','water',axis='Z',a0=c[0]+1,a1=c[1]-1,seg=128)
    for z in(-.35,top-.03): rev([(z-.05,r+.02),(z-.05,r+.5),(z+.05,r+.5),(z+.05,r+.02)],'steel','red',axis='Z',a0=c[0],a1=c[1],seg=128)
    rev([(top+.02,.0005),(top+.02,r+.5),(top+.42,r+.46),(top+.46,r+.4),(top+.46,.0005)],'alu','red',axis='Z',a0=c[0],a1=c[1],seg=128)
    for sx in(-1,1):
        x=sx*.32; rev([(top-.03,.0005),(top-.03,.2),(top+.0,.2),(top+.1,.04),(top+.95,.035),(top+.95,.0005)],'steel',axis='Z',at=(x,0,0),seg=40); disc(top+.86,top+.92,.12,'steel','Z',(x,0,0)); P=[(x+.095*math.cos(a/8*2*PI),.095*math.sin(a/8*2*PI),top+.5+.36*a/48) for a in range(49)]; tube(P,.018,'dark',bend=0)
        tube([(x,.0,top+.2),(sx*1.0,.0,top+.28),(sx*1.2,0,top+.28)],.13,'copper' if sx>0 else 'alu',bend=.1); flange((sx*1.28,0,top+.28),'right' if sx>0 else 'left',.13,ln=.12,n=6)
    rev([(top-.1,.0005),(top-.1,.03),(top,.03),(top,.06),(top+.3,.06),(top+.3,.1),(top+.42,.1),(top+.42,.07),(top+.75,.06),(top+.75,.0005)],'white',axis='Z',at=(0,-.12,0),seg=24); disc(top+.3,top+.42,.1,'brass','Z',(0,-.12,0),seg=6,smooth=10)
    rev([(-.5,.82),(-.5,.94),(.5,.94),(.5,.82)],'grey','red',axis='Y',at=(0,.15,cz),a0=38,a1=322,seg=96); rev([(.45,.0005),(.45,.9),(.5,.9),(.5,.0005)],'grey',axis='Y',at=(0,.15,cz),seg=96); rev([(-.55,.8),(-.55,1.0),(-.47,1.0),(-.47,.8)],'steel','steel',axis='Y',at=(0,.15,cz),a0=40,a1=320,seg=96); bolts(-.58,.9,16,.03,'Y',(0,.15,cz),a0=42,a1=318)
    px,pzc=cr*math.sin(th),cz+cr*math.cos(th); rev([(-.3,.0005),(-.3,r-.02),(-.12,r-.02),(-.12,r-.05),(-.08,r-.05),(-.08,r-.02),(.04,r-.02),(.04,r-.05),(.08,r-.05),(.08,r-.02),(.14,r-.02),(.14,r-.05),(.18,r-.05),(.18,r-.02),(.28,r-.02),(.3,r-.05),(.3,.0005)],'alu',axis='Z',at=(0,0,pz),seg=96)
    disc(-.64,-.56,.13,'steel','Y',(0,0,pz)) ; a=math.atan2(px,pz-pzc)
    e=empty((px,-.1,pzc)); e.rotation_euler=(0,-a,0); box((0,-.1,L/2),(.2,.16,L-.3),'steel',.04,parent=e); rev([(-.2,.13),(-.2,.26),(0,.26),(0,.13)],'steel',axis='Y',parent=e,seg=48); disc(-.24,.02,.14,'brass','Y',parent=e)
    k=empty((0,0,cz)); k.rotation_euler=(0,th,0); disc(-.06,.1,.2,'iron','Y',parent=k); box((0,.1,.25),(.34,.16,.7),'iron',.06,parent=k); rev([(.02,.0005),(.02,.68),(.18,.68),(.18,.0005)],'iron','iron',axis='Y',a0=115,a1=245,parent=k,seg=72); disc(-.5,.0,.12,'shaft','Y',parent=k)
    kit.PORTS={'tdc':(0,0,cz+cr+L+.3),'bdc':(0,0,cz-cr+L+.3),'head':(0,0,top),'l':(-r,0,0),'rr':(r,0,0)}
@machine((-176,-66,176,66),3,0)
def stirling():
    c=(150,392); r=.62
    if kit.FRAME==0:
        rev([(-2.6,r),(-2.6,r+.1),(-.45,r+.1),(-.45,r)],'hotblade','qi',a0=c[0],a1=c[1],seg=128); rev([(.45,r),(.45,r+.1),(2.6,r+.1),(2.6,r)],'steel','qo',a0=c[0],a1=c[1],seg=128); rev([(-.45,r+.0),(-.45,r+.1),(.45,r+.1),(.45,r)],'cream','th',a0=c[0],a1=c[1],seg=128)
        for x in(-.45,.45): rev([(x-.05,r+.02),(x-.05,r+.24),(x+.05,r+.24),(x+.05,r+.02)],'steel','steel',a0=c[0],a1=c[1],seg=128); bolts(x+.04,r+.17,22,.025,a0=c[0],a1=c[1])
        for k in range(15): x=.75+k*.13; rev([(x-.022,r+.08),(x-.022,r+.34),(x+.022,r+.34),(x+.022,r+.08)],'alu','qo',a0=c[0],a1=c[1],seg=96)
        for k in range(13): x=-.36+k*.06; rev([(x-.012,.0005),(x-.012,r-.02),(x+.012,r-.02),(x+.012,.0005)],'copper' if k%2 else 'brass',seg=64)
        for k in range(6): x=-2.1+k*.25; rev([(-1.22,.0005),(-1.15,.07),(-1.0,.1),(-.86,.05),(-.74,.0005)],'glow',axis='Z',at=(x,-.1,0)); rev([(-1.2,.0005),(-1.12,.04),(-.95,.0005)],'glowy',axis='Z',at=(x,-.15,0))
        tube([(-2.3,-.1,-1.25),(-.6,-.1,-1.25)],.05,'dark',bend=0)
        for x in(-.75,.62): box((x,0,-.98),(.16,.9,.55),'iron',.03)
        kit.PORTS={'ll':(-2.5,0,0),'lr':(-.47,0,0),'rl':(.47,0,0),'rr':(2.5,0,0)}
    else:
        s=1 if kit.FRAME==1 else -1   # piston with its face at x=0; hot piston rod points left, cold one right
        f=lambda q:[(-s*x,rr) for x,rr in q]; rev(f([(0,.0005),(0,r-.06),(.04,r-.03),(.1,r-.03),(.1,r-.07),(.15,r-.07),(.15,r-.03),(.21,r-.03),(.21,r-.07),(.26,r-.07),(.26,r-.03),(.55,r-.03),(.58,r-.06),(.58,.0005)]),'alu',seg=96); rev(f([(.5,.0005),(.5,.12),(2.4,.12),(2.4,.0005)]),'shaft'); rev(f([(.56,.1),(.56,.24),(.7,.2),(.74,.1)]),'steel')
