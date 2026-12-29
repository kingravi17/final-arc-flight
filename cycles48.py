"""Distant neighbourhood materials for Final Arc 48.
A single 1024 square WebP rendered in Cycles. Modelled details are original.
The four underlying colour, bump and roughness fields must be authenticated
Kaggle version 1 outputs from surface47.py. No live data enters this bake.
"""
from pathlib import Path
from math import pi,tau,sin,cos,sqrt,atan2
import argparse, hashlib, json, random, time
import bpy
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('inputs',type=Path)
parser.add_argument('output',type=Path)
parser.add_argument('--size',default=1024,type=int)
parser.add_argument('--samples',default=7,type=int)
parser.add_argument('--threads',default=2,type=int)
args=parser.parse_args()
start=time.monotonic()
rng=random.Random(481120)
r=rng.random
uniform=rng.uniform
choose=rng.choice
src=args.inputs.resolve()
dst=args.output.resolve()
receipt=json.loads((src/'receipt47.json').read_text())
for n in ['fields47.webp','relief47.webp']:
    if hashlib.sha256((src/n).read_bytes()).hexdigest()!=receipt['files'][n]:
        raise ValueError(f'Input digest mismatch for {n}')

if not (receipt['gpu'] is True and receipt['device_name']=='Tesla T4' and
        receipt['device']=='cuda:0' and receipt['source_size']==2048 and
        receipt['version']=='47.1' and receipt['kernel_version']==1 and
        receipt['source_sha256']==hashlib.sha256(Path(__file__).with_name('surface47.py').read_bytes()).hexdigest()):
    raise ValueError('Expected original private GPU material job v47.1')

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
scene.cycles.seed=4881
scene.cycles.sample_clamp_indirect=1.25
scene.render.film_transparent=False
scene.render.filter_size=1.22
scene.view_settings.view_transform='Standard'
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=args.size
scene.world=bpy.data.worlds.new('Pale overcast fill')
scene.world.use_nodes=True
world=scene.world.node_tree.nodes.get('Background')
world.inputs['Color'].default_value=(.78,.876,1,1)
world.inputs['Strength'].default_value=.53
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


# Panels have parallel local axes. Small variations in weathering and spectral
# response keep separate buildings readable when texture filtering combines rooms.
chalk=material('Lime',(.99,.988,1.),0,.95,.01,.023)
dust=material('Dust',(.61,.595,.579),0,.95,.01,.026)
walk=material('Stone flags',(.507,.53,.543),0,.94)
dark=material('Tar',(.061,.07,.075))
tar=material('Roofing felt',(.92,.94,.93),2,.95)
road=material('Old laid asphalt',(1.21,1.22,1.26),2,.94,.01,.011)
yard=material('Old apron',(1.92,1.91,1.89),2,.87,.025,.01)
rutted=material('Dark approach',(1.28,1.231,1.201),2,.94,.01,.01)
clays=[material('Clay '+str(i),tone,1,.87,.016,.038)
       for i,tone in enumerate(((1.21,1.14,1.16),(.81,.735,.798),(.99,.967,.969)))]
concrete=[material('Membrane '+str(i),tone,0,.89,.016,.021)
          for i,tone in enumerate(((.70,.73,.76),(.86,.78,.703),(.64,.695,.762),(.879,.867,.85),
                                   (.49,.48,.453),(.62,.643,.665),(.716,.611,.531)))]
metal=[material('Corrugated '+str(i),tone,0,.39,.21,.016)
       for i,tone in enumerate(((.221,.468,.795),(.52,.665,.712),(.784,.791,.819),(.522,.267,.182)))]
glass=material('Skylight',(.076,.175,.233),None,.364,.212)
clear=material('Pale daylight',(.256,.411,.474),None,.29,.23)
panel=material('Dark cells',(.023,.067,.095),None,.37,.16)
alum=material('Bright alloy',(.485,.497,.472),None,.38,.41)
fanmat=material('Fan housing',(.204,.212,.206),None,.421,.184)
tanks=[material('Polymer '+str(i),c,None,.59,.05)
       for i,c in enumerate(((.019,.023,.031),(.051,.076,.104),(.353,.371,.32),(.078,.058,.045)))]
