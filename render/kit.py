"""Small modelling kit for the CycleForge machines. Units: 1 Blender unit = 50 drawing units.
Oblique view: X stays horizontal and Z vertical on screen, so pipes in the schematic meet the flanges exactly."""
import bpy, math, random
from mathutils import Matrix, Vector
PI=math.pi; SHEAR=0.34; PITCH=math.radians(17); U=50
random.seed(3); FRAME=0; PORTS={}; SPIN=[]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=40; s.cycles.use_denoising=True; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=0.04
    s.cycles.max_bounces=6; s.cycles.diffuse_bounces=2; s.cycles.glossy_bounces=4; s.cycles.transmission_bounces=4; s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    s.render.film_transparent=True; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=0.55
    s.render.use_persistent_data=True; s.render.threads_mode='FIXED'; s.render.threads=2
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; bg=n['Background']
    tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); cr=n.new('ShaderNodeValToRGB'); mr=n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=-1
    l.new(tc.outputs['Generated'],sp.inputs[0]); l.new(sp.outputs['Z'],mr.inputs['Value']); l.new(mr.outputs[0],cr.inputs[0]); l.new(cr.outputs[0],bg.inputs[0])
    e=cr.color_ramp; e.elements[0].color=(.05,.045,.04,1); e.elements[1].color=(1,1,1,1); a=e.elements.new(.47); a.color=(.13,.12,.11,1); b=e.elements.new(.53); b.color=(.55,.55,.56,1); c=e.elements.new(.75); c.color=(.5,.52,.55,1); bg.inputs[1].default_value=.62
    def area(loc,size,pw,col=(1,1,1)):
        d=bpy.data.lights.new('a','AREA'); d.shape='RECTANGLE'; d.size,d.size_y=size; d.energy=pw; d.color=col; o=bpy.data.objects.new('a',d); s.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    area((-5,-8,9),(6,3),1100,(1,.97,.92)); area((8,-5,5),(2,7),420,(.88,.94,1)); area((-9,-3,1),(1.5,6),220)
    global ROOT, MATS, SPIN; MATS={}; SPIN=[]; ROOT=bpy.data.objects.new('root',None); s.collection.objects.link(ROOT); m=Matrix.Identity(4); m[0][1]=SHEAR; ROOT.matrix_world=m
def mat(name):
    if name in MATS: return MATS[name]
    D=dict(steel=((.62,.63,.65),1,.24,0),blade=((.74,.75,.77),1,.2,0),hotblade=((.72,.58,.42),1,.24,0),dark=((.11,.115,.125),.85,.38,0),iron=((.2,.205,.21),.6,.5,.12),shaft=((.8,.8,.82),1,.14,0),brass=((.83,.6,.25),1,.24,0),copper=((.86,.42,.25),1,.22,0),
      cream=((.74,.69,.58),0,.38,.05),grey=((.47,.49,.51),0,.4,.06),navy=((.055,.11,.2),0,.34,.04),green=((.07,.21,.17),0,.36,.04),white=((.82,.81,.78),0,.36,.03),black=((.025,.025,.028),0,.42,.03),brick=((.42,.22,.15),0,.8,.3),alu=((.78,.79,.8),1,.34,0),
      wi=((.36,.02,.22),0,.6,0),qi=((.62,.1,.01),0,.6,0),wo=((.006,.25,.17),0,.6,0),qo=((.02,.08,.4),0,.6,0),th=((.22,.19,.16),0,.4,0),red=((.5,.03,.02),0,.6,0),yellow=((.8,.45,.03),0,.35,0))
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']
    if name.startswith('glow'):
        # flame: bright yellow core, deep orange rim that fades out
        C={'glow':((1,.045,0),(1,.2,.01),1.15,1.9),'glowy':((1,.3,.02),(1,.72,.2),2.0,3.6),'glowb':((.1,.4,1),(.5,.8,1),2,4)}[name]; lw=n.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.5; r=n.new('ShaderNodeValToRGB'); l.new(lw.outputs['Facing'],r.inputs[0]); r.color_ramp.elements[0].color=(*C[1],1); r.color_ramp.elements[1].color=(*C[0],1); r.color_ramp.elements[1].position=.8
        l.new(r.outputs[0],b.inputs['Emission Color']); b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Specular IOR Level'].default_value=0
        q=n.new('ShaderNodeMapRange'); q.inputs['To Min'].default_value=C[3]; q.inputs['To Max'].default_value=C[2]; l.new(lw.outputs['Facing'],q.inputs[0]); l.new(q.outputs[0],b.inputs['Emission Strength'])
        z=n.new('ShaderNodeMapRange'); z.inputs['From Min'].default_value=.35; z.inputs['To Min'].default_value=.95 if name!='glow' else .8; z.inputs['To Max'].default_value=.0; l.new(lw.outputs['Facing'],z.inputs[0]); l.new(z.outputs[0],b.inputs['Alpha'])
    elif name in('water','glass'):
        b.inputs['Base Color'].default_value=(.25,.55,.85,1) if name=='water' else (.85,.95,1,1); b.inputs['Roughness'].default_value=.06; b.inputs['Alpha'].default_value=.62 if name=='water' else .18; b.inputs['Coat Weight'].default_value=1
    else:
        c,me,ro,bu=D[name]; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=me; b.inputs['Roughness'].default_value=ro
        if me==0 and name not in('wi','qi','wo','qo','th','red'): b.inputs['Coat Weight'].default_value=.35; b.inputs['Coat Roughness'].default_value=.15
        nz=n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=7; nz.inputs['Detail'].default_value=4; mr=n.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=ro*.75; mr.inputs['To Max'].default_value=min(1,ro*1.35); l.new(nz.outputs[0],mr.inputs[0]); l.new(mr.outputs[0],b.inputs['Roughness'])
        if bu:
            z=n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=70; bm=n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value=bu; bm.inputs['Distance'].default_value=.02; l.new(z.outputs[0],bm.inputs['Height']); l.new(bm.outputs[0],b.inputs['Normal'])
    MATS[name]=m; return m
