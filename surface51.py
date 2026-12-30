# final-arc-gpu-material-51-20261229
"""GPU-synthesized periodic materials used directly by the Cycles render.
One procedural flight material job. The only download is the official Blender binary.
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
mode=os.environ.get('ARC51_DEVICE','CUDA')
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
scene.cycles.seed=510411
scene.render.resolution_x=scene.render.resolution_y=4096
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='Standard'
scene.render.filter_size=.96
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0
mat=bpy.data.materials.new('Airframe')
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
bump.inputs['Distance'].default_value=.0018
link(channels.outputs[0],bump.inputs['Height'])
link(bump.outputs['Normal'],shader.inputs['Normal'])
# Orthographic camera over an embossed panel. Height samples share the
# texture's UV coordinates. Bottom row of the image maps to V=0.
N=512
height=(root/'heights.raw').read_bytes()
assert len(height)==N*N
points=[];faces=[]
for j in range(N+1):
    for i in range(N+1):
        z=height[(N-1-min(j,N-1))*N+min(i,N-1)]/255-.5
        k=len(points)
        points.append((2*i/N,2*j/N,z*.0031))
        if j and i:
            faces.append((k-N-2,k-N-1,k,k-1))
mesh=bpy.data.meshes.new('Pressed skins')
mesh.from_pydata(points,[],faces);mesh.update()
import numpy as np
uv=mesh.uv_layers.new(name='UVMap')
ids=np.empty(len(mesh.loops),np.int32)
mesh.loops.foreach_get('vertex_index',ids)
uv.data.foreach_set('uv',(np.asarray(points,'f')[:,:2][ids]*.5).ravel())
mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),bool))
obj=bpy.data.objects.new('Alloy',mesh)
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
    (root/'cycles51.py').write_text(RENDER,encoding='utf8')
    a.save(root/'pigment.png',compress_level=2)
    b.save(root/'material.png',compress_level=2)
    (root/'heights.raw').write_bytes(b.getchannel(0).resize((512,512),Image.Resampling.BOX).tobytes())
    return root/'cycles51.py'

def cycles51(a,b,gpu):
    # Isolated official, hash-pinned Blender build. No login, inputs, user
    # files or credentials. The only host access is the Blender download.
    import urllib.request,subprocess,tempfile
    import os
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        script=render_inputs(root,a,b)
        if not gpu:
            import sys
            subprocess.run([os.environ["ARC51_BLENDER_PYTHON"],"-B",str(script)],check=True,timeout=620,
                           env={**os.environ,"ARC51_DEVICE":"CPU"},cwd=tmp)
            return Image.open(root/"lighting.png").convert("RGB")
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
        return Image.open(root/'lighting.png').convert('RGB')

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(510411)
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
    def line(z,w):
        return ramp(w,w*.15,dist(z))
    def paint(raw=False):
        # Two sets of seams, offset inspection doors, drain lines and
        # countersunk rivets. Slight variations of the paint batches.
        u=x*(3 if raw else 2)+.246
        v=y*(4 if raw else 3)+.374
        du,dv=dist(u),dist(v)
        seams=t.maximum(line(u,.004),line(v,.006))
        flange=t.maximum(line(u,.022),line(v,.023))
        row=((dist(v*15)/.098)**2+((du-.018)/.0062)**2).sqrt()
        row2=((dist(u*21)/.119)**2+((dv-.024)/.0072)**2).sqrt()
        riv=t.minimum(row,row2)
        rim=ramp(1.17,.84,riv)*ramp(.44,.87,riv)
        cap=ramp(.84,.31,riv)
        # Rounded maintenance covers and their quarter turn screws.
        a=dist(x+.252)-.108
        b=dist(y+.221)-.058
        door=(a.clamp_min(0)**2+b.clamp_min(0)**2).sqrt()+t.minimum(t.maximum(a,b),t.zeros_like(a))-.022
        gasket=ramp(.002,.00013,abs(door))
        latch=(((a+.004)/.0035)**2+((b+.005)/.0035)**2).sqrt()
        screw=ramp(1.15,.69,latch)
        skin=cell(3 if raw else 2,u/(3 if raw else 2),v/(3 if raw else 2))-.5
        grain=noise(142,1712)*.47+noise(32,994)*.8
        patina=noise(22,47)+.43*fractal(9,5)
        runoff=ramp(.45,1.55,noise(221,13)+.36*patina)
        hatch=ramp(.001,-.001,door)
        wear=.112*rolloff(riv)+.34*seams+.092*flange+.225*rim+.47*gasket+.31*screw
        value=.992+.038*hatch+.05*skin+.045*cap-wear-.026*runoff
        if raw:
            pigment=tint((139,148,158),(171,178,182),.45+.17*patina)
            value+=.062*grain+.087*skin
        else:
            pigment=tint((225,231,233),(199,196,182),.11+.17*patina+.15*runoff)
            value+=.011*grain
        return scale(pigment,value),rgb(.54+.11*hatch-.29*seams-.17*rim+.12*cap-.29*gasket-.12*screw+.013*grain,
                 (.49 if raw else .36)+.085*runoff+.042*grain+.12*seams,.38+.05*grain if raw else .018+.12*cap)
    def rolloff(r):
        return ramp(1.92,.4,r)
    def brushed():
        a=noise(54,2017)+.38*noise(9,951)+.21*noise(191,1849)
        b=noise(16,91)+.28*fractal(11,5)
        rings=line(y*6+.23,.013)
        lip=line(y*6+.247,.008)
        scratch=ramp(1.73,2.13,a+.34*noise(25))
        oxide=ramp(-.11,1.72,.26*b+.66*noise(5,28))
        base=tint((116,130,145),(157,133,110),.075+.54*oxide)
        return scale(base,1+.106*a+.045*b-.26*rings+.146*lip+.24*scratch),rgb(.5+.057*a+.018*b-.24*rings+.14*lip,
                    .46+.073*a+.024*b+.11*oxide,.43+.038*b)
    def rubber():
        # Circumferential tread runs parallel to U. Shoulder sipes and
        # continuous mold parting lines alternate with brake dust.
        u=x*39+.11*t.sin(y*4*tau)+1.9*dist(y*7+.182)
        v=y*7+.182
        grooves=line(v,.114)*.53+line(v,.081)*.47
        shoulder=ramp(.21,.11,dist(v))
        wet=line(u,.034)*shoulder
        mould=line(v+.24,.009)+line(v-.24,.009)
        grit=noise(1345)+.61*noise(428)
        dirt=fractal(7,6)
        belt=noise(22,332)*.48+noise(6,95)
        base=tint((46,49,53),(82,77,66),.22+.13*dirt)
        return scale(base,.91-.52*grooves+.15*mould-.23*wet+.049*grit+.045*belt),rgb(.64-.47*grooves+.042*mould-.08*wet+.016*grit,
                     .75+.052*grit+.24*grooves-.068*dirt,.012+.014*grit)
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((paint,brushed,rubber,lambda:paint(True))):
        color,surface=fn()
        for dst,raw in [(a,color),(b,surface*255)]:
            dst.paste(Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy()),(i%2*n,i//2*n))
    if gpu:
        t.cuda.empty_cache()
    report={'version':'51.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,key,quality):
        f=folder/('alloy'+key+'51.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()
    save(a,'paint',96)
    save(b,'data',95)
    try:
        c=cycles51(a,b,gpu)
        assert c.size==(4096,4096)
        save(c,'lit',94)
        report['cycles']='4.5.6 Cycles '+('CUDA' if gpu else 'CPU')+' / 4096 / 262144 quads / 6 samples'
    except Exception as e:
        if not gpu:raise
        report['cycles']='Remote renderer unavailable '+type(e).__name__
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt51.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
