"""Orthographic Cycles production bake for the Final Arc close-range materials.
Generate four real 3D meshes and render two distinct sRGB WebP atlas sizes.
Uses Blender 4.5.6 LTS via bpy and a validated material pair from surface47.py.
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
rng=random.Random(471104)
r=rng.random
uniform=rng.uniform
choose=rng.choice
src=args.inputs.resolve()
dst=args.output.resolve()
receipt=json.loads((src/'receipt47.json').read_text())
for n in ['fields47.webp','relief47.webp']:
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
scene.cycles.seed=4703
scene.cycles.sample_clamp_indirect=1.25
scene.render.film_transparent=False
scene.render.filter_size=1.08
scene.view_settings.view_transform='Standard'
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=args.size
scene.world=bpy.data.worlds.new('Pale overcast fill')
scene.world.use_nodes=True
world=scene.world.node_tree.nodes.get('Background')
world.inputs['Color'].default_value=(.78,.876,1,1)
world.inputs['Strength'].default_value=.54
diffuse=bpy.data.images.load(str(src/'fields47.webp'))
relief=bpy.data.images.load(str(src/'relief47.webp'))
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


def glass(i,shade):
    # Surface streaks and low-frequency sky reflections vary from pane to pane.
    mat=material('Reflecting pane '+str(i),(.08,.132,.149),None,.27,.18)
    graph=M[mat].node_tree
    bsdf=graph.nodes.get('Principled BSDF')
    uv=graph.nodes.new('ShaderNodeTexCoord').outputs['UV']
    noise=graph.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=4.9
    noise.inputs['Detail'].default_value=5.
    noise.inputs['Roughness'].default_value=.61
    graph.links.new(uv,noise.inputs['Vector'])
    tone=graph.nodes.new('ShaderNodeValToRGB')
    for e,p,c in zip(tone.color_ramp.elements,(.33,.69),((.023,.044,.061),(.216,.308,.315))):
        e.position=p
        e.color=(*[shade*v for v in c],1.)
    graph.links.new(noise.outputs['Fac'],tone.inputs[0])
    graph.links.new(tone.outputs[0],bsdf.inputs['Base Color'])
    return mat

panes=[glass(i,x) for i,x in enumerate((.21,.29,.54,.66,.88,1.19,1.52))]
ivory=material('Warm plaster',(.98,.96,.91),0)
terra=material('Clay accents',(.84,.379,.231),0)
sand=material('Plaster with sand',(.91,.75,.55),0)
lime=material('Cool stucco',(.76,.86,.92),0)
basalt=material('Dark cement',(.36,.374,.372),0)
silt=material('Weathered deck',(.73,.75,.81),0,.92,.01,.046)
patina=material('Heavy weathering',(.54,.52,.49),0,.9,.01,.047)
white=material('White enamel',(.797,.786,.732),None,.42,.14)
sunbleached=material('Ageing plastic',(.668,.659,.553))
alum=material('Brushed aluminium',(.36,.411,.427),None,.35,.54)
steel=material('Zinc',(.232,.264,.296),None,.41,.52)
iron=material('Black rim',(.023,.026,.029),None,.33,.37)
interior=material('Window interior',(.006,.009,.013))
teal=material('Petrol textile',(.025,.129,.142))
wine=material('Brick red canvas',(.385,.059,.031))
ocean=material('Marine blue',(.014,.088,.232))
silver=material('Faded stripe',(.712,.661,.495))
linen=material('Curtains',(.48,.463,.393))
copper=material('Faded copper',(.412,.22,.082),None,.41,.4)
pot=material('Clay trough',(.311,.104,.046))
tanks=[material('Water tank '+str(i),c,None,.46,.02)
       for i,c in enumerate([(.017,.024,.03),(.018,.065,.114),(.037,.031,.036),(.678,.62,.488)])]
tile=[material('Slip tile '+str(i),c,1,.92,.026,.029) for i,c in
      enumerate([(1,.94,.88),(.69,.58,.56),(.86,1.05,1.18)])]
asphalt=material('Patched asphalt',(.971,.975,.98),2,1.,.0,.01)
leaves=[material('Canopy pigment '+str(i),shade,3,1.29,.005,.006) for i,shade in
        enumerate([(.42,.65,.63),(.67,.88,.94),(.755,1.12,1.19),(.91,1.27,1.43),
                   (1.16,1.49,1.43),(1.44,1.74,1.49),(1.71,1.89,1.33)])]
for ink in leaves:
    M[ink].node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.112
void=material('Chroma black',(0,0,0),None,1,0)
M[void].node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=0
# One compact static mesh per panel. Z points toward the orthographic camera.
vertices=[];faces=[];materials=[]
def begin(column,row,width,height):
    global ox,oy,sx,sy,sz
    ox=(column-1)*24
    oy=-row*24
    sx,sy=24/width,24/height
    sz=(sx+sy)*.5
def vertex(x,y,z):
    vertices.append((ox+sx*x,oy+sy*y,sz*z))
def face(ids,mat):
    faces.append(ids)
    materials.append(mat)
def flush(label):
    if any(not (-.005 <= x-ox <= 24.005 and -.005 <= y-oy <= 24.005) for x,y,z in vertices):
        raise ValueError(f'Geometry crosses a tile edge in {label}: {min(x-ox for x,y,z in vertices)} {max(x-ox for x,y,z in vertices)} {min(y-oy for x,y,z in vertices)} {max(y-oy for x,y,z in vertices)}')
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata(vertices,[],faces)
    for m in M:mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',np.asarray(materials,dtype=np.int32))
    uv=mesh.uv_layers.new(name='Projected')
    ix=np.empty(len(mesh.loops),dtype=np.int32)
    mesh.loops.foreach_get('vertex_index',ix)
    coords=(np.asarray(vertices,dtype=np.float32)[ix,:2]-np.asarray([ox,oy],np.float32))/24
    if label.startswith('Irregular'):
        # Turn the clay battens to run along each gable ridge.
        turn=[mat in tile and (sum(vertices[k][0]-ox for k in f)>11*len(f) or
                               sum(vertices[k][1]-oy for k in f)>11*len(f)) for mat,f in zip(materials,faces)]
        if sum(turn)!=4:raise ValueError('Unexpected gable orientation')
        mask=np.repeat(np.asarray(turn),[len(f) for f in faces])
        coords[mask]=coords[mask,::-1]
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

def pipe(coords,w,z,mat,depth=.05):
    for (x,y),(xx,yy) in zip(coords,coords[1:]):
        rod(x,y,xx,yy,w,z,mat,depth)
    for x,y in coords[1:-1]:
        drum(x,y,z+.012,w*.72,mat,depth,12)

def fan(x,y,z,radius):
    drum(x,y,z,radius,steel,.021,28)
    drum(x,y,z+.01,radius*.92,interior,.022,28)
    for i in range(5):
        a=tau*i/5+.2
        slab(x+.438*radius*cos(a),y+.438*radius*sin(a),radius*.816,radius*.241,z+.023,alum,.012,a+.29)
    drum(x,y,z+.041,radius*.226,steel,.02,15)
    for i in range(-5,6):
        f=i*.16
        slab(x+i*radius*.16,y,.037*radius,1.86*radius*sqrt(1-f*f),z+.047,steel,.009)

def condenser(x,y,z=.42):
    shell=choose([sunbleached,white,white])
    slab(x,y,.789,.553,z,shell,.414,bevel=.028)
    fan(x-.103,y,z+.01,.215)
    for k in range(7):
        slab(x+.269,y-.061+.034*k,.128,.012,z+.009,steel,.016)
    slab(x+.266,y+.188,.164,.059,z+.009,choose([ocean,terra,alum]),.016)
    for dx in [-.242,.242]:
        slab(x+dx,y-.301,.059,.073,z-.083,alum,.348)
    pipe([(x+.376,y-.139),(x+.447,y-.152),(x+.479,y-.31),(x+.475,y-.58)],.032,.229,alum)
    pipe([(x-.37,y+.084),(x-.465,y+.12),(x-.488,y+.36)],.024,.196,white)

def planter(cx,y,z,span):
    slab(cx,y,span,.174,z,pot,.185,bevel=.013)
    slab(cx,y+.08,span+.026,.044,z+.012,terra,.18)
    for q in range(12):
        tuft(cx+uniform(-.44,.44)*span,y+uniform(.10,.23),z-.051,uniform(.044,.11),uniform(.05,.12),leaves,choose((2,3,4)),7)

def awning(cx,y,w,z,tone):
    # Alternating cloth with a sloped free edge and metal supports.
    for i in range(15):
        mid=cx+(i-7)*w/15
        color=tone if i%3!=1 else silver
        p=len(vertices)
        for u,v,d in [(-1,0,.571),(1,0,.571),(1,.292,0),(-1,.292,0)]:
            vertex(mid+u*w/30,y+v,z+d)
        face((p,p+1,p+2,p+3),color)
        slab(mid,y-.051,w/15+.001,.109,z+.576,color,.011)
    for dx in (-.45,.45):
        rod(cx+dx*w,y-.34,cx+dx*w,y,.029,z+.05,iron,.02)
    slab(cx,y+.306,w+.049,.059,z+.054,alum,.083)

begin(0,0,18.,12.8)
slab(9,6.4,18.,12.8,-.318,interior)
# Five irregular but modular building bays. Leave a service chase between flats.
for i,x in enumerate((.12,3.57,7.22,10.74,14.43,17.87)):
    slab(x,6.4,.236,12.8,.091,choose((sand,lime,ivory)),.36)
    if i in (1,3,4):
        pipe([(x,0),(x,12.8)],.055,.163,choose((alum,white)))
        for q in range(8):
            slab(x,.27+q*1.6,.112,.043,.188,steel,.127)
for row in range(4):
    y0=3.2*row
    for col in range(5):
        c=col*3.6+1.8
        mat=[sand,ivory,terra,lime,ivory][col]
        balcony=col in (0,2,4) or (row,col)==(2,1)
        w=2.427 if balcony else 1.946
        dz=.267 if balcony else .89
        mid=c if balcony else c-.157
        height=2.632-dz
        # Four solid walls around the opening, with a projecting concrete sill.
        for x1,x2 in [(c-1.791,mid-w/2),(mid+w/2,c+1.791)]:
            slab((x1+x2)/2,y0+1.58,x2-x1,3.136,0,mat,.32,bevel=.017)
        slab(mid,y0+dz/2,w,dz,.008,mat,.309)
        slab(mid,y0+2.901,w,.536,.016,mat,.31)
        slab(mid,y0+2.615,w+.105,.078,.084,ivory,.211,bevel=.008)
        slab(mid,y0+dz-.009,w+.124,.09,.113,basalt,.394,bevel=.019)
        count=3 if balcony else 2
        pane=w/count
        frame=choose([steel,white,iron,alum])
        for j in range(count):
            x=mid-w/2+pane*(j+.5)
            y=y0+dz+height/2
            shade=choose(panes)
            slab(x,y,pane-.049,height-.028,-.201,shade,.043)
            if r()<.37:
                blind=uniform(.22,.88)*height
                slab(x,y0+2.62-blind/2,pane-.047,blind,-.184,linen,.015)
                for p in range(int(blind/.086)):
                    slab(x,y0+2.609-p*.086,pane-.048,.012,-.173,steel,.013)
            elif r()<.51:
                for k in range(5):
                    slab(x+.114*k*pane,y,.119*pane,height-.031,-.198+.003*(k%2),linen if k%2==0 else silver,.009)
            for s in [-1,1]:
                slab(x+s*(pane/2-.018),y,.041,height,-.145,frame,.103)
            slab(x,y0+2.246,pane,.034,-.151,frame,.094)
        if col in (1,3):
            condenser(c+1.106,y0+.599)
            if row!=col-1:
                awning(mid,y0+2.384,w+.24,.189,[ocean,wine,teal][(row+col)%3])
            if r()<.6:planter(mid-.3,y0+.971,.245,.75)
        if balcony:
            tone=ivory if col==0 else sand if col==2 else lime
            slab(c,y0+.125,3.057,.211,.906,tone,1.024,bevel=.017)
            slab(c,y0+.226,3.071,.039,.925,basalt,.823)
            for dx in [-1.439,1.439]:
                slab(c+dx,y0+.72,.114,1.187,.818,tone,.856,bevel=.013)
            for j in range(16):
                slab(c+(j-7.5)*.181,y0+.704,.026,.943,.804,iron,.047)
            for dy,q in ((.323,.032),(.934,.031),(1.189,.073)):
                slab(c,y0+dy,2.88,q,.826,steel if q<.04 else iron,.064)
            if row==2 and col in (0,4):
                fabric=choose((teal,wine))
                if col!=0:fabric=teal
                shift=.47 if col==0 else -.267
                for j in range(9):
                    h=.527+.013*sin(1.87*j)
                    z=.84+.026*cos(2.16*j)
                    slab(c+shift+.081*(j-4),y0+1.231-h/2,.085,h,z,fabric,.069)
                    slab(c+shift+.081*(j-4),y0+1.31-h,.089,.042,z+.014,silver,.037)
            if r()<.43:planter(c+choose((-.799,.65)),y0+1.13,.987,uniform(.612,.86))
            if col==2 or (row==1 and col==0):
                condenser(c-.846,y0+2.782)
            elif row in (1,3):
                awning(mid,y0+2.415,w+.096,.1,[wine,teal,ocean][(row+col)%3])
        slab(c,y0+3.138,3.6,.115,.114,ivory,.412,bevel=.015)
        slab(c,y0+3.048,3.594,.062,.074,basalt,.221)
flush('Apartment bays, condenser fans, awnings and balconies')

begin(1,0,24,24)
slab(12,12,24,24,.021,patina,.202)
# Differentially aged, poured concrete sections around later roof additions.
for i in range(6):
    for j in range(5):
        slab(2+4*i,2.4+4.8*j,3.967,4.769,.036,choose((silt,silt,silt,patina)),.109)
for j in (0,1):
    for v in (.113,23.887):
        slab(12 if j else v,v if j else 12,24 if j else .217,.217 if j else 24,.617,ivory,.682,bevel=.024)
for x,y,u,v in [(2.31,8.36,3.91,7.77),(10.663,20.312,6.77,6.09),
                 (15.11,11.706,15.347,.49),(13.049,9.963,.36,3.437),(16.823,19.613,.273,7.265)]:
    slab(x,y,u,v,.156,basalt,.157)
    slab(x,y,u-.151,v-.131,.192,patina,.147)

def gable(x,y,w,h,z,angle):
    slab(x,y,w,h,z,terra,z+.02,angle)
    c,s=cos(angle),sin(angle)
    for side in (-1,1):
        q=len(vertices)
        for u,v in ((-w/2,0),(w/2,0),(w/2,h/2),(-w/2,h/2)):
            a,b=u,side*v
            vertex(x+c*a-s*b,y+c*b+s*a,z+.18+.26*(h/2-v))
        order=(q,q+1,q+2,q+3)
        face(order if side==1 else order[::-1],choose(tile))
        slab(x-side*s*h*.487,y+side*c*h*.487,w+.094,.165,z+.241,copper,.129,angle)
    slab(x,y,w+.014,.18,z+.236+.13*h,terra,.151,angle,bevel=.039)
    for i in range(int(.8*w)):
        d=(i-int(.8*w)*.5)*1.09
        slab(x+c*d,y+s*d,.084,.205,z+.249+.13*h,terra,.107,angle)

gable(5.77,3.815,9.707,6.039,1.013,.009)
gable(3.78,16.81,11.524,5.882,1.133,pi*.5)
gable(13.024,4.189,5.323,3.991,.776,pi*.5)

def cistern(x,y,rad,h,coat):
    drum(x,y,.262,rad*1.079,basalt,.219,36)
    drum(x,y,h,rad,coat,h-.184,48)
    for k in [0,1,2,3]:
        drum(x,y,h-.22-.337*k,1.019*rad,iron if k==0 else coat,.086,40)
    drum(x,y,h+.066,rad*.882,coat,.101,42)
    for j in range(14):
        a=tau*j/14
        slab(x+.55*rad*cos(a),y+.55*rad*sin(a),rad*.651,rad*.041,h+.117,coat,.055,a)
    drum(x,y,h+.153,rad*.357,iron,.102,32)
    drum(x,y,h+.211,rad*.301,coat,.123,32)
    pipe([(x,y-rad*.668),(x,y-rad*1.062),(x+.177,y-rad*1.091)],.071,h+.131,alum)

for x,y,u,v in [(10.601,20.924,6.07,4.415),(17.95,14.882,9.197,5.09),(20.231,4.852,5.208,7.981)]:
    slab(x,y,u,v,.477,silt,.485)
    slab(x,y,u-.365,v-.342,.493,patina,.197)
cistern(9.095,21.571,1.252,2.215,tanks[0])
cistern(12.014,21.246,1.429,2.018,tanks[1])
cistern(8.756,19.061,.733,1.644,tanks[3])
cistern(18.88,6.805,1.019,1.812,tanks[2])
cistern(21.361,6.679,1.16,1.792,tanks[0])
for i in range(3):
    x0=15.078+2.562*i
    slab(x0,14.94,2.266,4.061,1.146,ivory,.763,bevel=.032)
    slab(x0,14.93,2.025,3.838,1.178,steel,.152)
    for j in (0,1,2):
        slab(x0,13.703+1.234*j,1.907,1.143,1.193,panes[(i+2*j)%4+2],.055)
        slab(x0,13.703+1.234*j,.047,1.17,1.231,alum,.061)
for i in range(4):
    x0=8.515+1.115*i
    slab(x0,14.096,.962,2.76,.947,white,.973,bevel=.027)
    for k in [0,1]:fan(x0,13.56+1.056*k,.959,.396)
    slab(x0,15.972,.444,1.215,.713,alum,.483)
for i in range(2):
    y0=18.038+.254*i
    pipe([(7.173,y0),(15.66,y0),(15.66,20.53),(22.32,20.53)],.113,.897+i*.013,steel)
    pipe([(17.4,6.897),(16.62-i*.234,6.897),(16.62-i*.234,10.117+i*.274),(8.834,10.117+i*.274),(8.834,11.831)],.106,.488,alum)
for x,y,u,v in [(11.249,16.816,6.61,.663),(14.489,17.263,.71,1.252),(19.035,10.296,.839,3.247),
                 (20.827,9.791,3.597,.803),(20.302,4.090,4.184,.667)]:
    slab(x,y,u,v,.878 if u>v else .863,alum,.671,bevel=.051)
    steps=int(max(u,v)/.65)
    for j in range(steps):
        a=(j-(steps-1)*.5)*.65
        slab(x+(a if u>v else 0),y+(0 if u>v else a),.063 if u>v else u+.044,
            v+.044 if u>v else .063,.912,steel,.72)
for i in range(3):
    x0=18.797+i*1.438
    slab(x0,2.165,1.217,2.191,1.548,sunbleached,1.164,bevel=.061)
    for j in range(9):
        slab(x0,1.378+j*.193,1.038,.055,1.577,steel,.065)
for i in range(3):
    slab(12.407+i*1.587,8.419,1.318,.902,.141,patina)
    drum(12.407+i*1.587,8.419,.407,.221,iron,.344)
    drum(12.407+i*1.587,8.419,.481,.329,alum,.088)
# Flashing, roof hatch, plumbing vents and a small service ladder.
slab(16.686,20.537,1.735,3.51,.272,patina,.251)
slab(16.686,20.537,1.492,3.153,.557,steel,.282,bevel=.044)
for j in range(8):
    slab(16.686,19.286+j*.331,1.315,.199,.591,alum,.057)
for x0 in (2.635,5.416,9.151):
    slab(x0,4.81,.824,.679,1.953,steel,.988)
    drum(x0,4.81,2.501,.223,alum,.634,28)
    drum(x0,4.81,2.611,.253,steel,.141,28)
    drum(x0,4.81,2.624,.179,interior,.01,28)
for j in range(3):
    x0=12.1+j*.561
    drum(x0,11.624,.861,.132,copper,.824,24)
    drum(x0,11.624,.966,.189,alum,.122,24)
for shift in [-.267,.267]:
    slab(1.604+shift,9.265,.039,4.006,.492,alum,.061)
for k in range(12):
    slab(1.604,7.566+.312*k,.559,.041,.521,alum,.043)
for i in range(13):
    x0=uniform(17.55,22.71)
    y0=uniform(21.12,22.989)
    slab(x0,y0,.61,.396,.162+.016*i,choose((basalt,terra,lime)),.137,uniform(-.34,.34))
flush('Pitched roof, cisterns, ducts, skylights and plant')

begin(0,1,12,12)
# Keep raised above adjacent plates so no facade shadow crosses the road.
slab(6,6,12,12,1.397,asphalt,.163)
# Small inclusions break up the matrix at close range.
for i in range(1458):
    x0,y0=uniform(.065,11.935),uniform(.065,11.935)
    radius=uniform(.003,.013)
    drum(x0,y0,1.398+uniform(.0003,.0019),radius,choose((steel,iron,basalt,alum,interior)),.004,5)
flush('Cold patch asphalt without lines')

begin(1,1,10,10)
slab(5,5,10,10,-.267,void,.05)
# A crown built from compound leaves, with irregular holes between branchlets.
# The separate runtime trunk is intentionally excluded from this overhead sprite.
def leaf(x,y,z,angle,length,width,droop,fold,mat):
    p=len(vertices)
    c,s=cos(angle),sin(angle)
    # Central vein, two asymmetrical wings and a curved tip.
    for along,across,offset in ((0,0,0),(.415,-.485,fold),(.488,0,0),(.423,.515,fold),
                                (1.,0,-.017),(.783,-.307,.52*fold),(.77,.331,.61*fold)):
        u,v=along*length,across*width
        vertex(x+c*u-s*v,y+s*u+c*v,z+droop*along+offset)
    for tri in [(0,1,2),(0,2,3),(1,5,2),(2,5,4),(2,4,6),(2,6,3)]:
        face(tuple(p+t for t in tri),mat)

for i in range(85):
    heading=i*2.399963+uniform(-.081,.081)
    radius=(.085+i/85)**.58*(3.52+.301*cos(heading*7)+.239*sin(heading*3))
    cx=5+radius*cos(heading)
    cy=5+radius*sin(heading)
    z=1.96-.052*radius**2+uniform(-.278,.218)
    tone=choose((1,2,2,3,3,4,5))
    for j in range(8):
        a=j*tau/8+uniform(-.16,.16)
        extent=uniform(.05,.69)
        bx,by=cx+cos(a)*extent,cy+sin(a)*extent
        bz=z-.57*extent+uniform(-.188,.12)
        tint=max(1,min(5,tone+choose((-1,0,0,1))))
        for k in range(23):
            turn=a+2.399963*k+uniform(-.38,.38)
            rr=.33*sqrt((k+.1)/23)*uniform(.5,1.19)
            x0=bx+rr*cos(turn)
            y0=by+rr*sin(turn)
            if not (.318<x0<9.682 and .318<y0<9.682):continue
            if any(((x0-hx)/ww)**2+((y0-hy)/hh)**2 < uniform(.63,1.38)
                   for hx,hy,ww,hh in [(2.7,4.9,.34,.64),(6.55,6.34,.29,.59),(4.7,2.89,.495,.344),(5.23,4.079,.19,.23),(3.78,6.958,.31,.36)]):continue
            ink=max(0,min(6,tint+choose((-2,-1,-1,0,0,1,1,2))))
            leaf(x0,y0,bz-.393*rr+uniform(-.06,.06),turn+uniform(-.71,.71),uniform(.115,.239),
                 uniform(.064,.147),uniform(-.12,.071),uniform(-.041,.039),leaves[ink])
flush('Layered leaf sprays with open sky gaps')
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
for label,size,quality in [('close47-1',args.size//2,84),('close47',args.size,89)]:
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
result=dict(version='47.1',blender=bpy.app.version_string,engine=scene.render.engine,
            source=receipt,geometry_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            threads=scene.render.threads,denoiser=scene.cycles.denoiser,quality=scene.cycles.denoising_quality,
            cycles_seconds=round(time.monotonic()-start,2),samples=scene.cycles.samples,objects={o.name:len(o.data.polygons) for o in scene.objects if o.type=='MESH'},images=output)
(dst/'render47.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
