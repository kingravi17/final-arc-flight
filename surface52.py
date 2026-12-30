# final-arc-gpu-facade-52-20261229
"""GPU-synthesized periodic materials used directly by the Cycles render.
One private architectural material job. The only download is the official Blender binary.
"""
import torch as t
import time, hashlib, json
from PIL import Image
from pathlib import Path
from math import tau

RENDER="""import bpy,math,os
from pathlib import Path
from math import sin,cos,tau
root=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
mode=os.environ.get('ARC52_DEVICE','CUDA')
if mode=='CUDA':
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='CUDA'
    prefs.get_devices()
    for d in prefs.devices:d.use=d.type=='CUDA'
    assert any(d.type=='CUDA' and d.use for d in prefs.devices)
    scene.cycles.device='GPU'
else:
    scene.cycles.device='CPU'
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
scene.cycles.samples=6
scene.cycles.max_bounces=0
scene.cycles.use_adaptive_sampling=False
scene.cycles.use_denoising=False
scene.cycles.seed=520711
scene.render.resolution_x=scene.render.resolution_y=4352
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='Standard'
scene.render.filter_size=.96
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('Building skin')
mat.use_nodes=True
nodes=mat.node_tree.nodes
link=mat.node_tree.links.new
shader=nodes.get('Principled BSDF')
shader.inputs['Specular IOR Level'].default_value=.18
def texture(name):
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(root/(name+'.png')))
    tex.extension='EXTEND'
    if name=='material':
        tex.image.colorspace_settings.name='Non-Color'
    return tex.outputs[0]
link(texture('pigment'),shader.inputs['Base Color'])
channels=nodes.new('ShaderNodeSeparateXYZ')
link(texture('material'),channels.inputs[0])
link(channels.outputs[1],shader.inputs['Roughness'])
link(channels.outputs[2],shader.inputs['Metallic'])
bump=nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.63
bump.inputs['Distance'].default_value=.00132
link(channels.outputs[0],bump.inputs['Height'])
link(bump.outputs['Normal'],shader.inputs['Normal'])
# Orthographic camera over an embossed panel. Height samples share the
# texture's UV coordinates. Bottom row of the image maps to V=0.
N=816
height=(root/'heights.raw').read_bytes()
assert len(height)==N*N
points=[];faces=[]
for j in range(N+1):
    for i in range(N+1):
        z=height[(N-1-min(j,N-1))*N+min(i,N-1)]/255-.5
        k=len(points)
        points.append((2*i/N,2*j/N,z*.0128))
        if j and i:
            faces.append((k-N-2,k-N-1,k,k-1))
mesh=bpy.data.meshes.new('Facade relief and deck ribs')
mesh.from_pydata(points,[],faces);mesh.update()
import numpy as np
uv=mesh.uv_layers.new(name='UVMap')
ids=np.empty(len(mesh.loops),np.int32)
mesh.loops.foreach_get('vertex_index',ids)
uv.data.foreach_set('uv',(np.asarray(points,'f')[:,:2][ids]*.5).ravel())
mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
obj=bpy.data.objects.new('Bay geometry',mesh)
scene.collection.objects.link(obj)
obj.data.materials.append(mat)
bpy.ops.object.camera_add(location=(1,1,6))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=2
for angle,power,tint,size in [
    ((.64,.72,.12),3.06,(1,.975,.95),.115),
    ((-.44,-.32,.3),1.5,(.87,.925,1),.26)]:
    bpy.ops.object.light_add(type='SUN',rotation=angle)
    lamp=bpy.context.object.data
    lamp.energy=power;lamp.color=tint;lamp.angle=size
scene.render.filepath=str(root/'lighting.png')
bpy.ops.render.render(write_still=True)
"""

def render_inputs(root,a,b):
    (root/'cycles52.py').write_text(RENDER,encoding='utf8')
    # Repeat 64 pixels of each neighbouring tile to keep light and shadow
    # continuous. A render across the four different materials with no
    # margin would spill shadows from the podium onto an unrelated roof.
    import numpy as np
    def overscan(source):
        out=Image.new('RGB',(4352,4352))
        for x,y in ((0,0),(1,0),(0,1),(1,1)):
            tile=np.asarray(source.crop((x*2048,y*2048,(x+1)*2048,(y+1)*2048)))
            border=np.pad(tile,((64,64),(64,64),(0,0)),mode='wrap')
            out.paste(Image.fromarray(border),(x*2176,y*2176))
        return out
    a,b=overscan(a),overscan(b)
    a.save(root/'pigment.png',compress_level=2)
    b.save(root/'material.png',compress_level=2)
    (root/'heights.raw').write_bytes(b.getchannel(0).resize((816,816),Image.Resampling.BOX).tobytes())
    return root/'cycles52.py'