vehicle=[material('Car paint '+str(i),c,None,.421,.25)
         for i,c in enumerate(((.575,.594,.607),(.178,.186,.217),(.499,.496,.461),
                               (.117,.194,.292),(.449,.047,.023),(.052,.076,.076),(.601,.337,.064)))]
grass=material('Grass verge',(1.205,.839,.997),3,1.48,.01,.034)
moss=material('Sage',(1.941,1.14,1.134),3,1.22,.01,.017)
hedge=material('Shrubs',(.72,.714,.896),3,1.51,.0,.012)
leaf=[]
for i,tint in enumerate(((.99,.97,1.23),(1.27,.89,.934),(.621,.69,.97),(1.64,1.08,1.17),(.539,.573,.853))):
    group=[]
    for j,f in enumerate((.479,.735,.971,1.27,1.65,2.04)):
        q=material(f'Crown {i}-{j}',tuple(k*f for k in tint),3,1.27,.009,.018)
        M[q].node_tree.nodes.get('Principled BSDF').inputs['Specular IOR Level'].default_value=.11
        group.append(q)
    leaf.append(group)
# One compact static mesh per panel. Z points toward the orthographic camera.
vertices=[];faces=[];materials=[]
def begin(column,row,width,height):
    global ox,oy,sx,sy,sz
    ox=(column-1)*24
    oy=-row*24
    sx,sy=24/width,24/height
    sz=(sx+sy)*.5
def vertex(x,y,z):
    vertices.append((ox+sx*x,oy+sy*y,sz*z+height_offset))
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

# Image-space layout in metres. Draw the four plates at staggered elevations
# so that shadows fall inside each district, including at atlas boundaries.
def site(col,row,size,base):
    global S,height_offset
    S=size
    height_offset=6.4*(col+row)
    begin(col,row,S,S)
    slab(S/2,S/2,S,S,0,base,.5)
def block(x,y,w,h,z,mat,d=.075,b=.0,angle=0):
    slab(x,S-y,w,h,z,mat,d,angle,b)
def disk(x,y,r,z,mat,d=.13,n=14):
    drum(x,S-y,z,r,mat,d,n)
def strip(x,y,xx,yy,w,z,mat):
    rod(x,S-y,xx,S-yy,w,z,mat,.07)

def tree(x,y,radius,species=None,tall=1.):
    radius=min(radius,.76*min(x,y,S-x,S-y))
    if radius<.445:return
    pigment=choose(leaf) if species is None else leaf[species]
    Y=S-y
    ht=tall*radius*uniform(.71,1.53)
    # Irregular overlapping tree lobes, each with a dark underside and sunlit tips.
    tuft(x,Y,ht,radius*.894,radius*.991,pigment,2,9)
    for k in range(7):
        a=k*tau/7+uniform(-.33,.33)
        reach=radius*uniform(.38,.69)
        tx=x+reach*cos(a)
        ty=Y+reach*sin(a)
        l=uniform(.294,.487)*radius
        tuft(tx,ty,ht+uniform(.02,.46)*radius,l,l*1.35,pigment,choose((2,2,3,3,4)),6)
    tuft(x,Y,ht+.58*radius,.429*radius,.587*radius,pigment,3,6)
def green(x,y,w,h,n):
    block(x,y,w,h,.141+uniform(0,.007),choose((grass,grass,moss)),.19)
    for k in range(n):
        tree(x+uniform(-.43,.43)*w,y+uniform(-.43,.43)*h,uniform(1.46,3.65))