def obj(me,parent=None,mats=(),smooth=35):
    for m in mats: me.materials.append(mat(m))
    if smooth:
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth))
    o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); o.parent=parent or ROOT; return o
def bevel(o,w,seg=2):
    m=o.modifiers.new('b','BEVEL'); m.width=w; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(40); m.harden_normals=False; return o
def sm(P,k=6):
    """Catmull-Rom smoothing of a profile, for flames and dished heads."""
    Q=[]; n=len(P)
    for i in range(n-1):
        a,b,c,d=P[max(i-1,0)],P[i],P[i+1],P[min(i+2,n-1)]
        for j in range(k): t=j/k; Q.append(tuple(max(5e-4*(q==1),.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3)) if q else .5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3) for q in(0,1)))
    return Q+[P[-1]]
def rev(prof,m='steel',cap=None,a0=0,a1=360,seg=96,axis='X',at=(0,0,0),parent=None,smooth=35):
    """Revolve a closed section [(axial, radius)] through a0..a1 degrees. Angle 0 is up, 90 faces the viewer. Ends of a partial turn get the cap colour."""
    if m.startswith('glow') and len(prof)>3 and prof[0][1]<.01: prof=sm(prof)
    full=abs(a1-a0)>=359.9; k=max(3,int(seg*abs(a1-a0)/360)); n=len(prof); V=[]; F=[]; mi=[]
    for j in range(k if full else k+1):
        t=math.radians(a0+(a1-a0)*j/k); c,s=math.cos(t),math.sin(t)
        for x,r in prof: V.append({'X':(x,-r*s,r*c),'Z':(r*c,-r*s,x),'Y':(r*s,x,r*c)}[axis])
    R=k
    for j in range(R):
        q=(j+1)%k if full else j+1
        for i in range(n): p=(i+1)%n; F.append((j*n+i,j*n+p,q*n+p,q*n+i)); mi.append(0)
    if not full: F+= [tuple(range(n))[::-1],tuple(k*n+i for i in range(n))]; mi+=[1,1]
    me=bpy.data.meshes.new('r'); me.from_pydata([(x+at[0],y+at[1],z+at[2]) for x,y,z in V],[],F); me.polygons.foreach_set('material_index',mi); me.update()
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    return obj(me,parent,(m,cap or m),smooth)
def disc(x0,x1,r,m='steel',axis='X',at=(0,0,0),parent=None,b=.015,r0=0,**k):
    b=min(b,abs(x1-x0)*.4); return rev([(x0,r0),(x0,r-b),(x0+b,r),(x1-b,r),(x1,r-b),(x1,r0)] if r0 else [(x0,.0005),(x0,r-b),(x0+b,r),(x1-b,r),(x1,r-b),(x1,.0005)],m,axis=axis,at=at,parent=parent,**k)
def box(c,s,m='cream',b=.04,parent=None,rot=None):
    x,y,z=[q/2 for q in s]; V=[(i*x,j*y,k*z) for i in(-1,1) for j in(-1,1) for k in(-1,1)]; F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me=bpy.data.meshes.new('b'); me.from_pydata(V,[],F); me.update(); o=obj(me,parent,(m,),30); o.location=c
    if rot: o.rotation_euler=rot
    return bevel(o,b,3) if b else o
