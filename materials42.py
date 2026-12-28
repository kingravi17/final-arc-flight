"""Build the two original surface atlases in Blender Cycles.
Use Python 3.11 with bpy 4.5.6. The web game uses the checked-in WebPs.
The four material swatches in each atlas cover four metres square each.
"""
from pathlib import Path
from math import tau
import bpy
import sys

def node(name,**args):
    n=graph.nodes.new('ShaderNode'+name)
    for k,v in args.items():setattr(n,k,v)
    return n

def attach(n,k,value):
    if isinstance(value,bpy.types.NodeSocket):
        graph.links.new(value,n.inputs[k])
    else:
        n.inputs[k].default_value=value
    return n

def mathop(name,*args):
    n=node('Math',operation=name)
    for i,arg in enumerate(args):attach(n,i,arg)
    return n.outputs[0]

def mul(x,y):return mathop('MULTIPLY',x,y)
def plus(x,y):return mathop('ADD',x,y)
def times(x,k,b):return mathop('MULTIPLY_ADD',x,k,b)
def add(*terms):
    result=terms[0]
    for value in terms[1:]:result=plus(result,value)
    return result

def vec(x,y,z):
    n=node('CombineXYZ')
    for i,v in enumerate([x,y,z]):attach(n,i,v)
    return n.outputs[0]

def joint(phase,ratio):
    dist=mathop('ABSOLUTE',plus(mathop('FRACT',phase),-.5))
    return mathop('MINIMUM',1.,mathop('MAXIMUM',0.,times(plus(dist,ratio-.5),3/ratio,0)))

