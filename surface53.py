# final-arc-gpu-nature-53-20261229
"""GPU-synthesized periodic materials used directly by the Cycles render.
One private landscape material job. The only download is the official Blender binary.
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
mode=os.environ.get('ARC53_DEVICE','CUDA')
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
scene.cycles.seed=530719
scene.render.resolution_x=scene.render.resolution_y=4352
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='Standard'
scene.render.filter_size=.96
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('Landscape coverings')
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
        points.append((2*i/N,2*j/N,z*.0172))
        if j and i:
            faces.append((k-N-2,k-N-1,k,k-1))
mesh=bpy.data.meshes.new('Foliage and mineral relief')
mesh.from_pydata(points,[],faces);mesh.update()
import numpy as np
uv=mesh.uv_layers.new(name='UVMap')
ids=np.empty(len(mesh.loops),np.int32)
mesh.loops.foreach_get('vertex_index',ids)
uv.data.foreach_set('uv',(np.asarray(points,'f')[:,:2][ids]*.5).ravel())
mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
obj=bpy.data.objects.new('Canopy relief',mesh)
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
    (root/'cycles53.py').write_text(RENDER,encoding='utf8')
    # Repeat 64 pixels of each neighbouring tile to keep light and shadow
    # continuous. A render across the four different materials with no
    # margin would spill shadows from one panel onto an unrelated surface.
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
    return root/'cycles53.py'

def crop_render(path):
    out=Image.new('RGB',(4096,4096))
    with Image.open(path) as atlas:
        assert atlas.size==(4352,4352)
        for x,y in ((0,0),(1,0),(0,1),(1,1)):
            i,j=x*2176+64,y*2176+64
            out.paste(atlas.crop((i,j,i+2048,j+2048)).convert('RGB'),(x*2048,y*2048))
    return out

def cycles53(a,b,gpu):
    # Isolated official, hash-pinned Blender build. No login, inputs, user
    # files or credentials. The only host access is the Blender download.
    import urllib.request,subprocess,tempfile
    import os
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        script=render_inputs(root,a,b)
        if not gpu:
            import sys
            subprocess.run([os.environ["ARC53_BLENDER_PYTHON"],"-B",str(script)],check=True,timeout=620,
                           env={**os.environ,"ARC53_DEVICE":"CPU"},cwd=tmp)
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
    t.manual_seed(530719)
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
    def over(base,layer,mask):
        return mix(base,layer,sat(mask)[...,None])
    def solid(base,colour,mask):
        return over(base,t.tensor(colour,device=dev,dtype=t.float32),mask)
    def frond(rate,u,v,needle=False):
        # Several rotated leaf fields, joined periodically in both dimensions.
        # The random local coordinates stay inside each tile even at the tips.
        i=(u*rate).floor().long()%rate
        j=(v*rate).floor().long()%rate
        lut=t.rand((rate,rate,4),device=dev)[j,i]
        du=u*rate%1-.5+.135*(lut[...,0]-.5)
        dv=v*rate%1-.5+.135*(lut[...,1]-.5)
        angle=tau*lut[...,2]
        if needle:angle=.73*angle+.91*noise(23)
        cs,sn=angle.cos(),angle.sin()
        along=(du*cs+dv*sn)/(.2+.18*lut[...,3])
        side=du*sn-dv*cs
        flat=(1-along**2).clamp_min(0).sqrt()
        if needle:
            width=(.024+.057*lut[...,1])*flat
        else:
            lobes=.84+.16*t.cos(14*along+1.2)+.044*t.sin(39*along)
            width=(.134+.097*lut[...,1])*flat*lobes
        aa=.61*rate/n
        extent=width-side.abs()
        leaf=ramp(-aa,aa,extent)*(1-ramp(.94,1.05,along.abs()))
        midrib=ramp(.019+aa,0,side.abs())*leaf
        sun=(.76+.4*lut[...,3]+.07*cs+.08*t.sign(side))*leaf
        return leaf,sun,midrib
    def crown(needle):
        # Domain warp and integer-period rotations hide the scatter lattice.
        u=x+.009*noise(8)+.002*noise(42)
        v=y+.009*noise(8)+.002*noise(42)
        large=fractal(4,5,.56)
        medium=noise(27,35,u,v)+.72*noise(68,43,u,v)
        h=fractal(119,4,.63)
        # Narrow forks in the occluded hollows are visible through the leaves.
        turn=noise(7,8,u,v)
        fork=dist(u*11+.52*t.sin(6*tau*v)+.32*turn)
        twig=ramp(.031,.006,fork)
        branch=twig+.68*ramp(.017,.003,dist((u+v)*20+.25*noise(15)))*ramp(.29,.09,fork)
        foliage=sat(.47+.106*large+.115*medium+.076*h)
        root=(23,35,24) if needle else (28,38,21)
        bud=(119,142,82) if needle else (158,176,84)
        pigment=tint(root,bud,foliage)
        pigment=solid(pigment,(119,95,69),branch*(1-foliage)*.94)
        leafmass=t.zeros_like(x)
        rough=.71-.13*foliage
        for k,rate in enumerate((69,91,104,129,163,172,218,252) if needle else (47,73,93,108,126,153)):
            dx=.14*(k+1)
            ax=u+dx+.0011*noise(55)
            ay=v+.67*dx+.0012*noise(58)
            if k%3==1:ax,ay=ax+ay,ay-ax
            if k%3==2:ax,ay=ay,-ax
            leaf,sun,rib=frond(rate,ax,ay,needle)
            tintshift=(.27+.058*k)
            leafmass=leafmass*(1-leaf)+sun*tintshift+.059*rib
            pigment=scale(pigment,1.-.55*leaf+.40*sun+.17*rib)
            pigment=over(pigment,tint(root,bud,sat(foliage*.62+.42*sun-.01*k)),leaf*.58)
            rough-=.019*leaf
        crags=.19*large+.13*medium+.064*h
        light=.79+.33*leafmass+.13*medium+.087*h+.034*noise(1324)
        light=light.clamp(.29,1.45)
        pigment=scale(pigment,light)
        relief=.36+.54*crags+.28*leafmass+.045*branch+.035*noise(740)
        return pigment,rgb(relief,rough,t.zeros_like(x))
    def meadow():
        s=fractal(5,6,.57)
        u=x+.023*noise(4)+.0024*noise(33)
        v=y+.019*noise(5)+.0017*noise(25)
        channel=noise(9,24,u,v)
        turf=noise(45,61,u,v)
        clump=.63*noise(124,89,u,v)+.47*noise(268,131,u,v)
        blade=noise(652,322,u,v)+.53*noise(1350,712,u,v)
        grit=noise(1331)
        wind=noise(97,15,u,v)+.5*noise(191,39,u,v)
        tufts=frond(189,u,v,True)[0]+frond(256,u+.37,v-.31,True)[0]
        field=ramp(-.73,.58,.24+.53*s+.44*channel+.29*turf+.31*clump+.18*blade)
        grass=tint((103,113,58),(153,144,87),.35+.19*channel+.28*clump+.13*wind)
        earth=tint((104,76,54),(162,137,110),.48+.14*turf+.14*grit+.07*s)
        bush=ramp(.89,1.73,.77*turf+.26*clump+.15*grit+.11*s)
        pebble=ramp(.94,1.65,.49*grit+.46*blade+.52*clump)*(.97-.69*field)
        ground=over(earth,grass,field)
        ground=solid(ground,(196,182,158),pebble)
        ground=solid(ground,(52,71,41),.78*bush)
        ground=scale(ground,.94+.045*blade+.044*grit+.042*clump+.059*wind+.077*tufts)
        level=.24+.04*s+.04*channel+.015*wind+.031*grit+.055*blade+.065*clump+.22*bush+.105*field+.091*pebble+.064*tufts
        return ground,rgb(level,.81-.12*pebble+.054*clump,t.zeros_like(x))
    def masonry():
        # Weathered lime wash with broken edges, kiln colours and aggregate.
        large=fractal(5,7,.64)
        stone=fractal(56,4,.68)
        grain=noise(1312)
        salt=noise(371)+.58*grain
        leak=noise(104,5)+.57*noise(316,19)
        patch=ramp(.37,1.25,.45*large+.29*stone+.25*salt+.19*leak)
        u=x*18+.013*noise(137)+.019*grain
        v=y*42+.016*noise(135)+.021*grain
        u+=.5*(v.floor()%2)
        joint=t.maximum(ramp(.054,.012,dist(u)),ramp(.093,.043,dist(v)))
        bed=t.rand((42,18),device=dev)[v.floor().long()%42,u.floor().long()%18]
        brick=tint((131,87,66),(182,136,99),bed)
        brick=solid(brick,(141,135,121),joint)
        lime=tint((147,141,128),(189,181,169),.52+.112*large+.11*stone)
        wall=over(lime,brick,patch)
        pit=ramp(1.31,2.32,.74*grain+.37*salt+.25*stone)
        verdigris=ramp(.92,2.,.63*large-.18*leak+.34*stone)
        wall=solid(wall,(102,110,81),.6*verdigris)
        wall=scale(wall,.988+.038*leak+.048*grain+.035*salt-.127*pit+.025*stone)
        level=.674-.24*patch-.14*patch*joint-.085*pit+.041*grain+.022*stone+.014*large
        return wall,rgb(level,.76+.14*patch+.035*leak,t.zeros_like(x))
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((lambda:crown(False),lambda:crown(True),meadow,masonry)):
        color,surface=fn()
        for dst,raw in [(a,color),(b,surface*255)]:
            dst.paste(Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy()),(i%2*n,i//2*n))
    if gpu:
        t.cuda.empty_cache()
    report={'version':'53.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,key,quality):
        f=folder/('nature'+key+'53.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()
    save(a,'paint',96)
    save(b,'data',95)
    try:
        c=cycles53(a,b,gpu)
        assert c.size==(4096,4096)
        save(c,'lit',94)
        report['cycles']='4.5.6 Cycles '+('CUDA' if gpu else 'CPU')+' / 4352 / 665856 quads / 6 samples'
    except Exception as e:
        if not gpu:raise
        report['cycles']='Remote renderer unavailable '+type(e).__name__
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt53.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
