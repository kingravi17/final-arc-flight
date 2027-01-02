# final-arc-cpu-biome-59-20270102
"""Mountain rock, colluvium, meadows and alluvial soils, with relief via Cycles.
One private biome material job. The only download is the official Blender binary.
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
mode=os.environ.get('ARC54_DEVICE','CPU')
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
scene.cycles.seed=590102
scene.render.resolution_x=scene.render.resolution_y=4352
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='Standard'
scene.render.filter_size=.96
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('Metamorphic stone and alluvium')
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
        points.append((2*i/N,2*j/N,z*.0363))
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

def cycles59(staged):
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
            subprocess.run([str(root/dist/'blender'),'-b','--factory-startup','--python-exit-code','2','--python',str(script)],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=1500,check=True)
            yield crop_render(root/'lighting.png')

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU not configured')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(590125)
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
    # Periodic natural strata. The game supplies the actual terrain slopes,
    # satellite colours, sun vector, exposure and real-world coordinates.
    def rock(base,h,r):
        return base,rgb(sat(h),r.clamp(.55,.99),t.zeros_like(h))
    def gneiss():
        # Drag-folded mineral bedding with two scales of discontinuity.
        a=warp(3)
        u=x+.038*warp(5)+.007*noise(37)
        v=y+.068*a+.009*warp(21)
        contact,tone,_,throw=facets(u,v,9)
        fracture,grain,_,depth=facets(x+.009*warp(9),y+.011*warp(11),46)
        bed=v*31+u*7+throw*.93
        seam=ramp(.14,.018,dist(bed))
        crack=ramp(.082,.001,contact)+.82*ramp(.094,.002,fracture)
        edge=ramp(.007,.038,contact)*ramp(.122,.048,contact)
        mineral=t.sin(tau*bed)*.51+.32*t.cos(tau*(13*u+49*v))
        grit=fractal(103,4,.62)
        grade=.42+.19*tone+.087*a+.19*mineral+.073*grit+.07*depth
        base=tint((55,53,54),(181,156,133),grade)
        base=solid(base,(199,191,183),.34*seam*grain)
        base=scale(base,1-.233*crack+.122*edge)
        h=.25+.227*throw+.086*depth+.111*mineral+.064*grit-.146*crack+.042*edge
        return rock(base,h,.83+.081*grit-.09*seam)
    def talus():
        # Angular stones and finer fragments interleaved with pale fines.
        flow=warp(6)
        u=x+.033*flow+.008*warp(22)
        v=y+.024*warp(4)
        edge,tone,rake,throw=facets(u,v,33)
        grit,g,_,b=facets(x+.003*warp(52),y+.003*warp(44),128)
        fine=fractal(155,4,.56)
        field=ramp(-.48,.90,noise(14,6,u,v)+.4*noise(26,15))
        chips=ramp(.01,.32,grit)*(.58+.42*b)
        face=ramp(.007,.191,edge)*ramp(.035,.3,throw)
        light=.43+.093*flow+.091*fine
        stones=tint((62,59,51),(184,166,146),light+.33*(tone-.5)+.22*(rake-.5))
        dust=tint((93,76,61),(197,176,143),light+.23*(g-.5))
        h=.253+.058*fine+.053*flow+mix(.205*chips,.37*face*(.56+.44*throw),field)
        base=over(dust,stones,field)
        return rock(scale(base,.825+.33*mix(chips,face,field)),h,.91+.068*fine-.088*field)
    def meadow():
        # Strands of dry and wet grass, low shrubs and exposed root soil.
        u=x+.029*warp(7)
        v=y+.013*warp(9)
        patch=warp(5)
        sprigs=noise(377,137,u,v)+.51*noise(688,283,u,v)
        straw=noise(120,678,x+.005*noise(27),y)
        tufts=.64*noise(45,36,u,v)+.36*noise(133)+.13*sprigs
        earth=ramp(.41,1.39,.63*patch+.52*warp(13))
        green=tint((43,46,25),(151,153,80),.48+.11*patch+.172*tufts+.076*sprigs)
        dry=tint((88,62,42),(184,152,93),.55+.097*straw+.11*noise(87))
        h=.52+.119*tufts+.044*sprigs+.052*patch-.178*earth+.026*straw
        return rock(over(green,dry,earth),h,.844+.064*tufts+.043*sprigs)
    def wash():
        # Fluvial terraces, braided silt and elongated rills. Long axis
        # follows local drainage when projected onto a steep hillside.
        u=x+.034*warp(4)+.004*noise(33,23)
        v=y+.018*warp(5)
        ripples=noise(211,25,u,v)+.45*noise(483,83,u,v)
        cuts=dist(12*u+2*v+.132*noise(9,6,u,v))
        vein=ramp(.13,.008,cuts)
        bank=ramp(.085,.18,cuts)*ramp(.29,.15,cuts)
        fine=fractal(141,4,.53)
        bar=noise(24,7,u,v)+.55*noise(69,14,u,v)
        h=.47+.087*bar+.042*fine+.045*ripples-.183*vein+.064*bank
        colour=tint((92,76,65),(205,179,148),.55+.107*bar+.104*ripples+.075*fine)
        return rock(scale(colour,1.-.23*vein+.056*bank),h,.862+.062*fine-.076*vein)
    report={'version':'59.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,prefix,key,quality):
        f=folder/(prefix+key+'59.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()

    # Render four independent surfaces in a single Cycles pass.
    staged=[]
    for prefix,panels in [('biome',(gneiss,talus,meadow,wash))]:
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
    assert not gpu and n==2048
    for prefix,image in zip(('biome',),cycles59(staged)):
        assert image.size==(4096,4096)
        save(image,prefix,'lit',94)
    report['cycles']='4.5.6 Cycles CPU / 1 x 4352 / 665856 quads / 6 samples'
    report['elapsed']=round(time.monotonic()-started,2)
    assert len(report['files'])==3
    (folder/'receipt59.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working',gpu=False)