def crop_render(path):
    out=Image.new('RGB',(4096,4096))
    with Image.open(path) as atlas:
        assert atlas.size==(4352,4352)
        for x,y in ((0,0),(1,0),(0,1),(1,1)):
            i,j=x*2176+64,y*2176+64
            out.paste(atlas.crop((i,j,i+2048,j+2048)).convert('RGB'),(x*2048,y*2048))
    return out

def cycles52(a,b,gpu):
    # Isolated official, hash-pinned Blender build. No login, inputs, user
    # files or credentials. The only host access is the Blender download.
    import urllib.request,subprocess,tempfile
    import os
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        script=render_inputs(root,a,b)
        if not gpu:
            import sys
            subprocess.run([os.environ["ARC52_BLENDER_PYTHON"],"-B",str(script)],check=True,timeout=620,
                           env={**os.environ,"ARC52_DEVICE":"CPU"},cwd=tmp)
            return crop_render(root/"lighting.png")
        dist='blender-4.5.6-linux-x64'
        package=root/'bin.tar.xz'
        digest=hashlib.sha256()
        with urllib.request.urlopen('https://download.blender.org/release/Blender4.5/'+dist+'.tar.xz',timeout=36) as response,package.open('wb') as out:
            while True:
                buf=response.read(1024*1024)
                if not buf:break
                if out.tell()+len(buf)>615000000:raise ValueError('Oversize download')
                out.write(buf)
                digest.update(buf)
        if digest.hexdigest()!='d4a6ba867b35d65cfa16929178bcafaa5d774afef93beda5493cacdcd912b3a6':
            raise ValueError('Unknown binary')
        subprocess.run(['tar','-xf',str(package),'-C',tmp],check=True,timeout=70)
        subprocess.run([str(root/dist/'blender'),'-b','--factory-startup','--python-exit-code','2','--python',str(script)],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=330,check=True)
        return crop_render(root/'lighting.png')

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(520711)
    folder=Path(folder)
    folder.mkdir(exist_ok=True,parents=True)
    axis=(t.arange(n,device=dev)+.5)/n
    y,x=t.meshgrid(axis,axis,indexing='ij')
    def sat(x):return x.clamp(0,1)
    def mix(a,b,r):return a+(b-a)*r
    def ramp(a,b,v):
        q=sat((v-a)/(b-a))
        return q*q*(3-2*q)
    def noise(w,h=None,u=x,v=y):
        h=h or w
        a=t.randn((h,w),device=dev)
        X,Y=u*w,v*h
        i,j=X.floor().long(),Y.floor().long()
        dx,dy=ramp(0,1,X-i),ramp(0,1,Y-j)
        I,J=(i+1)%w,(j+1)%h
        i,j=i%w,j%h
        return mix(mix(a[j,i],a[j,I],dx),mix(a[J,i],a[J,I],dx),dy)
    def fractal(k,d=5,r=.6):
        return sum(noise(k*2**i)*r**i for i in range(d))
    def cell(k,u=x,v=y):
        return t.rand((k,k),device=dev)[(v*k).floor().long()%k,(u*k).floor().long()%k]
    def rgb(*args):return t.stack(args,dim=-1)
    def tint(a,b,r):return rgb(*[mix(a,b,sat(r)) for a,b in zip(a,b)])
    def scale(c,m):return c*m[...,None]
    def dist(x):return ((x+.5)%1-.5).abs()
    def line(z,r):
        return ramp(r,r*.38,dist(z))
    def bands(w,h):
        batch=t.rand((h,w),device=dev)
        return batch[(y*h).long()%h,(x*w).long()%w]
    def over(base,layer,mask):
        return mix(base,layer,sat(mask)[...,None])
    def solid(base,colour,mask):
        return over(base,t.tensor(colour,device=dev,dtype=t.float32),mask)
    def box(du,dv,w,h,blur=.004):
        return ramp(w+blur,w-blur,abs(du))*ramp(h+blur,h-blur,abs(dv))
    def finish():
        plaster=fractal(7,7,.62)
        pores=noise(1280)
        stains=noise(183,11)+.41*noise(456,33)
        wash=ramp(.39,1.72,stains+.32*plaster)
        chip=ramp(.99,1.83,pores*.48+stains*.19+.36*noise(132))
        return plaster,pores,wash,chip
    u=x*6%1-.5
    v=y*4%1-.5
    # Pane tint, blind slats, partly drawn curtains and dim interiors.
    # Reflections and time-dependent illumination are applied in the game.
    def glazing(columns,bright):
        floor=bands(6,4)
        tinting=bands(columns,4)
        shade=bands(columns,4)
        a=x*columns%1
        pane=.61*floor+.39*tinting
        blind=ramp(.012,-.012,v+.52-shade**1.85*.87)
        blade=line(y*251+.09*tinting,.29)
        edge=ramp(.36,.06,dist(a+.11*floor))
        drape=edge*ramp(.43,.89,floor)*(.73+.16*t.sin(38*a))
        sky=noise(4,6)+.45*noise(13,7)
        skylight=ramp(-1.36,1.28,sky+.7*pane-.46*v)
        ambient=ramp(-.3,.48,v+.13*sky)
        glass=tint((43,61,74),(126,158,173),.18*skylight+.72*pane)
        glass=over(glass,tint((116,126,123),(176,171,154),.42*blade+.4*pane),.74*blind)
        glass=solid(glass,(184,174,155),.6*drape)
        glass=solid(glass,(180,207,216),bright*(.32*skylight+.11*ambient))
        shadow=1-.27*ramp(-.17,-.49,v)-.21*ramp(.31,.023,dist(a))
        glaze=scale(glass,shadow+.072*noise(13,11)+.022*noise(63,82))
        return glaze
    def curtain():
        # Deep floor-edge spandrels, anodised horizontal rails, independent
        # vertical frames and alternating pressure caps on tall glass.
        pane=glazing(12,.88)
        salt=noise(236,14)
        dust=ramp(.57,1.96,salt+.31*noise(37,4))
        transom=line(y*4+.25,.018)
        reveal=line(y*4,.14)
        band=line(y*4,.094)
        pier=line(x*6,.032)
        joint=line(x*12,.038)
        split=line(y*4+.123,.018)+line(y*4-.123,.018)
        metal=joint+transom+split+.4*pier
        glint=line(x*12-.018,.013)+line(y*4+.112,.009)
        slab=tint((61,76,84),(127,142,146),.48+.23*noise(9,6))
        skin=over(pane,slab,reveal)
        skin=solid(skin,(85,100,112),band*.73)
        skin=solid(skin,(37,43,48),metal*.87)
        skin=solid(skin,(152,166,169),glint*.84)
        return scale(skin,1-.069*dust+.015*salt),rgb(.19+.134*reveal+.12*band+.29*sat(metal)+.122*pier,
                     .17+.23*sat(metal)+.18*reveal+.13*dust,.20+.22*sat(metal)+.17*band)
    def residential():
        # Different cement batches and sun bleaching, interrupted by a
        # smaller number of projecting ledges and ventilated metal boxes.
        coat,pores,streak,chip=finish()
        glass=glazing(12,.16)
        exposed=.15*bands(6,4)+.16*coat+.29*streak
        cream=tint((211,198,179),(145,126,106),.18+exposed)
        gasket=box(u,v,.309,.276)
        aperture=box(u,v,.282,.249)
        mullion=(line(u,.017)+line(v+.126,.014))*aperture
        sill=box(u,v-.276,.327,.018)
        hood=box(u,v+.29,.356,.024)*ramp(.27,.35,bands(3,4))
        stain=ramp(.21,.46,v)*ramp(.36,.22,abs(u))*streak
        slab=line(y*4,.016)
        vent=box(u-.387,v-.136,.072,.073)*ramp(.58,.62,bands(6,4))
        slats=line(y*224,.33)*vent
        lintel=box(u,v+.314,.343,.01)
        brick=line(y*72,.048)*.16+line(x*47+t.floor(y*72)%2*.5,.036)*.1
        paint=scale(cream,1-.052*chip+.031*pores-.139*stain-.087*slab-.17*brick)
        paint=solid(paint,(93,87,77),gasket)
        paint=over(paint,glass,aperture)
        paint=solid(paint,(196,200,197),mullion*.86)
        paint=solid(paint,(188,181,162),sill+hood+vent)
        paint=solid(paint,(71,71,64),slats+.53*lintel)
        return paint,rgb(.61+.012*pores-.043*brick-.043*slab-.23*gasket-.24*aperture+
                         .14*mullion+.24*sill+.28*hood+.18*vent-.08*slats,
                         .81-.59*aperture+.12*mullion+.066*pores-.24*vent,.011+.18*aperture+.21*vent)
    def precast():
        # Precast concrete with recessed clerestories, structural piers,
        # narrow vent panels, form ties and runoff below the openings.
        coat,pores,streak,chip=finish()
        curtain=glazing(18,.39)
        seam=line(x*6,.011)+line(y*4,.014)
        pier=line(x*6,.077)
        notch=line(x*6+.057,.007)
        window=box(u,v,.406,.204)
        recess=box(u,v,.426,.227)
        grille=window*ramp(.69,.71,bands(6,4))*ramp(.117,.14,-u)
        louvers=line(y*131,.31)*grille
        bar=(line(u*3+.5,.033)+line(v-.048,.01))*window
        ties=(ramp(.015,.009,((abs(u)-.344)**2+(abs(v)-.357)**2).sqrt()))
        rust=ramp(-.05,.87,coat*.4+.37*noise(31,13))
        slab=tint((192,194,185),(136,122,105),.14*rust+.21*streak+.16*coat+.26*bands(6,4))
        trim=box(u,v-.235,.43,.012)
        slab=scale(slab,1+.041*pores-.095*chip-.22*seam+.036*pier-.29*ties-.072*notch)
        slab=solid(slab,(61,64,63),recess)
        slab=over(slab,curtain,window)
        slab=solid(slab,(67,75,79),bar+grille)
        slab=solid(slab,(147,152,151),.79*louvers+trim)
        return slab,rgb(.67+.016*pores-.18*seam+.095*pier-.1*notch-.27*recess-.24*window+
                         .12*bar+.092*louvers+.14*grille-.11*ties+.115*trim,
                         .81+.045*pores-.61*window+.18*bar+.32*grille,.017+.22*window+.21*bar)
    def roof():
        # Partly oxidized standing seam stock, flashing, roof drains, a
        # service route and fan grilles on small raised equipment pads.
        grain=noise(955)
        moss=fractal(8,6)
        salt=noise(151,15)
        rust=ramp(.66,1.89,moss*.43+.41*grain+.53*salt)
        rib=line(x*33+.37,.065)
        bead=line(x*33+.355,.024)
        lap=line(y*4+.161,.011)
        bolt=rib*line(y*31+.036,.12)
        strip=line(x*2+.33,.074)
        flashing=line(x*2+.407,.014)
        pipe=line(y+.245,.005)+line(y+.223,.004)
        rail=line(x+.831,.004)+line(x+.788,.004)
        cap=(dist(x*3+.22)**2+dist(y*3+.35)**2).sqrt()
        drain=ramp(.036,.021,cap)
        grid=line(x*238,.34)*drain
        deck=tint((164,168,166),(109,117,121),.47+.12*moss+.068*salt+.194*bands(33,4))
        deck=solid(deck,(159,106,71),.48*rust)
        deck=scale(deck,.987+.048*grain-.089*rib+.141*bead-.29*lap-.15*bolt-.11*strip+.128*flashing)
        deck=solid(deck,(83,87,87),drain)
        deck=solid(deck,(138,140,143),grid+.74*pipe+rail)
        height=.145+.084*rib+.043*lap+.08*bolt+.046*strip+.123*flashing+.018*grain+.104*pipe+.085*rail-.144*drain+.056*grid
        for a,b,w,h in [(.31,.215,.091,.074),(.669,.612,.057,.084),(.308,.38,.09,.051)]:
            X,Y=x-a,y-b
            base=box(X,Y,w+.008,h+.008,.001)
            vent=box(X,Y,w,h,.0014)
            lid=box(X,Y,w-.004,h-.004,.001)
            gap=box(X+.011,Y,w-.028,h-.011,.001)
            fan=ramp(.034,.032,(X*X+Y*Y).sqrt())
            screen=line(y*293,.28)
            cage=line(t.sqrt(X**2+Y**2)*184,.32)*fan
            deck=solid(deck,(76,77,77),base)
            deck=solid(deck,(177,175,166),vent)
            deck=solid(deck,(154,158,158),lid)
            deck=solid(deck,(91,95,98),gap)
            deck=solid(deck,(158,168,169),gap*screen)
            deck=solid(deck,(55,61,64),fan)
            deck=solid(deck,(122,130,133),cage)
            height+=.155*base+.294*vent+.065*lid-.086*gap-.092*fan+.049*cage
        return deck,rgb(height,.54+.12*rust+.037*moss,.225-.085*rust+.06*rib)
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((curtain,residential,precast,roof)):
        color,surface=fn()
        for dst,raw in [(a,color),(b,surface*255)]:
            dst.paste(Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy()),(i%2*n,i//2*n))
    if gpu:
        t.cuda.empty_cache()
    report={'version':'52.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,key,quality):
        f=folder/('facade'+key+'52.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()
    save(a,'paint',96)
    save(b,'data',95)
    try:
        c=cycles52(a,b,gpu)
        assert c.size==(4096,4096)
        save(c,'lit',94)
        report['cycles']='4.5.6 Cycles '+('CUDA' if gpu else 'CPU')+' / 4352 / 665856 quads / 6 samples'
    except Exception as e:
        if not gpu:raise
        report['cycles']='Remote renderer unavailable '+type(e).__name__
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt52.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
