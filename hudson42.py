"""Offline Blender 4.5 Cycles bakes for the Hudson Magic game.
Run python hudson42.py in the same isolated environment as materials42.py.
The wave simulation and droplet simulation use metres and seconds.
"""
from pathlib import Path
from math import pi, sin, cos
import bpy
import numpy as np

def studio(span):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'
    s.render.threads_mode='FIXED'
    s.render.threads=5
    s.cycles.samples=2
    s.cycles.max_bounces=0
    s.cycles.use_denoising=False
    s.cycles.use_adaptive_sampling=False
    s.cycles.seed=320
    s.view_settings.view_transform='Raw'
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.color_mode='RGB'
    s.render.image_settings.quality=94
    s.render.resolution_percentage=100
    s.render.filter_size=1.05
    bpy.ops.object.camera_add(location=(0,0,62))
    s.camera=bpy.context.object
    s.camera.data.type='ORTHO'
    s.camera.data.ortho_scale=span
    return s

def bake(s,name):
    for side,suffix in [(1024,'-lite'),(4096,'')]:
        s.render.resolution_x=s.render.resolution_y=side
        s.render.filepath=str(Path(__file__).resolve().parent/'public'/f'{name}42{suffix}.webp')
        bpy.ops.render.render(write_still=True)

def water():
    s=studio(46)
    bpy.ops.mesh.primitive_plane_add()
    obj=bpy.context.object
    m=obj.modifiers.new('Hudson wind · short fetch','OCEAN')
    m.resolution=m.viewport_resolution=23
    m.spatial_size=46
    m.wave_scale=.66
    m.damping=.39
    m.choppiness=.0
    m.wind_velocity=5.2
    m.wave_direction=.48
    m.wave_alignment=.34
    m.wave_scale_min=.018
    m.depth=12
    m.random_seed=150
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth()
    print('wave field',obj.dimensions[:],len(obj.data.vertices),flush=True)
    mat=bpy.data.materials.new('Linear wave slope')
    mat.use_nodes=True
    obj.data.materials.append(mat)
    nt=mat.node_tree
    geom=nt.nodes.new('ShaderNodeNewGeometry')
    rgba=nt.nodes.new('ShaderNodeVectorMath')
    rgba.operation='MULTIPLY_ADD'
    rgba.inputs[1].default_value=(.5,.5,.5)
    rgba.inputs[2].default_value=(.5,.5,.5)
    emit=nt.nodes.new('ShaderNodeEmission')
    nt.links.new(geom.outputs['Normal'],rgba.inputs[0])
    nt.links.new(rgba.outputs[0],emit.inputs[0])
    nt.links.new(emit.outputs[0],nt.nodes.get('Material Output').inputs[0])
    bake(s,'riverNormals')

def splash():
    # Sixteen instants of a single ballistic spray fan are rendered together
    # on a 4x4 contact sheet. The game interpolates them in flight time.
    s=studio(40)
    rng=np.random.default_rng(42)
    n=4100
    angle=rng.uniform(0,2*pi,n)
    factor=rng.beta(1.3,2.8,n)
    speed=4+factor*9
    initial_time=rng.uniform(-.06,.31,n)
    velocity=np.array([np.cos(angle)*speed,4+factor*8,np.sin(angle)*speed]).T
    origins=np.array([np.cos(angle)*.5,np.zeros(n),np.sin(angle)*.5]).T
    size=.012+.064*rng.random(n)**2
    drag=rng.uniform(1.7,3.7,n)
    unit=np.array([[1,0,0],[-1,0,0],[0,1.6,0],[0,-1.6,0],[0,0,1],[0,0,-1]])
    tri=np.array([[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]])
    frames=[]
    for i in range(16):
        age=.08+i*.075-initial_time
        integral=(1-np.exp(-drag*age))/drag
        pos=origins+velocity*integral[:,None]
        pos[:,1]-=9.81*(age-integral)/drag
        pos[:,0]+=.25*(age-integral)
        keep=(age>=0)&(pos[:,1]>.018)&(np.abs(pos[:,0])<4.83)
        shift=np.array([-15+10*(i%4),10.17-10*(i//4),0])
        frame=(pos[keep,None]+shift+unit[None]*size[keep,None,None])
        frames.append(frame.reshape((-1,3)))
    points=np.concatenate(frames)
    faces=(np.arange(len(points)//6)[:,None,None]*6+tri[None]).reshape((-1,3))
    mesh=bpy.data.meshes.new('Spray simulation')
    mesh.from_pydata(points.tolist(),[],faces.tolist())
    obj=bpy.data.objects.new('Crown · water entry',mesh)
    s.collection.objects.link(obj)
    mat=bpy.data.materials.new('Sunlit droplets')
    mat.use_nodes=True
    mesh.materials.append(mat)
    mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.34
    for rotation,power in [((1.1,-.6,.15),4.6),((.15,.32,0),1.65)]:
        bpy.ops.object.light_add(type='SUN',rotation=rotation)
        bpy.context.object.data.energy=power
        bpy.context.object.data.angle=.18
    bake(s,'splash')

if __name__=='__main__':
    water()
    splash()