def car(x,y,horizontal=True,truck=False):
    c=choose(vehicle)
    if truck:
        block(x,y,2.55,10.42,2.67,choose((metal[1],metal[2],chalk,metal[3])),2.53,.19)
        block(x,y+6.57,2.46,2.48,2.35,c,2.28,.27)
        block(x,y+7.381,2.27,.388,2.37,glass)
    else:
        w,h=(4.31,1.768) if horizontal else (1.768,4.31)
        block(x,y,w,h,1.07,c,.96,.28)
        block(x,y,w*.691,h*.823,1.246,glass,.201,.064)
        block(x,y,w*.445 if horizontal else w*.642,h*.741 if horizontal else h*.442,1.479,c,.32,.11)
def lane(x,y,w,h,axis=0):
    # Set the line work back from the edge, leaving continuous ground at seams.
    margin=.97
    if axis and h>S-3:
        h,y=S,S/2
    if not axis and w>S-5:
        w,x=S,S/2
    # Non-coplanar levels at crossings. Each full street meets the opposite edge.
    block(x,y,min(S,w+margin*2),min(S,h+margin*2),.028+.009*axis,walk)
    block(x,y,w,h,.057+.013*axis,road)
    n=int((h if axis else w)/7.7)
    for i in range(n):
        c=(i-(n-1)*.5)*7.7
        block(x+(0 if axis else c),y+(c if axis else 0),.149 if axis else 2.22,2.22 if axis else .149,.088+.012*axis,dust)
def perimeter(x,y,w,h,z,base,tone,depth=.46):
    block(x,y,w,h,z,base,z,.097)
    t=depth
    for side in (-1,1):
        block(x+side*(w-t)*.5,y,t,h,z+.61,tone,.698,.066)
        block(x,y+side*(h-t)*.5,w-t*2,t,z+.61,tone,.698,.064)
def hatch(x,y,w,h,z,tone):
    block(x,y,w,h,z+.152,tar,.182)
    block(x,y,w-.291,h-.291,z+.44,tone,.376,.053)
def cc(x,y,q,z,ink=None):
    coat=choose(tanks) if ink is None else ink
    disk(x,y,q*1.121,z+.19,dust,.208,18)
    disk(x,y,q,z+q*1.379,coat,q*1.251,21)
    disk(x,y,q*.815,z+q*1.512,coat,q*.167,21)
    disk(x,y,q*.291,z+q*1.659,dark,q*.191,16)
def ac(x,y,z,count=1):
    block(x,y,2.306,2.187*count+.259,z+.09,tar,.122)
    block(x,y,2.014,2.187*count,z+1.347,chalk,1.291,.149)
    for j in range(count):
        cy=y+(j-(count-1)/2)*2.121
        disk(x,cy,.801,z+1.381,fanmat,.096)
        disk(x,cy,.609,z+1.441,dark,.076)
        disk(x,cy,.204,z+1.522,alum)
        for i in range(4):
            a=tau*i/4+.337
            strip(x,cy,x+.606*cos(a),cy+.606*sin(a),.071,z+1.501,fanmat)
def solar(x,y,w,h,z,pv=panel):
    block(x,y,w,h,z+.661,alum,.568,.073)
    cols=max(1,int(w/1.769))
    rows=max(1,int(h/1.47))
    for i in range(cols):
        for j in range(rows):
            block(x+((i+.5)/cols-.5)*w,y+((j+.5)/rows-.5)*h,w/cols-.134,h/rows-.136,z+.697,pv)
def pitched(x,y,w,h,z,mat,roof=.184,caps=True):
    block(x,y,w-.421,h-.319,z,choose(concrete),z)
    p=len(vertices)
    for dx,dy,lo in ((-.5,-.5,0),(.5,-.5,0),(.5,.5,0),(-.5,.5,0),
                     (-.291,0,1),(.291,0,1)):
        vertex(x+dx*w,S-y-dy*h,z+.16+lo*roof*h)
    for q in ((0,4,5,1),(1,5,2),(2,5,4,3),(3,4,0)):
        face(tuple(p+j for j in q),mat)
    if caps:
        for dx in (-1,1):
            block(x,y+dx*(h*.5-.104),w,.148,z+.268,alum,.183)
        block(x,y,w*.617,.271,z+.211+roof*h,mat,.282,.033)