def swatch(name,cx,cy):
    global graph
    bpy.ops.mesh.primitive_plane_add(size=2,location=(cx,cy,0))
    mesh=bpy.context.object
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    graph=mat.node_tree
    graph.nodes.clear()
    mesh.data.materials.append(mat)
    uv=node('TexCoord').outputs['UV']
    xy=attach(node('SeparateXYZ'),0,uv)
    u,v=xy.outputs[:2]
    # Embed the UV torus in four dimensions. Both value and slope match at
    # the material edges, including fine grit and moisture discolouration.
    def circle(t):
        return [mul(mathop(fn,mul(t,tau)),1/tau) for fn in ('SINE','COSINE')]
    x,y=circle(u)
    z,w=circle(v)
    def noise(scale,stretch=1.,detail=2.,rough=.63):
        n=node('TexNoise',noise_dimensions='4D')
        attach(n,'Vector',vec(x,y,mul(z,stretch)))
        attach(n,'W',mul(w,stretch))
        for k,q in [('Scale',scale),('Detail',detail),('Roughness',rough)]:attach(n,k,q)
        return times(n.outputs['Fac'],2,-1)
    salt=noise(3,detail=5)
    wear=noise(31,detail=3)
    grain=noise(510,detail=1)
    speck=noise(910,detail=0)
    # Albedo around neutral grey. Relief is lit obliquely by the same
    # diffuse key across all swatches. No sun reflection is baked in.
    factor=add(mul(salt,.08),mul(wear,.06),mul(grain,.05))
    level=.214
    relief=mul(speck,.14)
    tint=(1.,1.,1.)
    amplitude=.0011
    if name=='brick':
        row=mul(v,48)
        col=times(mathop('FLOOR',row),.5,mul(u,16))
        edge=mul(grain,.021)
        mortar=mathop('MAXIMUM',joint(plus(row,edge),.070),joint(plus(col,edge),.025))
        brick=attach(node('TexWhiteNoise',noise_dimensions='2D'),'Vector',
            vec(mathop('FLOOR',col),mathop('FLOOR',row),0)).outputs['Value']
        factor=add(factor,mul(mortar,.108),times(brick,.16,-.092),mul(grain,.102))
        relief=add(relief,mul(mortar,-.92),mul(wear,.43),mul(grain,.25))
        tint=(1.17,.92,.81)
        amplitude=.0024
    elif name=='standing seam':
        phase=mul(u,8)
        rib=joint(phase,.046)
        seam=joint(phase,.013)
        brushing=noise(1350,.023,1.)
        factor=add(mul(salt,.043),mul(noise(23,.1),.12),mul(brushing,.073),mul(rib,.073),mul(seam,-.131))
        relief=add(mul(brushing,.035),mul(rib,1.18),mul(seam,-.29),mul(salt,.12))
        tint=(.88,1.,1.1)
        amplitude=.0048
    elif name=='terracotta':
        rib=mathop('SINE',mul(u,23*tau))
        courses=joint(mul(v,12),.043)
        factor=add(factor,mul(rib,.032),mul(courses,-.084),mul(noise(128),.08))
        relief=add(relief,mul(rib,.8),mul(courses,-.5))
        tint=(1.22,.92,.74)
        amplitude=.0042
    elif 'concrete' in name:
        pinholes=mathop('LESS_THAN',noise(240,detail=1),-.38)
        pores=mul(pinholes,-.095)
        brushed=noise(616,.053,1.)
        factor=add(factor,mul(brushed,.082),pores,mul(speck,.035))
        relief=add(relief,pores,mul(brushed,.23),mul(wear,.26))
        if name=='precast':
            # Inset circular tie holes in cast walls.
            ru=plus(mathop('FRACT',mul(u,4)),-.5)
            rv=plus(mathop('FRACT',mul(v,4)),-.5)
            holes=mathop('LESS_THAN',plus(mul(ru,ru),mul(rv,rv)),.00038)
            relief=plus(relief,mul(holes,-1))
            factor=plus(factor,mul(holes,-.132))
        else:
            factor=plus(factor,mul(noise(4,2.,5),.079))
    else:
        worn=name=='paint'
        coarse=name=='aggregate'
        chips=mathop('MAXIMUM',-.39,noise(268 if coarse else 463,1.,1.))
        pores=mathop('LESS_THAN',plus(chips,mul(wear,.4)),-.37)
        ridges=noise(27,35.,1.)
        factor=add(factor,mul(chips,.16 if coarse else .095),mul(speck,.116),
                   mul(pores,-.062),mul(ridges,.065))
        relief=add(relief,mul(chips,.5),mul(ridges,.22),mul(pores,-.22))
        if worn:
            lost=mathop('LESS_THAN',add(grain,mul(wear,.5),mul(salt,.5)),-.25)
            factor=add(mul(factor,.48),mul(lost,-.154),mul(noise(910,.04),.088))
            level=.237
            relief=add(relief,mul(lost,-.4))
        if coarse:amplitude=.00173
    strength=mathop('MAXIMUM',.023,plus(level,factor))
    bsdf=node('BsdfDiffuse')
    attach(bsdf,'Color',vec(*[mul(strength,t) for t in tint]))
    bump=node('Bump')
    attach(bump,'Distance',amplitude)
    attach(bump,'Strength',.64)
    attach(bump,'Height',relief)
    attach(bsdf,'Normal',bump.outputs[0])
    attach(node('OutputMaterial'),'Surface',bsdf.outputs[0])

def render(label,names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.render.threads_mode='FIXED'
    scene.render.threads=5
    scene.cycles.samples=2
    scene.cycles.max_bounces=0
    scene.cycles.use_denoising=False
    scene.cycles.use_adaptive_sampling=False
    scene.cycles.seed=73
    scene.view_settings.view_transform='Standard'
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.quality=86
    scene.render.resolution_percentage=100
    scene.render.film_transparent=False
    scene.render.filter_size=.86
    bpy.ops.object.camera_add(location=(0,0,5))
    camera=bpy.context.object
    camera.data.type='ORTHO'
    camera.data.ortho_scale=4
    scene.camera=camera
    # The key provides engraved detail, the normal fill maintains colour.
    for tilt,power in [((.63,-.81,0),2.4),((0,0,0),1.81)]:
        bpy.ops.object.light_add(type='SUN',rotation=tilt)
        bpy.context.object.data.energy=power
        bpy.context.object.data.angle=.025
    for name,(x,y) in zip(names,[(-1,1),(1,1),(-1,-1),(1,-1)]):swatch(name,x,y)
    for size,suffix in [(1024,'-lite'),(4096,'')]:
        scene.render.resolution_x=scene.render.resolution_y=size
        scene.render.filepath=str(Path(__file__).resolve().parent/'public'/f'{label}42{suffix}.webp')
        bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    render('facade',['precast','terracotta','standing seam','brick'])
    render('paving',['aggregate','asphalt','concrete','paint'])
