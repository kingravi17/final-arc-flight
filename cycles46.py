"""Render Final Arc's four original texture quadrants in Blender Cycles.
Run with the bpy 4.5.6 Python package and NumPy. The game only reads WebP.
The image is a literal orthographic Cycles render of the model below, including
the glass mullions, shadow reveals, projecting balconies, trees and roof plant.
"""
from pathlib import Path
from math import pi,tau,sin,cos,sqrt,atan2
import argparse, hashlib, json, random, time
import bpy
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('inputs',type=Path)
parser.add_argument('output',type=Path)
parser.add_argument('--size',default=2048,type=int)
parser.add_argument('--samples',default=6,type=int)
parser.add_argument('--threads',default=3,type=int)
args=parser.parse_args()
start=time.monotonic()
rng=random.Random(461104)
r=rng.random
uniform=rng.uniform
choose=rng.choice
src=args.inputs.resolve()
dst=args.output.resolve()
receipt=json.loads((src/'receipt46.json').read_text())
for n in ['fields46.webp','relief46.webp']:
    if hashlib.sha256((src/n).read_bytes()).hexdigest()!=receipt['files'][n]:
        raise ValueError(f'Input digest mismatch for {n}')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.render.threads_mode='FIXED'
scene.render.threads=args.threads
scene.cycles.samples=args.samples
scene.cycles.max_bounces=1
scene.cycles.diffuse_bounces=1
scene.cycles.glossy_bounces=1
scene.cycles.use_adaptive_sampling=False
scene.cycles.use_denoising=True
scene.cycles.denoiser='OPENIMAGEDENOISE'
scene.cycles.denoising_prefilter='FAST'
scene.cycles.denoising_quality='BALANCED'
scene.cycles.seed=4603
scene.cycles.sample_clamp_indirect=1.25
scene.render.film_transparent=False
scene.render.filter_size=1.1
scene.view_settings.view_transform='Standard'
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=args.size
scene.world=bpy.data.worlds.new('Pale overcast fill')
scene.world.use_nodes=True
world=scene.world.node_tree.nodes.get('Background')
world.inputs['Color'].default_value=(.78,.876,1,1)
world.inputs['Strength'].default_value=.54
diffuse=bpy.data.images.load(str(src/'fields46.webp'))
relief=bpy.data.images.load(str(src/'relief46.webp'))
relief.colorspace_settings.name='Non-Color'
M=[]
def material(name,color,patch=None,rough=.67,metal=.012,bump=.02):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    g=m.node_tree
    shader=g.nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Specular IOR Level'].default_value=.26
    shader.inputs['Roughness'].default_value=rough
    shader.inputs['Base Color'].default_value=(*color,1.)
    if patch is not None:
        def add(kind):return g.nodes.new('ShaderNode'+kind)
        def attach(node,index,value):
            if isinstance(value,bpy.types.NodeSocket):g.links.new(value,node.inputs[index])
            else:node.inputs[index].default_value=value
        def vector(kind,a,b):
            v=add('VectorMath')
            v.operation=kind
            attach(v,0,a)
            attach(v,1,b)
            return v.outputs[0]
        uv=add('TexCoord').outputs['UV']
        u=.5*(patch%2)+.001
        v=.5*(1-patch//2)+.001
        q=vector('ADD',vector('MULTIPLY',uv,(.498,.498,1)),(u,v,0))
        def tex(im):
            n=add('TexImage')
            n.image=im
            attach(n,'Vector',q)
            return n.outputs[0]
        attach(shader,'Base Color',vector('MULTIPLY',tex(diffuse),color))
        maps=add('SeparateXYZ')
        attach(maps,0,tex(relief))
        roughness=add('Math')
        roughness.operation='MULTIPLY'
        attach(roughness,0,maps.outputs[2])
        attach(roughness,1,rough)
        attach(shader,'Roughness',roughness.outputs[0])
        micro=add('Bump')
        attach(micro,'Height',maps.outputs[1])
        attach(micro,'Distance',bump)
        attach(micro,'Strength',.48)
        attach(shader,'Normal',micro.outputs['Normal'])
    M.append(m)
    return len(M)-1

stone=material('Travertine',(1,.93,.86),1)
limestone=material('Lime wash',(.88,.86,.81),1)
stucco=material('Sandstone',(.94,.69,.48),1)
cement=material('Fibre cement',(.65,.65,.68),1)
brick=material('Clay fins',(.67,.31,.17),1)
chalk=material('Warm porcelain',(.68,.62,.54))
steel=material('Aluminium',(.39,.42,.44),None,.39,.42)
black=material('Anodised bronze',(.035,.042,.043),None,.28,.32)
bronze=material('Bronze reveal',(.17,.121,.078),None,.36,.32)
safety=material('Glass balustrades',(.076,.147,.154),None,.17,.19)
iron=material('Vent shadows',(.009,.014,.015))
grille=material('Galvanised mesh',(.204,.232,.238),None,.48,.37)
shutter=material('Blind slats',(.36,.348,.291))
linen=material('Linen',(.58,.507,.44))
planter=material('Planter',(.28,.108,.059))
skyglass=[material('Curtain wall '+str(k),(1.06*v,.98*v,.99*v),0,.84,.13,.009) for k,v in enumerate((.70,.86,.98,1.12,1.32))]
roomglass=[material('Insulated glass '+str(k),(.79*v,.75*v,.63*v),0,.82,.11,.006) for k,v in enumerate((.4,.6,.84,1.1))]
ground=material('Dry grass and meadow',(1.05,.94,.86),2,.85,0,.14)
roof=material('Ballasted roof',(.95,.93,.93),3,1.02,.01,.049)
waterproof=material('Weathered tar',(.48,.50,.52),3,.94,.02,.04)
pv=material('Photovoltaic film',(.012,.043,.081),None,.18,.32)
pv2=material('Silicon cell',(.038,.079,.12),None,.21,.23)
foliage=[material('Leaf cluster '+str(i),(base*.80,base,base*.43),None,.84,.0) for i,base in enumerate((.041,.069,.108,.16,.225,.281))]
leaves=[material('Waxed bay '+str(i),(base*.46,base,base*.45),None,.85,.0) for i,base in enumerate((.053,.079,.113,.157,.202,.26))]
wood=material('Bark',(.11,.064,.038))
# One compact static mesh per panel. Z points toward the orthographic camera.
vertices=[];faces=[];materials=[]
def begin(column,row,width,height):
    global a,b,sx,sy,sz
    a=(column-1)*24
    b=-row*24
    sx,sy=24/width,24/height
    sz=(sx+sy)*.5
def vertex(x,y,z):
    vertices.append((a+sx*x,b+sy*y,sz*z))
def face(ids,mat):
    faces.append(ids)
    materials.append(mat)
def flush(label):
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata(vertices,[],faces)
    for m in M:mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',np.asarray(materials,dtype=np.int32))
    uv=mesh.uv_layers.new(name='Projected')
    ix=np.empty(len(mesh.loops),dtype=np.int32)
    mesh.loops.foreach_get('vertex_index',ix)
    coords=(np.asarray(vertices,dtype=np.float32)[ix,:2]-np.asarray([a,b],np.float32))/24
    uv.data.foreach_set('uv',coords.ravel())
    mesh.update()
    scene.collection.objects.link(bpy.data.objects.new(label,mesh))
    print(label,len(vertices),len(faces),flush=True)
    vertices.clear();faces.clear();materials.clear()
def slab(x,y,w,h,z,mat,d=.055,angle=0,bevel=0):
    # z is the front face. Chamfer lips throw thin highlights on the metal.
    count=len(vertices)
    ca,sa=cos(angle),sin(angle)
    cut=min(w*.22,h*.22,d*.45,bevel)
    levels=[(z-d,0),(z-cut,0),(z,cut)] if cut else [(z-d,0),(z,0)]
    for j,(e,k) in enumerate(levels):
        for i,l in ((-1,-1),(1,-1),(1,1),(-1,1)):
            u,v=i*(w*.5-k),l*(h*.5-k)
            vertex(x+u*ca-v*sa,y+v*ca+u*sa,e)
        s=count+j*4
        if j:
            for i in range(4):
                q=(i+1)%4
                face((s-4+i,s-4+q,s+q,s+i),mat)
    face((s,s+1,s+2,s+3),mat)
def rod(x1,y1,x2,y2,w,z,mat,d=.044):
    slab((x1+x2)/2,(y1+y2)/2,((x2-x1)**2+(y2-y1)**2)**.5,w,z,mat,d,atan2(y2-y1,x2-x1))
def drum(x,y,z,w,mat,d=.12,count=14):
    a=len(vertices)
    for h in [z-d,z]:
        for j in range(count):vertex(x+w*cos(j*tau/count),y+w*sin(j*tau/count),h)
    for j in range(count):
        k=(j+1)%count
        face((a+j,a+k,a+k+count,a+j+count),mat)
    face(tuple(a+count+j for j in range(count)),mat)
def tuft(x,y,z,w,h,palette,tone,n=9):
    p=len(vertices)
    seed=uniform(0,tau)
    for a,level in [(1,.02),(.74,.63),(.4,.91)]:
        for i in range(n):
            l=seed+i*tau/n
            radius=w*uniform(.78,1.22)*a
            vertex(x+radius*cos(l),y+radius*sin(l),z+h*level*uniform(.84,1.12))
    vertex(x,y,z+h)
    for ring in range(3):
        for i in range(n):
            j=(i+1)%n
            s=p+ring*n
            k=max(0,min(5,tone+choose((-1,0,0,0,1))+ring-1))
            ids=(s+i,s+j,s+j+n,s+i+n) if ring<2 else (s+i,s+j,p+3*n)
            face(ids,palette[k])
def boxplanter(x,y,z,w):
    slab(x,y,w,.21,z,planter,.24,bevel=.024)
    slab(x,y+.087,w+.036,.048,z+.028,bronze,.28)
    for i in range(5):tuft(x+w*(i-2)*.175,y+uniform(.14,.23),z-.02,uniform(.082,.14),.11,leaves,2,6)

begin(0,0,21.6,16)
slab(10.8,8,21.6,16,-.34,black)
for row in range(4):
    v=4*row
    for col in range(6):
        u=col*3.6
        # Aluminium unitised curtain wall. Recessed spandrel, reveal and shade.
        for i in range(3):
            cx=u+.60+1.2*i
            slab(cx,v+1.81,1.183,2.86,-.223,choose(skyglass))
            slab(cx,v+3.542,1.177,.601,-.174,choose(roomglass))
            if r()<.18:
                hi=uniform(.26,.86)
                slab(cx,v+3.17-hi/2,1.147,hi,-.200,shutter)
                for j in range(int(hi/.09)):
                    slab(cx,v+3.161-.09*j,1.15,.018,-.185,grille)
            if i>0:slab(cx-.6,v+1.99,.052,3.96,-.026,black,.22,bevel=.009)
        for j in (-.17,.17):slab(u+1.8,v+2+j+1.17,3.5,.029,-.137,grille,.11)
        slab(u+1.8,v+.288,3.53,.217,-.006,stone,.29,bevel=.013)
        slab(u+1.8,v+3.202,3.58,.065,.034,steel,.26,bevel=.012)
        slab(u+1.8,v+2.35,3.57,.037,-.089,black,.186)
        slab(u+1.8,v+3.89,3.56,.117,.153,cement,.37,bevel=.018)
        for k in range(3):
            slab(u+1.8,v+3.865-.082*k,3.32,.032,.15+.087*k,steel,.097)
        for side in (-1,1):
            slab(u+1.8+side*1.52,v+3.766,.037,.269,.343,black,.43)
        for side in (-1,1):
            slab(u+1.8+side*1.716,v+1.98,.14,3.949,.29,limestone,.54,bevel=.019)
            slab(u+1.8+side*1.62,v+1.98,.036,3.939,.335,bronze,.57)
        for i in (0,1):
            slab(u+1.8+(-1 if i==0 else 1)*.89,v+.082,1.76,.151,.114,stone,.35,bevel=.012)
flush('Commercial stone piers and glazing')
begin(1,0,19.2,12.8)
slab(9.6,6.4,19.2,12.8,-.43,black)
for row in range(4):
    v=3.2*row
    for col in range(6):
        u=3.2*col
        cx=u+1.6
        pier=stucco if col in (1,2,4) else limestone
        balcony=col in (0,1,3,5)
        sill=.24 if balcony else .87
        h=2.64-sill
        for side in (-1,1):
            slab(cx+1.342*side,v+1.602,.504,3.171,.022,pier,.405,bevel=.027)
            slab(cx+1.115*side,v+1.639,.073,2.5,.053,brick,.433)
        slab(cx,v+2.912,2.197,.551,.014,pier,.383)
        slab(cx,v+sill/2,2.197,sill,.021,pier,.43)
        slab(cx,v+sill+h/2,2.175,h,-.189,black,.256)
        curtain=choose((shutter,linen,steel))
        for i in range(3):
            wx=cx+(i-1)*.695
            slab(wx,v+sill+h/2,.648,h-.113,-.14,choose(roomglass),.097)
            if r()<.52:
                amount=uniform(.13,.58)
                slab(wx,v+2.589-amount*h/2,.632,amount*h,-.111,curtain)
                for j in range(5):
                    slab(wx+.116*(j-2),v+2.584-amount*h/2,.035,amount*h,-.096,shutter)
            slab(wx,v+2.211,.68,.043,-.062,black,.148)
        slab(cx,v+sill-.035,2.25,.083,.16,cement,.4,bevel=.013)
        if balcony:
            slab(cx,v+.18,2.68,.194,1.031,stone,1.266,bevel=.018)
            slab(cx,v+.782,2.434,.77,.959,safety,.03)
            slab(cx,v+1.245,2.655,.058,1.049,steel,.135,bevel=.01)
            for j in range(13):
                slab(cx+(j-6)*.213,v+.755,.031,.991,1.003,black,.063)
            for edge in (-1,1):
                slab(cx+1.295*edge,v+.754,.076,1.004,1.018,bronze,.962)
            if r()<.72:boxplanter(cx+uniform(-.61,.61),v+1.129,1.16,uniform(.59,.98))
        elif r()<.49:
            boxplanter(cx+.31,v+.796,.27,.787)
        if col in (1,3):
            for j in range(4):
                slab(cx+1.209+j*.084,v+1.596,.047,3.067,.282,brick,.307)
        else:slab(cx+1.374,v+1.599,.051,3.181,.147,steel,.188)
        slab(cx,v+3.133,3.18,.107,.116,cement,.21)
flush('Terraced apartments with projecting balcony slabs')

begin(0,1,48,48)
slab(24,24,48,48,0,ground)
clusters=[(9.9,13.1),(21.3,35.4),(34.7,16.1),(6.5,32.3),(36.7,38.8)]
for i in range(205):
    cx,cy=choose(clusters)
    px,py=rng.gauss(cx,5),rng.gauss(cy,4)
    if not (2<px<46 and 2<py<46):continue
    w=uniform(.15,.57)
    tuft(px,py,.01,w,uniform(.11,.89),choose((foliage,leaves)),choose((1,2,3,4)),7)
# Billowed crowns. No independent image planes. Irregular dome clusters
# with local colour variation, occlusion and canopies casting real shadows.
for x0,y0 in [(11.2,11.7),(18.4,38.7),(35.8,17.3),(14.3,18.7),(38,33),(7.4,30.4),
              (22.2,33.9),(7.1,10.1),(16.6,35.5),(30.1,18.9),(36.1,11.9),(32.4,14.)]:
    w=uniform(1.7,3.28)
    h=w*uniform(2.17,3.09)
    drum(x0,y0,h*.67,.167,wood,h*.67)
    tone=choose((2,2,3,3,4))
    leaf=choose((foliage,leaves))
    tuft(x0,y0,h*.46,w*.93,h*.53,leaf,tone-1,15)
    for j in range(51):
        phi=j*2.4001
        rho=sqrt((j+.1)/51)
        d=w*rho
        px=x0+d*cos(phi)
        py=y0+d*sin(phi)
        z=h*(.91-.29*rho**2)+uniform(-.35,.32)
        if j%4==0:rod(x0,y0,px,py,.083,z-.72,wood)
        size=w*uniform(.165,.33)
        tuft(px,py,z-.24,size,size*1.38,leaf,max(1,tone-int(rho*1.45)),7)
        for _ in range(3):
            tuft(px+uniform(-size,size)*.81,py+uniform(-size,size)*.81,z+size*.58,
                 size*.49,size*.76,leaf,choose((tone,tone,tone-1)),5)
flush('Eroded field and individual tree crowns')

begin(1,1,24,24)
slab(12,12,24,24,.0,roof)
for edge in (.135,23.865):
    slab(edge,12,.249,24,.62,cement,.65,bevel=.034)
    slab(12,edge,24,.249,.62,cement,.65,bevel=.034)
for j in range(22):
    slab(.58+j*1.06,10.62,.99,.99,.035,limestone)
for j in range(18):
    slab(12.93,1.35+j*1.14,1.047,1.062,.034,cement)
# A service core with parapets, drain penetrations and skylights.
slab(17.88,17.48,7.11,8.31,2.36,cement,2.38,bevel=.057)
slab(17.88,17.48,6.79,7.94,2.394,waterproof)
for j in range(4):
    cy=15+j*1.636
    slab(17.7,cy,4.56,1.312,2.72,steel,.34,bevel=.032)
    for k in range(5):
        slab(16.008+k*.85,cy,.788,1.18,2.754,skyglass[2])
for px,py in [(15.42,21.09),(20.3,21.09),(20.3,13.98),(15.42,13.98)]:
    drum(px,py,2.65,.202,steel,.34)
    drum(px,py,2.66,.119,iron)
# PV modules on actual standoff racks and spine conduits.
for i in range(5):
    for j in range(4):
        x0=2.4+2.083*i
        y0=13.91+2.14*j
        slab(x0,y0,1.92,1.65,.469,steel,.119,bevel=.021)
        for side in (-1,1):
            slab(x0+side*.451,y0,.863,1.53,.484,choose((pv,pv,pv2)),.018)
        for k in range(5):
            slab(x0,y0+.286*(k-2),1.78,.016,.501,grille,.021)
        slab(x0,y0-.792,1.979,.061,.429,black,.398)
for j in range(3):
    slab(5.66,11.58+j*.175,9,.104,.236,steel,.132)
    slab(10.12-j*.162,9.38,.134,4.50+j*.322,.245,grille,.167)
for j in range(5):
    slab(1.43+2.02*j,11.76,.093,.78,.35,cement,.359)
def fan(x,y,z,radius):
    drum(x,y,z,radius,grille,.13,24)
    drum(x,y,z+.039,radius*.89,iron,.064,24)
    for i in range(6):
        u=i*tau/6
        slab(x+.42*radius*cos(u),y+.42*radius*sin(u),radius*.73,radius*.177,z+.084,steel,.049,u+.307)
    drum(x,y,z+.117,radius*.201,steel)
    for j in range(-4,5):
        slab(x+radius*.178*j,y,radius*.034,radius*sqrt(1-(j*.178)**2)*1.94,z+.154,grille,.025)
for j in range(3):
    x0=2.44+3.08*j
    slab(x0,5.31,2.719,6.84,.264,waterproof,.295)
    slab(x0,5.44,2.45,6.24,1.64,limestone,1.409,bevel=.057)
    slab(x0,5.44,2.271,6.119,1.68,steel)
    for k in range(3):fan(x0,3.46+1.98*k,1.805,.892)
    slab(x0,8.98,.72,1.43,.98,grille,.992,bevel=.059)
    for k in range(4):slab(x0,8.63+k*.26,.783,.066,1.031,steel,.12)
for i in range(3):
    x0=15.22+2.95*i
    slab(x0,4.52,2.625,5.57,.427,cement,.45,bevel=.03)
    slab(x0,4.52,2.352,5.28,.44,waterproof)
    for j in range(7):
        slab(x0,2.14+.77*j,2.24,.628,.73,choose((grille,grille,steel)),.29,bevel=.055)
    slab(x0,8.02,1.188,2.03,.744,steel,.757,bevel=.049)
    slab(x0,8.816,1.86,.616,.911,grille,.926,bevel=.077)
slab(17.49,11.98,10.21,.81,.844,steel,.832,bevel=.097)
for i in range(11):slab(12.565+i*.975,11.98,.061,.956,.916,grille,.289)
flush('Mechanical roof, skylights and photovoltaics')
bpy.ops.object.camera_add(location=(0,0,60))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=48
scene.camera.data.clip_end=100
for angles,energy,tint,diam in [((-.55,-.68,0),2.93,(1,.952,.874),.098),
    ((.2,.34,0),.65,(.801,.896,1),.38)]:
    bpy.ops.object.light_add(type='SUN',rotation=angles)
    sun=bpy.context.object.data
    sun.energy=energy
    sun.angle=diam
    sun.color=tint
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGB'
dst.mkdir(exist_ok=True,parents=True)
output={}
for label,size,quality in [('photo46-1',args.size//2,86),('photo46',args.size,91)]:
    path=dst/(label+'.webp')
    scene.render.filepath=str(path)
    scene.render.resolution_x=scene.render.resolution_y=size
    scene.render.image_settings.quality=quality
    bpy.ops.render.render(write_still=True)
    # The 1K atlas must remain below 300 kB; re-encode the render result
    # with slightly lower quality when detailed regions cost too many bits.
    if label.endswith('-1') and path.stat().st_size>300000:
        for quality in (82,78,74,70,66,62,58,50):
            scene.render.image_settings.quality=quality
            bpy.data.images['Render Result'].save_render(filepath=str(path),scene=scene)
            if path.stat().st_size<=300000:break
    output[path.name]={'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,'size':size,'quality':quality}
    print(label,output[path.name],flush=True)
result=dict(version='46.1',blender=bpy.app.version_string,engine=scene.render.engine,
            source=receipt,geometry_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            threads=scene.render.threads,denoiser=scene.cycles.denoiser,quality=scene.cycles.denoising_quality,
            cycles_seconds=round(time.monotonic()-start,2),samples=scene.cycles.samples,objects={o.name:len(o.data.polygons) for o in scene.objects if o.type=='MESH'},images=output)
(dst/'render46.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')