def flats(x,y,w,h,z):
    skin=choose(concrete)
    perimeter(x,y,w,h,z,skin,choose((dust,chalk,skin)),.291)
    stair=max(3.411,min(w*.31,6.151))
    sx=x-w*.5+stair*.5+.864
    sy=y-h*.5+2.953
    block(sx,sy,stair,3.91,z+2.225,choose(concrete),2.347,.115)
    cc(x+w/2-2.768,y-h/2+2.713,uniform(.811,1.422),z)
    strip(x+w/2-3.306,y-h/2+2.713,x,y-h/2+2.713,.181,z+.206,alum)
    if r()<.51:
        hatch(x+.23,y+h/2-2.59,min(w*.46,6),2.85,z,choose((glass,clear,dust)))
    else:
        for j in range(3):
            block(x+(j-1)*1.121,y+h*.216,.733,min(2.48,h*.226),z+.336,choose((chalk,alum,fanmat)),.349)

# 96 m. Low-rise terraces and a tank house. The northern clay roof and
# central flat roof are deliberately unobstructed for individual UV crops.
site(0,0,96,yard)
lane(48,30.24,93.99,5.817)
lane(67.61,48,5.103,93.99,1)
lane(31.101,59.813,3.824,58.902,1)
lane(47.817,65.606,91.924,5.019)
for x,y,w,h,n in [(17.3,24.391,23,3.62,7),(1.72,51,3.09,13,4),(25.381,74,5.26,12.1,4),
                  (45.62,78,5.37,12.6,3),(73.85,47,5.439,22.661,6),(84.86,69.09,14.3,3.937,4),
                  (48.17,12.14,4.873,17.2,4),(94.08,17.34,3.451,18,5),(78.41,87.51,12.4,11.67,3),
                  (8.83,92.71,10.61,4.828,3)]:
    green(x,y,w,h,n)
pitched(15.6,14.57,22.89,18.841,6.53,clays[2],.159)
for x,y,w,h,z in [(37.12,10.18,15.22,16.39,6.909),(39.481,22.295,11.42,8.168,5.17),
                    (57.121,10.661,12.945,16.723,9.79),(81.892,12.73,20.436,18.763,7.673),
                    (10.136,44.189,14.169,16.366,8.72),(10.28,57.883,14.42,9.084,7.601),
                    (23.779,51.89,10.37,18.944,6.639),(86.083,40.108,16.275,11.841,7.632),
                    (11.944,79.09,19.053,17.314,6.49),(57.63,81.043,14.867,23.533,9.933),
                    (88.537,84.012,11.474,19.117,7.19)]:
    flats(x,y,w,h,z)
pitched(86.07,54.713,16.51,14.397,5.061,clays[0])
pitched(38.977,82.628,15.926,20.004,5.397,clays[1])
pitched(23.703,38.854,10.361,6.517,5.001,metal[0],.113)
pitched(57.63,23.321,12.547,7.187,6.283,metal[1],.118)
perimeter(48,48,28.31,22.687,9.161,concrete[3],chalk,.482)
block(41.793,42.161,10.397,6.321,11.984,dust,2.867,.11)
hatch(41.772,42.182,7.925,3.618,11.983,concrete[1])
for xx,yy,q in [(52.928,42.17,2.148),(58.07,42.821,2.056),(53.116,47.275,1.569)]:
    cc(xx,yy,q,9.23)
for j in range(3):
    strip(38.116,47.82+j*.38,54.137,47.82+j*.38,.138,9.682,alum)
solar(41.978,53.617,10.717,6.06,9.293)
ac(58.217,53.021,9.234,3)
for x0,y0 in [(8.414,28.66),(19.631,31.66),(38.762,28.661),(57.291,28.655),(84.545,31.61),
              (7.262,64.127),(16.336,67.052),(42.42,64.1),(58.719,64.122),(76.127,67.147),(86.532,67.118)]:
    car(x0,y0)
for i in range(5):
    car(69.21,10.226+i*10.031,False)
    tree(3.77+i*8.628,90.5+uniform(-.84,.84),uniform(1.4,2.67))
