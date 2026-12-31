# final-arc-gpu-ladakh-56-20261230
"""Materials for Ladakh and the Deccan plateau, with relief via Cycles.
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
scene.cycles.seed=561231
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
        points.append((2*i/N,2*j/N,z*.0227))
        if j and i:
            faces.append((k-N-2,k-N-1,k,k-1))
mesh=bpy.data.meshes.new('Stratified mineral and orchard relief')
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

def cycles56(staged):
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
    def cliff():
        # Slanted seams, warped dipping beds, cross-cutting fractures and
        # ochre iron staining, with pale quartz and fine chipped grain.
        u=x+.033*warp(4)+.0038*warp(29)
        v=y+.025*warp(4)+.0026*warp(29)
        strata=18*v+7*u+.22*noise(16,48,u,v)+.076*noise(53,125)
        f=noise(9,64,u,v)+.46*noise(31,207,u,v)
        rib=ramp(.08,.42,dist(strata))*.68+.32*ramp(.09,.41,dist(strata*3))
        slit=ramp(.066,.011,dist(strata))*(.61+.39*ramp(-.82,.85,f))
        seam,iron,rake,step=facets(u,v+u,13)
        cracks,stone,face,angle=facets(u-v,v,61)
        rough=fractal(78,5,.68)
        grit=noise(1440)
        chip=noise(361)
        fault=ramp(.135,.014,seam)
        cleft=ramp(.113,.013,cracks)*ramp(-.82,.55,rough)
        warm=sat(.52+.19*noise(8)+.24*iron+.107*f-.41*step)
        bed=tint((113,113,116),(171,133,103),warm)
        chalk=ramp(.07,.009,dist(5*v-11*u+.025*rough)) * ramp(-.11,.65,step)
        bed=solid(bed,(210,198,171),chalk*.57)
        bed=scale(bed,(.884+.147*rib+.118*(stone-.5)+.116*rake+.045*f+.032*rough
                     -.284*fault-.15*cleft-.098*slit+.054*grit+.044*chip).clamp(.34,1.44))
        h=.18+.253*step+.18*rake+.23*rib+.083*angle+.075*face+.064*f+.034*rough
        h+=.022*grit-.105*slit-.232*fault-.071*cleft+.058*chalk
        roughness=.8-.071*iron-.17*chalk+.08*cleft+.04*chip
        return bed,rgb(h,roughness,t.zeros_like(h))
    def scree():
        # Slabs break up downhill into rubble on a mineral matrix. Grain
        # size shifts in diagonal gullies instead of remaining homogeneous.
        u=x+.014*warp(6)+.0013*noise(103)
        v=y+.012*warp(5)+.0016*noise(125)
        size=fractal(5,6,.64)
        bands=noise(28,23,u,v)+.43*noise(103,67,u,v)
        silt=noise(293)+.47*noise(731)
        grit=noise(1517)
        hue=.53+.092*size+.118*bands+.073*silt
        base=tint((111,102,98),(178,152,124),hue)
        z=.214+.061*size+.031*bands+.028*silt+.018*grit
        glint=t.zeros_like(x)
        for i,(k,depth,cut) in enumerate(((193,.098,-.93),(77,.195,.16),(31,.345,.62))):
            edge,grain,rake,level=facets(u+.17*i,v+.13*i,k)
            film=ramp(.025,.146,edge)
            block=film*ramp(cut-.24,cut+.12,level+.31*size+.21*bands-.15)
            face=tint((86,82,81),(199,174,145),.11+.83*grain+.23*rake+.072*size)
            face=scale(face,(.79+.21*film+.17*rake+.049*silt+.037*grit).clamp(.46,1.5))
            base=over(base,face,block)
            glint+=block*level
            z+=depth*block*(.75+.42*rake+.28*level)
        base=scale(base,(.977+.04*bands+.027*silt+.067*grit).clamp(.49,1.32))
        return base,rgb(z,.882-.091*glint+.03*grit,t.zeros_like(z))
    def fan():
        # Multiple intermittent channels migrate, divide and reconnect.
        # Rolling gravel banks flank the dry beds with fine sandy infill.
        u=x+.049*warp(4)+.0057*warp(26)
        v=y+.052*warp(5)+.004*warp(23)
        curve=noise(7,6,u,v)+.322*noise(31,7,u,v)+.138*noise(81,22,u,v)
        branch=noise(17,14,u,v)+.33*noise(97,11,u,v)
        tone=fractal(6,6,.62)
        channels=noise(47,39,u,v)+.57*noise(166,125,u,v)+.26*noise(37,51,v,u)
        grit=noise(1331)
        granular=noise(311)+.632*noise(733)
        sandbar=ramp(.282,.042,curve.abs())
        stream=ramp(.137,.023,branch.abs())*ramp(1.12,.33,curve.abs())
        cobbles=ramp(.56,1.611,.6*granular+.47*grit+.23*channels)
        pigment=tint((119,103,94),(177,154,130),.61+.13*tone+.095*channels+.062*grit)
        pigment=solid(pigment,(196,176,153),.32*sandbar)
        pigment=solid(pigment,(97,91,89),.34*stream)
        pigment=solid(pigment,(186,169,142),.63*cobbles)
        pigment=scale(pigment,(.947+.04*grit+.069*granular+.039*channels+.03*tone).clamp(.52,1.49))
        h=.476+.054*tone+.048*channels-.097*sandbar-.154*stream+.076*cobbles+.032*grit+.032*granular
        return pigment,rgb(h,.867-.071*stream-.047*cobbles,t.zeros_like(x))
    def irrigation():
        # Furrows, wet seams, dry tips and emergent clumps of barley.
        u=x+.004*warp(4)+.00052*noise(95)
        v=y+.009*warp(5)
        row=dist(77*u-9*v)
        loam=fractal(5,6,.57)
        density=noise(35,11,u,v)+.53*noise(114,28,u,v)
        clump=noise(169,87,u,v)+.56*noise(402,171,u,v)
        straw=noise(951,261,u,v)+.497*noise(1482,601,u,v)
        grit=noise(1283)
        stems=ramp(.018,.25,row)
        cover=ramp(-.54,.36,.236*loam+.22*density+.193*clump+.087*straw+.62*stems-.192)
        soil=tint((91,68,49),(159,131,95),.52+.14*density+.13*grit)
        plant=tint((60,87,42),(172,158,80),.397+.153*loam+.099*straw+.105*clump+.088*density)
        pigment=over(soil,plant,cover)
        pigment=scale(pigment,(.81+.148*stems+.058*straw+.074*grit+.072*clump).clamp(.42,1.52))
        h=.193+.168*stems+.044*loam+.221*cover+.041*clump+.053*straw+.034*grit
        return pigment,rgb(h,.78+.09*cover-.035*straw,t.zeros_like(x))
    def aggregate():
        # Patched asphalt. Different chip sizes in coarse dressing and wet
        # binder. No directional marks here, lane geometry sets those later.
        u=x+.015*warp(4)+.001*noise(67)
        v=y+.012*warp(4)+.001*noise(67)
        edge,colour,rake,level=facets(u,v,11)
        seam=ramp(.036,.004,edge)*ramp(-.28,.62,noise(14))
        chip,grain,slant,base=facets(x,y,298)
        pebbles=ramp(.04,.39,chip)*ramp(.42,.72,grain)
        patch=fractal(9,4)
        micro=noise(1337)+.6*noise(787)
        a=tint((57,61,65),(114,111,102),.32+.24*colour+.08*patch+.44*pebbles+.15*micro)
        a=solid(a,(37,33,31),seam*.73)
        a=solid(a,(181,161,132),ramp(1.3,2.1,noise(1034))*.52)
        h=.29+.07*patch+.051*level+.33*pebbles+.064*micro-.34*seam
        return a,rgb(h,.69+.12*pebbles-.088*colour+.06*micro,t.zeros_like(h))

    def paver():
        # Cement footpaths with staggered joints, warm grit and edge wear.
        u=x+.00045*noise(31)
        v=y+.00067*noise(31)
        ix=32*u+.5*(t.floor(48*v)%2)
        iy=48*v
        variation=t.rand((48,32),device=dev)[iy.floor().long()%48,ix.floor().long()%32]
        joint=t.minimum(dist(ix),dist(iy)*.72)
        sand=fractal(109,4)
        face=ramp(.006,.052,joint+.009*sand)
        rough=noise(1492)+.51*noise(452)
        a=tint((132,124,110),(201,188,167),.21+.44*variation+.085*sand+.085*rough+.105*noise(5))
        a=solid(a,(95,90,78),.65*(1.-face))
        h=.12+.45*face+.12*variation+.057*sand+.036*rough
        return a,rgb(h,.74+.11*variation+.03*rough,t.zeros_like(h))

    def redsoil():
        # Iron-rich laterite on the Deccan plateau, granite chips, low scrub.
        u=x+.037*warp(4)
        v=y+.023*warp(4)
        dust=fractal(6,6,.63)
        edge,clod,slope,hue=facets(u,v,65)
        pebbles,stone,rake,depth=facets(x,y,197)
        gravel=ramp(.07,.4,pebbles)*ramp(.67,.88,stone+.065*dust)
        grain=noise(1266)+.55*noise(501)
        earth=tint((116,79,57),(189,155,112),.52+.123*dust+.19*(clod-.5)+.09*grain)
        damp=ramp(.3,1.5,noise(19)+.62*noise(69)+.29*grain)
        earth=solid(earth,(80,81,42),damp*.82)
        earth=solid(earth,(188,173,157),.91*gravel)
        h=.4+.08*dust+.067*clod+.271*gravel-.067*damp+.03*grain
        return earth,rgb(h,.87-.17*damp+.047*grain,t.zeros_like(h))

    def brush():
        soil,field=redsoil()
        clump=fractal(11,5,.6)+.5*noise(88)
        split=noise(39)+.6*noise(152)+.27*noise(711)
        growth=ramp(-.71,.25,.52*clump+split*.66)
        stem=noise(497,688)+.56*noise(953)
        leaf=tint((55,62,38),(154,144,88),.41-.13*clump+.145*stem)
        tinting=over(soil,leaf,growth)
        h=field[...,0]*.71+growth*(.24+.12*stem)
        return tinting,rgb(h,.82+.06*stem,t.zeros_like(h))
    report={'version':'56.1','source_size':n,'device':dev,'gpu':gpu,
            'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    def save(image,prefix,key,quality):
        f=folder/(prefix+key+'56.webp')
        image.save(f,quality=quality,method=4)
        report['files'][f.name]=hashlib.sha256(f.read_bytes()).hexdigest()

    # Each panel has its own pigment, relief and roughness. Both sets are
    # rendered separately in the same verified Blender installation.
    staged=[]
    for prefix,panels in [('ladakh',(cliff,scree,fan,irrigation)),
                          ('deccan',(aggregate,paver,redsoil,brush))]:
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
    for prefix,image in zip(('ladakh','deccan'),cycles56(staged)):
        assert image.size==(4096,4096)
        save(image,prefix,'lit',94)
    report['cycles']='4.5.6 Cycles CUDA / 2 x 4352 / 665856 quads / 6 samples'
    report['elapsed']=round(time.monotonic()-started,2)
    assert len(report['files'])==6
    (folder/'receipt56.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
