# final-arc-gpu-urban-58-20270102
"""Materials for mapped roads and roof decks, with relief via Cycles.
One private urban material job. The only download is the official Blender binary.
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
mode=os.environ.get('ARC54_DEVICE','CUDA')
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
scene.cycles.seed=580102
scene.render.resolution_x=scene.render.resolution_y=4352
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='Standard'
scene.render.filter_size=.96
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('Urban coverings')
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
        points.append((2*i/N,2*j/N,z*.0227))
        if j and i:
            faces.append((k-N-2,k-N-1,k,k-1))
mesh=bpy.data.meshes.new('Aggregate and panel relief')
mesh.from_pydata(points,[],faces);mesh.update()
import numpy as np
uv=mesh.uv_layers.new(name='UVMap')
ids=np.empty(len(mesh.loops),np.int32)
mesh.loops.foreach_get('vertex_index',ids)
uv.data.foreach_set('uv',(np.asarray(points,'f')[:,:2][ids]*.5).ravel())
mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
obj=bpy.data.objects.new('Ladakh rock and alluvial surfaces',mesh)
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
    (root/'cycles54.py').write_text(RENDER,encoding='utf8')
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
    return root/'cycles54.py'

def crop_render(path):
    out=Image.new('RGB',(4096,4096))
    with Image.open(path) as atlas:
        assert atlas.size==(4352,4352)
        for x,y in ((0,0),(1,0),(0,1),(1,1)):
            i,j=x*2176+64,y*2176+64
            out.paste(atlas.crop((i,j,i+2048,j+2048)).convert('RGB'),(x*2048,y*2048))
    return out

def cycles58(staged):
    # Isolated official, hash-pinned Blender build. No login, inputs, user
    # files or credentials. The only host access is the Blender download.
    import urllib.request,subprocess,tempfile
    import os
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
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
        for a,b in staged:
            script=render_inputs(root,a,b)
            subprocess.run([str(root/dist/'blender'),'-b','--factory-startup','--python-exit-code','2','--python',str(script)],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=330,check=True)
            yield crop_render(root/'lighting.png')

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(561231)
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
    def rgb(*args):return t.stack(args,dim=-1)
    def tint(a,b,r):return rgb(*[mix(a,b,sat(r)) for a,b in zip(a,b)])
    def scale(c,m):return c*m[...,None]
    def dist(x):return ((x+.5)%1-.5).abs()
    def over(base,layer,mask):
        return mix(base,layer,sat(mask)[...,None])
    def solid(base,colour,mask):
        return over(base,t.tensor(colour,device=dev,dtype=t.float32),mask)
    def warp(k):
        return sum(noise(k*2**i)*.504**i for i in range(5))
    def facets(u,v,k):
        # Worley contact lines plus separate per-fragment pigment, slope and
        # height. Sampling all nine neighbours preserves fragments crossing
        # a panel boundary, including the sides of slanted material beds.
        U,V=k*u,k*v
        ix,iy=U.floor().long(),V.floor().long()
        du,dv=U-ix,V-iy
        table=t.rand((k,k,4),device=dev)
        near=t.full_like(x,10.)
        second=near
        colour=rake=level=t.zeros_like(x)
        for di in (-1,0,1):
            for dj in (-1,0,1):
                cell=table[(iy+dj)%k,(ix+di)%k]
                a=du-di-.115-.77*cell[...,0]
                b=dv-dj-.115-.77*cell[...,1]
                d2=a*a+b*b
                good=d2<near
                second=t.minimum(second,t.maximum(near,d2))
                near=t.minimum(near,d2)
                colour=t.where(good,cell[...,2],colour)
                rake=t.where(good,(cell[...,2]-.5)*a+(cell[...,3]-.5)*b,rake)
                level=t.where(good,cell[...,3],level)
        return (second.sqrt()-near.sqrt()).clamp(0,1),colour,rake,level
    # Each square covers a repeating surface. Architectural edges, building
    # heights, roads, slope and sun direction are supplied in world space.
    def asphalt():
        grit=noise(1601)
        wear=fractal(9,6,.67)
        u=x+.009*warp(5)+.0017*noise(78)
        v=y+.007*warp(5)+.0017*noise(78)
        seams,_,_,_=facets(u,v,7)
        gravel,hue,rake,depth=facets(x,y,338)
        split=ramp(.034,.001,seams)*ramp(-.41,.42,wear)
        chip=ramp(.06,.22,gravel)
        cuts=dist(3*x+.002*noise(139))
        seal=ramp(.016,.004,cuts)*ramp(.21,.9,noise(4,11))
        patch=ramp(.035,.019,dist(x+.053+.001*grit))*ramp(.21,.18,dist(y+.156))
        bed=tint((54,58,61),(119,116,107),.45+.117*wear+.13*noise(49,8)+.27*(hue-.5)*chip+.093*grit)
        bed=scale(bed,(.86+.14*chip+.13*rake+.075*grit)*(1-.47*split-.43*seal-.17*patch))
        level=.35+.22*depth+.13*chip+.049*grit+.039*wear-.21*split+.05*seal+.024*patch
        return bed,rgb(level,.85-.21*seal-.16*patch-.056*grit,t.zeros_like(level))
    def terrace():
        grit=noise(1467)
        limestone=fractal(6,6,.66)
        runs=noise(93,7)+.69*noise(242,26)
        u=x+.0018*warp(14)
        v=y+.0018*warp(14)
        wall=t.minimum(dist(u*4),dist(v*5))
        joint=ramp(.027,.004,wall)
        damp=ramp(.13,.018,wall)*ramp(.29,.91,.44+.28*limestone+.13*grit)
        mask,iron,_,_=facets(u+.004*noise(49),v,9)
        cracks=ramp(.022,.002,mask)*ramp(.27,.82,iron)
        stale=sat(.43-.093*limestone-.065*runs+.044*grit+.22*damp)
        tone=tint((197,190,171),(103,97,88),stale)
        pigment=scale(tone,1-.22*damp-.28*joint-.237*cracks+.047*grit+.053*noise(49))
        height=.59+.055*limestone+.043*grit-.26*joint-.18*cracks
        return pigment,rgb(height,.74+.047*runs+.059*grit,t.zeros_like(height))
    def metal():
        stains=noise(98,6)+.41*noise(386,29)
        profile=dist(36*x)
        rib=ramp(.17,.089,profile)
        fold=ramp(.079,.012,dist(6*x))
        lap=ramp(.026,.003,dist(3*y+.002*noise(98)))
        bolt=ramp(.07,.004,((dist(12*x))**2+dist(12*y)**2).sqrt())
        patina=ramp(.61,1.61,fractal(8)+.18*stains+.45*lap+.35*fold)
        pigment=tint((159,172,175),(123,82,55),patina)
        pigment=scale(pigment,1+.057*stains+.073*rib-.23*lap-.16*fold+.12*bolt+.039*noise(1511))
        h=.24+.24*rib+.32*fold+.18*bolt+.085*lap+.011*stains
        return pigment,rgb(h,.44+.28*patina+.052*stains,t.zeros_like(h))
    def concrete():
        stains=fractal(6,6,.61)
        grit=noise(1507)
        chip=noise(173,306)
        u=x+.00057*noise(116)
        v=y+.00046*noise(93)
        saw=t.minimum(dist(4*u),dist(4*v))
        lines=ramp(.014,.002,saw)
        seam,chipTone,_,_=facets(x+.007*warp(5),y+.007*warp(6),6)
        cracks=ramp(.024,.001,seam)*ramp(.2,.9,chipTone)
        salt=.58+.12*stains+.064*chip+.069*grit+.061*noise(345,16)
        base=tint((103,99,91),(187,183,168),salt)
        h=.47+.027*stains+.046*grit+.032*chip-.21*lines-.21*cracks
        return scale(base,1-.32*lines-.25*cracks),rgb(h,.79+.061*grit,t.zeros_like(h))
    report={'version':'58.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,prefix,key,quality):
        f=folder/(prefix+key+'58.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()

    # Render four independent surfaces in a single Cycles pass.
    staged=[]
    for prefix,panels in [('urban',(asphalt,terrace,metal,concrete))]:
        a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
        for i,fn in enumerate(panels):
            color,surface=fn()
            for dst,raw in [(a,color),(b,surface*255)]:
                dst.paste(Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy()),(i%2*n,i//2*n))
            del color,surface,raw
        save(a,prefix,'paint',95)
        save(b,prefix,'data',94)
        staged.append((a,b))
    if gpu:t.cuda.empty_cache()
    assert gpu and n==2048
    for prefix,image in zip(('urban',),cycles58(staged)):
        assert image.size==(4096,4096)
        save(image,prefix,'lit',94)
    report['cycles']='4.5.6 Cycles CUDA / 1 x 4352 / 665856 quads / 6 samples'
    report['elapsed']=round(time.monotonic()-started,2)
    assert len(report['files'])==3
    (folder/'receipt58.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