flush('Terraces, pitched clay roofs, tanks and alleyways')

# 112 m. Mid-rise offices and lower service terraces framing two garden courts.
site(1,0,112,walk)
lane(56,31.647,109.75,6.066)
lane(79.67,56,6.239,109.77,1)
lane(56,78.784,109.73,6.491)
for x,y,w,h,n in [(50.551,16.796,17.584,20.246,14),(20.489,57.018,22.951,32.839,23),
                  (94.183,92.131,18.512,16.92,11),(100.198,64.96,17.91,15.466,7),
                  (35.697,94.173,14.58,19.211,9),(5.62,16,6.691,22.913,6)]:
    green(x,y,w,h,n)
for i in range(8):
    tree(85.572,6.817+i*13.613,uniform(1.912,3.291))
    tree(5.803+i*13.77,109.036,uniform(1.783,2.645))
block(18.35,55.22,10.363,16.566,.239,glass)
for k in [-1,1]:
    block(18.356+6.028*k,55.22,1.362,19.387,.302,dust)
    block(18.356,55.22+8.806*k,13.247,1.13,.315,dust)
strip(12.712,55.307,24.217,55.307,1.591,.365,chalk)
for x,y,w,h,z in [(24.113,14.562,30.439,20.937,10.163),(66.456,15.613,15.845,22.713,6.849),
                  (98.963,12.573,19.736,18.736,8.484),(97.937,46.245,22.057,20.044,7.223),
                  (15.517,96.517,25.17,19.053,10.642),(59.295,95.283,30.841,18.691,8.821)]:
    perimeter(x,y,w,h,z,choose(concrete),choose([chalk,alum,dust]))
    if x>90 and y<20:
        cc(x-3,y-2,3.251,z,alum)
        cc(x+3.8,y-2,2.804,z,fanmat)
        block(x,y+3.58,14,.873,z+1.204,dust,.868)
        for j in range(2):strip(x-2.6+j*5.62,y,x-2.6+j*5.62,y+3.677,.622,z+1.441,alum)
    elif x>90:
        for j in range(4):
            hatch(x-7.35+4.85*j,y,3.721,15.981,z,choose([glass,clear]))
            for k in range(5):
                block(x-7.35+4.85*j,y-6.2+3.014*k,3.24,.176,z+.497,alum)
    elif x<16:
        # Roof garden, raised stairwell and shaded, stepped outdoor terrace.
        block(x-3.82,y,13.381,14.071,z+.183,grass,.217)
        block(x+6.25,y-1.77,7.291,10.734,z+2.338,dust,2.487)
        for j in range(4):
            for k in range(3):tuft(x-8.14+2.835*j,S-y+4.259-4.236*k,z+.282,1.617,2.477,leaf[(k+j)%4],2,8)
        hatch(x+6.23,y-2.181,5.933,5.94,z+2.362,clear)
        strip(x+.096,y+5.62,x+10.214,y+5.62,.717,z+.626,alum)
    elif x>50 and y>85:
        for j in range(2):
            subx=x-8.924+j*17.839
            solar(subx,y,9.117,14.269,z,panel)
        hatch(x,y-2.411,5.917,8.117,z,clear)
        ac(x,y+4.311,z,2)
    elif x>50:
        block(x,y,11.473,17.912,z+1.07,concrete[4],1.088)
        for j in range(4):
            block(x,y-5.428+3.636*j,9.015,2.646,z+1.581,alum,.611,.137)
            for k in range(6):
                block(x-3.236+1.31*k,y-5.428+3.636*j,.631,1.926,z+1.684,fanmat,.181)
    else:
        solar(x-w*.177,y,w*.473,h*.701,z,glass)
        ac(x+w*.176,y,z,4)
        ac(x+w*.335,y,z,4)
        strip(x+w*.171,y-5.447,x+w*.36,y-5.447,.587,z+.496,alum)
