# final-arc-gpu-material-50-20261229
"""GPU-synthesized periodic materials used directly by the Cycles render.
No input files or downloads. Set gpu=False for a low-sample preview.
"""
import torch as t
import time, hashlib, json
from PIL import Image
from pathlib import Path
from math import tau

def cycles50(image,n):
    # Isolated official, hash-pinned Blender build. No login, inputs, user
    # files or credentials. The only host access is the Blender download.
    import urllib.request,subprocess,tempfile
    from PIL import ImageOps,ImageChops,ImageStat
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
        script=root/'cycles50.py'
        script.write_text("""import bpy,math,os
from pathlib import Path
from math import sin,cos,tau
root=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='CUDA'
prefs.get_devices()
for d in prefs.devices:d.use=d.type=='CUDA'
assert any(d.type=='CUDA' and d.use for d in prefs.devices)
scene.cycles.device='GPU'
scene.cycles.samples=4
scene.cycles.use_denoising=False
scene.render.resolution_x=scene.render.resolution_y=1536
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('Hemispheric fill')
w.use_nodes=True
w.node_tree.nodes.get('Background').inputs['Color'].default_value=(.35,.35,.35,1)
scene.world=w
N=360
points=[];faces=[]
for j in range(-16,N+17):
    for i in range(-16,N+17):
        a=i/N*tau;b=j/N*tau
        bend=.4*sin(a*4+b*3)+.17*cos(11*b-5*a)
        u=a+.035*sin(3*b+2*a)
        h=.016*cos(4*u+6*b+bend)+.013*abs(sin(11*u-b*6+bend))+.0027*cos(31*u+7*b+8*bend)+.0018*abs(sin(61*u+31*b))
        points.append((i/N,j/N,h))
        if i>-16 and j>-16:
            k=len(points)-1;faces.append((k-N-34,k-N-33,k,k-1))
mesh=bpy.data.meshes.new('Sedimentary folds')
mesh.from_pydata(points,[],faces);mesh.update()
obj=bpy.data.objects.new('Strata',mesh)
scene.collection.objects.link(obj)
mat=bpy.data.materials.new('Quartz')
mat.use_nodes=True
node=mat.node_tree.nodes.get('Principled BSDF')
node.inputs['Base Color'].default_value=(.37,.37,.37,1)
node.inputs['Roughness'].default_value=.84
obj.data.materials.append(mat)
bpy.ops.object.camera_add(location=(.5,.5,2))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=1
bpy.ops.object.light_add(type='SUN',rotation=(.73,.62,.23))
bpy.context.object.data.energy=2.4
bpy.context.object.data.angle=.15
scene.render.filepath=str(root/'relief.png')
bpy.ops.render.render(write_still=True)
""")
        subprocess.run([str(root/dist/'blender'),'-b','--factory-startup','--python-exit-code','2','--python',str(script)],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=175,check=True)
        mask=Image.open(root/'relief.png').convert('L').resize((n,n))
        mean=ImageStat.Stat(mask).mean[0]
        assert 12<mean<244
        mask=mask.point(lambda v:128+(v-mean)*.94).convert('RGB')
        image.paste(ImageChops.add(image.crop((0,0,n,n)),mask,offset=-128),(0,0))
        return '4.5.6 Cycles CUDA / 1536 / 154449 vertices'

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(501238)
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
    def plaster():
        # Lime render with channels of water staining and spalled aggregate.
        knap=noise(1197)
        grit=noise(377)+.64*knap
        soiling=fractal(6,7)
        runs=ramp(.05,1.7,noise(174,9)+.6*noise(480,27)+.42*noise(38,6))
        chips=ramp(1.39,1.71,grit+.46*soiling+.32*noise(64))
        dust=ramp(.13,1.86,.68*soiling+runs)
        c=tint((226,222,204),(154,133,111),.18+.66*dust+.13*runs)
        c=mix(c,tint((108,107,94),(160,149,133),.47+.21*knap),(.78*chips)[...,None])
        return scale(c,1+.044*grit-.04*runs),sat(.56+.048*grit-.22*chips-.026*dust),sat(.61+.17*dust+.147*knap)
    def clay():
        u=x*74
        v=y*49
        tone=cell(74,x,(v.floor()+.5)/49)
        cap=ramp(.028,.002,dist(v))
        dust=fractal(7,6)
        wave=t.cos(u*tau)
        grit=noise(986)
        mildew=ramp(.48,1.68,noise(122,39)+dust*.41)
        c=tint((126,69,41),(207,126,79),.18+.67*tone+.07*dust)
        c=mix(c,tint((64,59,45),(101,101,70),.62+.18*grit),(.38*mildew)[...,None])
        h=.4+.087*wave-.27*cap+.12*(v%1)+.029*grit
        return scale(c,1+.077*wave-.33*cap+.063*grit+.032*dust),sat(h),sat(.68+.064*grit+.12*mildew)
    def asphalt():
        # Aggregate in a bituminous matrix, interrupted by warped cold joints,
        # shallow repairs and networks of discontinuous branching stress cracks.
        grit=noise(1820)
        stone=noise(967)+.49*grit
        gravel=ramp(.58,1.32,stone+noise(385)*.26)
        ageing=fractal(7,6)
        binder=fractal(83,4)
        c=tint((61,65,68),(107,108,106),.54+.13*ageing+.091*binder)
        c=mix(c,tint((109,106,97),(192,185,176),.5+.27*noise(1222)),(.55*gravel)[...,None])
        h=.49+.087*stone+.084*gravel+.036*binder
        distortion=noise(77)+noise(242)*.71+noise(741)*.4
        u=x+.0014*distortion
        v=y+.0014*(noise(48)+noise(115)*.62+noise(614)*.36)
        repairs=t.zeros_like(x)
        joints=t.zeros_like(x)
        for px,py,w,l in [(.26,.55,.093,.135),(.798,.13,.137,.083),(.846,.266,.079,.057),(.43,.91,.054,.034)]:
            side=t.maximum(dist(u-px)-w,dist(v-py)-l)
            repairs+=ramp(.0006,-.001,side)
            joints+=ramp(.0025,.0004,abs(side))
        # Distance to the two closest jittered Voronoi seeds, fragmented by noise.
        fissures=t.zeros_like(x)
        for k in [4,12]:
            a=x*k+.093*noise(16)+.026*noise(73)+.014*distortion
            b=y*k+.086*noise(11)+.031*noise(49)+.016*noise(247)
            f,g=a.floor(),b.floor()
            near=t.full_like(x,9.)
            second=near
            seeds=t.rand((2,k,k),device=dev)*.79+.105
            for i in [-1,0,1]:
                for j in [-1,0,1]:
                    ii,jj=(f+i).long()%k,(g+j).long()%k
                    d=(f+i+seeds[0,jj,ii]-a)**2+(g+j+seeds[1,jj,ii]-b)**2
                    second=t.minimum(t.maximum(near,d),second)
                    near=t.minimum(near,d)
            width=.014 if k==4 else .021
            fissures+=ramp(width,.001,second-near)*ramp(-.04,1.,noise(k*2)+.35*ageing+.32*noise(61))
        cuts=sat(fissures*(1-repairs)+joints*.82)
        c=scale(c,1+.09*grit+.034*noise(40)-.156*repairs-.46*cuts)
        return c,sat(h+.049*repairs-.26*cuts),sat(.74+.12*grit-.093*repairs-.067*gravel)
    def chlorophyll():
        # Fine pigment variation across the entire crown. Individual leaves
        # are three-dimensional folded meshes lit separately by Cycles.
        branch=fractal(9,6)
        clump=noise(43)
        leaf=noise(186)
        grain=noise(794)
        veins=dist(x*286+.46*noise(64))
        wax=ramp(.1,.01,veins)
        c=tint((22,71,26),(143,175,63),.39+.162*branch+.13*clump+.096*leaf)
        return scale(c,1+.094*grain+.052*wax),sat(.49+.155*leaf+.081*grain+.09*wax),sat(.4+.13*grain+.097*leaf)
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((plaster,clay,asphalt,chlorophyll)):
        color,h,r=fn()
        # Bake periodic horizon contrast. The green and blue channels drive
        # surface bump and specular width on the Cycles materials.
        occ=t.zeros_like(h)
        for shift in (1,3,9,27):
            for d in (0,1):
                occ+=t.relu(h.roll(shift,d)-h)+t.relu(h.roll(-shift,d)-h)
        color=scale(color,(1-.113*occ).clamp(.61,1.))
        for image,raw in [(a,color),(b,rgb(sat(1-.17*occ),h,r)*255)]:
            assert t.isfinite(raw).all()
            tile=Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy())
            image.paste(tile,(i%2*n,i//2*n))
    def valley():
        # Fractured metamorphic beds with uneven gullies cutting across dip.
        bends=fractal(4,6,.51)
        u=x+.042*bends+.005*noise(23)
        v=y+.029*noise(6)+.008*noise(31)
        grains=noise(1170)
        cuts=dist(17*u+8*v+.15*noise(53,19))
        joints=ramp(.09,.008,cuts)*ramp(-1.4,.3,noise(68))
        beds=noise(16,84,u,v)+.6*noise(57,289,u,v)
        gully=ramp(.42,.05,noise(14,7,u,v).abs())*(.7+.17*noise(30))
        stone=fractal(47,5,.65)+.48*grains
        ratio=sat(.55+.13*beds+.071*bends+.105*stone-.18*gully-.36*joints)
        cliff=tint((53,39,33),(197,165,135),ratio)
        h=sat(.5+.128*bends+.117*beds-.17*joints-.145*gully+.056*stone)
        cliff=scale(cliff,(1+.31*(h-h.roll(5,0))+.19*(h-h.roll(-7,1))).clamp(.71,1.28))
        slab=fractal(7,6)+.72*noise(941)+.4*grains
        pores=ramp(1.5,2.6,noise(410)+.48*noise(931))
        cement=tint((91,93,92),(182,180,164),.58+.079*slab-.22*pores+.08*noise(43,8))
        soil=fractal(11,6,.68)
        stem=ramp(1.26,1.84,noise(314,691)+.38*soil+.34*noise(133))
        tuft=sat(.31+.22*fractal(28,4,.71)+.15*noise(70)+.32*stem)
        field=tint((158,123,74),(76,87,41),tuft)
        field=scale(field,(.99+.104*soil+.16*stem+.058*grains).clamp(.48,1.43))
        # Superposition of directional deep-water wave trains. The two
        # independent wind bands and non-linear crest sharpening stay periodic.
        dx=t.zeros_like(x); dy=t.zeros_like(y); peak=t.zeros_like(y)
        warp=.0028*fractal(6,4,.45)
        import random
        rnd=random.Random(501162)
        for i in range(58):
            k=round(3.6*1.079**i)
            l=round(k*rnd.uniform(-.59,.51))
            if i%4==0:k,l=l,k
            a=tau*(k*(x+warp)+l*(y-.51*warp)+rnd.random())
            power=.066*(1+i*.003)
            dx+=t.cos(a)*power*k/(k*k+l*l)**.5
            dy+=t.cos(a)*power*l/(k*k+l*l)**.5
            peak+=t.sin(a)*power
        crest=ramp(.41,1.,peak)
        waves=rgb(crest,sat(.5+dx*.58),sat(.5+dy*.58))*255
        return cliff,cement,field,waves
    basin=Image.new('RGB',(n*2,n*2))
    for i,raw in enumerate(valley()):
        assert t.isfinite(raw).all()
        basin.paste(Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy()),(i%2*n,i//2*n))
    renderer='preview'
    if gpu:
        try:renderer=cycles50(basin,n)
        except Exception as ex:renderer='Cycles unavailable '+type(ex).__name__
    report={'cycles':renderer,'version':'50.1','device':dev,'gpu':gpu,'source_size':n,'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    for image,name,q in [(a,'fields50.webp',92),(b,'relief50.webp',87),(basin,'basin50.webp',91)]:
        f=folder/name
        image.save(f,quality=q,method=4)
        report['files'][name]=hashlib.sha256(f.read_bytes()).hexdigest()
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt50.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