def tube(pts,r,m='steel',parent=None,bend=.18,cyc=False,res=10):
    """Round pipe through points, corners rounded."""
    P=[Vector(p) for p in pts]; Q=[]
    for i,p in enumerate(P):
        if 0<i<len(P)-1 and bend:
            a,b=(P[i-1]-p),(P[i+1]-p); d=min(bend,a.length*.49,b.length*.49); A,B=p+a.normalized()*d,p+b.normalized()*d
            for t in [j/7 for j in range(8)]: Q.append((1-t)**2*A+2*t*(1-t)*p+t*t*B)
        else: Q.append(p)
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=res//2; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(len(Q)-1)
    for i,q in enumerate(Q): s.points[i].co=(*q,1)
    s.use_cyclic_u=cyc; s.use_smooth=True; c.materials.append(mat(m)); o=bpy.data.objects.new('t',c); bpy.context.scene.collection.objects.link(o); o.parent=parent or ROOT; return o
def bolts(x,r,n,size=.035,axis='X',at=(0,0,0),m='dark',parent=None,a0=0,a1=360,depth=.05):
    for i in range(n):
        t=math.radians(a0+(a1-a0)*(i+.5)/n); c,s=math.cos(t)*r,math.sin(t)*r
        p={'X':(at[0],at[1]-s,at[2]+c),'Z':(at[0]+c,at[1]-s,at[2]),'Y':(at[0]+s,at[1],at[2]+c)}[axis]; rev([(x,.0005),(x,size),(x+depth,size),(x+depth,.0005)],m,axis=axis,at=p,seg=6,parent=parent,smooth=10)
def blades(x,r0,r1,n,chord,stag,m='blade',parent=None,twist=20,th=.1,tip=.8,phase=0):
    """One row of aerofoil blades around the X axis as a single mesh."""
    sec=[(-.5,0),(-.3,.5),(0,.62),(.3,.4),(.5,0),(.25,.1),(0,.16),(-.3,.08)]; L=6; V=[]; F=[]
    for b in range(n):
        base=len(V); A=2*PI*(b+phase)/n
        for j in range(L+1):
            f=j/L; r=r0+(r1-r0)*f; g=math.radians(stag+twist*f); c=chord*(1-(1-tip)*f)
            for u,v in sec:
                a,t=u*c,v*c*th*2.2; X=a*math.cos(g)-t*math.sin(g); T=a*math.sin(g)+t*math.cos(g); V.append((x+X,-(r*math.sin(A)+T*math.cos(A)),r*math.cos(A)-T*math.sin(A)))
        k=len(sec)
        for j in range(L):
            for i in range(k): q=(i+1)%k; F.append((base+j*k+i,base+j*k+q,base+(j+1)*k+q,base+(j+1)*k+i))
        F.append(tuple(base+L*k+i for i in range(k)))
    me=bpy.data.meshes.new('bl'); me.from_pydata(V,[],F); me.update(); return obj(me,parent,(m,),40)
def empty(at=(0,0,0)): o=bpy.data.objects.new('e',None); bpy.context.scene.collection.objects.link(o); o.parent=ROOT; o.location=at; return o
def flange(at,d,r,m='steel',pm='cream',ln=.3,n=8):
    """Short nozzle ending in a bolted flange at point `at`, facing direction d ('up','down','left','right')."""
    ax,sg={'up':('Z',1),'down':('Z',-1),'right':('X',1),'left':('X',-1)}[d]; f=lambda a,b:(min(a,b),max(a,b))
    a,b=f(-sg*ln,0); rev([(a,r*.72),(a,r),(b,r),(b,r*.72)],pm,axis=ax,at=at,seg=40); a,b=f(-sg*.09,0); rev([(a,r*.72),(a,r*1.45),(b,r*1.45),(b,r*.72)],m,axis=ax,at=at,seg=40)
    bolts(a-.02 if sg>0 else b-.03,r*1.22,n,.026,ax,at,depth=.05)
def scr(p):
    """Blender point to drawing units (x right, y down)."""
    x,y,z=p; return [(x+SHEAR*y)*U,-(z*math.cos(PITCH)+y*math.sin(PITCH))*U]
def shoot(path,bbox,scale=3,samples=None):
    """bbox in drawing units (x0,y0,x1,y1)."""
    s=bpy.context.scene; x0,y0,x1,y1=bbox; W,H=x1-x0,y1-y0
    cam=s.camera
    if not cam: cd=bpy.data.cameras.new('c'); cd.type='ORTHO'; cam=bpy.data.objects.new('c',cd); s.collection.objects.link(cam); s.camera=cam; cam.rotation_euler=(PI/2-PITCH,0,0)
    cx,cy=(x0+x1)/2/U,-(y0+y1)/2/U; up=Vector((0,math.sin(PITCH),math.cos(PITCH))); fw=Vector((0,math.cos(PITCH),-math.sin(PITCH))); cam.location=Vector((cx,0,0))+up*cy-fw*20; cam.data.ortho_scale=max(W,H)/U; cam.data.clip_end=60
    s.render.resolution_x=round(W*scale); s.render.resolution_y=round(H*scale); s.render.resolution_percentage=100; s.render.filepath=path
    if samples: s.cycles.samples=samples
    bpy.ops.render.render(write_still=True)