perimeter(56,56,36.412,30.916,16.491,concrete[2],chalk,.721)
for j in range(4):
    block(42.621+j*8.52,56,.163,29.43,16.546,dust)
for j in range(3):
    x0=43.209+4.179*j
    ac(x0,49.617,16.586,5)
    hatch(x0,63.23,3.365,9.125,16.653,fanmat)
    for i in range(7):
        block(x0,59.43+i*1.267,2.89,.571,17.197,alum,.318)
for i in range(2):
    strip(42.941,56.158+i*.706,65.607,56.158+i*.706,.401,17.17,alum)
    strip(55.767+i*.704,47.981,55.767+i*.704,56.168,.401,17.213,alum)
perimeter(64.401,49.138,13.023,12.487,19.39,dust,concrete[5])
solar(64.402,49.137,9.459,8.817,19.511,clear)
solar(64.325,63.432,12.394,9.33,16.583,panel)
for x0,y0 in [(17.11,29.719),(37.42,29.719),(42.87,29.719),(69.511,33.613),(96.819,29.719),
              (12.831,76.685),(32.911,76.683),(56.574,80.91),(62.724,80.847),(91.379,80.79)]:
    car(x0,y0)
for j in range(9):
    car(3.702,37.365+j*4.411,False)
flush('Office district, glass roof lights and courtyard pool')

# 144 m. Corrugated sheds, painted containers and a pale concrete loading apron.
site(0,1,144,yard)
lane(72,35.436,141.904,8.411)
lane(30.321,71.998,8.223,141.911,1)
lane(116.982,71.998,7.297,141.909,1)
for xx,yy,w,h,ink in [(8.143,74.27,12.536,57.63,moss),(13.071,21.691,23.47,14.882,grass),
                       (124.66,132.281,5.336,17.739,moss),(91.472,140.93,58.422,4.235,grass)]:
    block(xx,yy,w,h,.168,ink,.174)
    for i in range(8):tree(xx+uniform(-.39,.39)*w,yy+uniform(-.39,.39)*h,uniform(1.47,4.51))
block(73.117,86.711,73.234,90.225,.078,rutted)
block(74.113,111.17,72.561,26.039,.117,concrete[6])
def shed(x,y,w,h,z,coat,n):
    block(x,y,w,h,z,coat,z+.084,.256)
    for j in range(n):
        cy=y+((j+.5)/n-.5)*h
        p=len(vertices)
        for dx,dy,top in [(-.5,-.5,0),(.5,-.5,0),(.5,0,1),(-.5,0,1),(.5,.5,0),(-.5,.5,0)]:
            vertex(x+dx*w,S-cy-dy*h/n,z+.079+top*1.159)
        face((p,p+3,p+2,p+1),coat)
        face((p+3,p+5,p+4,p+2),coat)
        block(x,cy,w-.098,.441,z+1.294,alum,.139)
        strips=max(2,int(w/10))
        for i in range(strips):
            cx=x+((i+.5)/strips-.5)*w
            block(cx,cy-1.581,w/strips*.739,1.138,z+1.133,clear if j%2 else chalk,.356)
            if j%2==0:
                block(cx,cy+2.673,1.733,.934,z+1.063,fanmat,.813)
    for i in range(max(1,int(w/4.7))):
        block(x-w*.5+2.412+i*4.7,y+h/2+1.207,3.615,2.409,z*.464,choose((metal[0],metal[1],alum)),.217)
shed(72,72,64.682,50.751,8.491,metal[0],5)
shed(71.513,15.398,56.747,21.242,7.541,metal[2],2)
shed(15.614,121.765,19.125,27.424,6.16,metal[3],3)
shed(133.29,75.477,17.394,61.738,8.121,metal[1],5)
for i in range(10):
    xx=44.816+i*6.239
    if r()<.79:car(xx,106.294+uniform(-.61,2.715),False,True)
    block(xx+2.682,108.322,.218,15.341,.19,chalk)
for i in range(9):
    car(21.116,50.677+i*4.978)
    block(21.132,52.811+i*4.978,6.374,.174,.083,chalk)
for i in range(7):
    for j in range(3):
        if r()<.197:continue
        cx=43.379+9.793*i
        cy=129.317+j*3.627
        z=choose((2.614,2.614,5.223))
        ink=choose((metal[0],metal[2],metal[3],vehicle[4],vehicle[6],fanmat))
        block(cx,cy,8.621,2.847,z,ink,z,.183)
        for k in range(7):block(cx-3.282+k*1.083,cy,.117,2.754,z+.052,ink,.084)
for i in range(3):
    cc(109.411,7.182+i*8.54,3.29,.069,alum)
    cc(131.531,116.807+i*9.49,3.91,.069,concrete[1])
for j in range(2):
    block(126.552+j*10.337,20.217,8.23,24.116,1.37,glass,1.431)
    for k in range(8):
        block(126.552+j*10.337,10.151+k*2.899,8.138,.18,1.511,alum)
flush('Industrial skylight bays, loading apron and container terminal')

# 72 m. Family groups of crowns with broad open grass and patches of scrub.
site(1,1,72,moss)
for i in range(125):
    xx,yy=uniform(1.66,70.34),uniform(1.66,70.34)
    size=min(4.965,xx,yy,72-xx,72-yy)*uniform(.26,.91)
    disk(xx,yy,size,.028+uniform(0,.0014),choose((moss,grass,grass)),.081,13)
woods=[]
for i in range(26):
    theta=i*2.399963
    length=uniform(6.21,42.16)
    cx,cy=36+length*cos(theta),36+length*sin(theta)
    pal=choose((0,0,1,2,2,3,4))
    for j in range(12):
        x=cx+uniform(-9,9)
        y=cy+uniform(-9,9)
        q=uniform(1.68,4.012)
        if min(x,y,72-x,72-y)<1.78:continue
        if (x-51.19)**2+(y-19.48)**2<5.8**2:continue
        if any((x-a)**2+(y-b)**2<(.68*(rad+q))**2 for a,b,rad in woods):continue
        woods.append((x,y,q))
        tree(x,y,q,pal if r()<.771 else choose((0,2,3)),uniform(.735,1.116))
for i in range(103):
    x,y=uniform(1.45,70.55),uniform(1.45,70.55)
    tree(x,y,uniform(.692,1.714),choose((0,1,2,3)),.635)
flush('Woodland, scattered trees and grass clearings')
bpy.ops.object.camera_add(location=(0,0,60))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=48
scene.camera.data.clip_end=100
for angles,energy,tint,diam in [((-.49,-.58,0),3.295,(1,.952,.874),.111),
    ((.091,.117,0),.429,(.801,.896,1),.38)]:
    bpy.ops.object.light_add(type='SUN',rotation=angles)
    sun=bpy.context.object.data
    sun.energy=energy
    sun.angle=diam
    sun.color=tint
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGB'
dst.mkdir(exist_ok=True,parents=True)

name='distance48.webp'
out=dst/name
scene.render.filepath=str(out)
scene.render.image_settings.quality=89
bpy.ops.render.render(write_still=True)
for q in (86,83,80,77,74,69):
    if out.stat().st_size<=289500:break
    scene.render.image_settings.quality=q
    bpy.data.images['Render Result'].save_render(filepath=str(out),scene=scene)
if out.stat().st_size>290000:raise RuntimeError('Asset exceeds 290 kB')
result=dict(version='48.1',geometry_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            source=receipt,blender=bpy.app.version_string,engine=scene.render.engine,
            threads=scene.render.threads,samples=scene.cycles.samples,cycles_seconds=round(time.monotonic()-start,2),
            denoiser=scene.cycles.denoiser,objects={o.name:len(o.data.polygons) for o in scene.objects if o.type=='MESH'},
            image=dict(file=name,size=args.size,bytes=out.stat().st_size,quality=scene.render.image_settings.quality,
                       sha256=hashlib.sha256(out.read_bytes()).hexdigest()))
(dst/'render48.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
print(result['objects'],result['image'],flush=True)

