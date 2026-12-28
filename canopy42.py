"""Four original orthographic cutouts for the riverfront, rendered in Blender 4.5."""
from hudson42 import studio, bake
from math import sin, cos, pi
import bpy
import numpy as np


def canopy():
    s=studio(4.)
    s.render.film_transparent=True
    s.render.image_settings.color_mode='RGBA'
    s.render.image_settings.quality=82
    s.render.threads=3
    s.cycles.samples=2
    s.cycles.max_bounces=0
    s.view_settings.view_transform='Standard'
    rng=np.random.default_rng(77501)
    triangles=[]
    coords=[]
    def limb(p,q,r,w):
        # Branches taper towards the crown and catch their own shadows.
        p=np.array(p)
        q=np.array(q)
        u=np.cross(q-p,[0,0,1])
        u*=1./max(.0001,np.linalg.norm(u))
        start=len(coords)
        coords.extend([p-r*u,p+r*u,q+w*u,q-w*u])
        triangles.extend([(start,start+1,start+2),(start,start+2,start+3)])
    clumps=[]
    for i,(x,y) in enumerate([(-1,1),(1,1),(-1,-1),(1,-1)]):
        crown=[.788,.708,.806,.687][i]
        width=[.742,.518,.827,.641][i]
        root=np.array((x,y-.954,.0))
        fork=np.array((x+rng.uniform(-.07,.07),y-.51,-.03))
        limb(root,fork,.052,.033)
        for j in range(24):
            theta=j*2.4
            r=np.sqrt((j+.5)/24)
            tip=np.array([x+.87*width*r*cos(theta),y+.11+crown*r*sin(theta)*.82,rng.uniform(-.46,.46)])
            mid=(tip+fork)*.5+np.array((rng.uniform(-.094,.094),-.022,.035))
            limb(fork,mid,.023,.011)
            limb(mid,tip,.011,.005)
            for k in range(4):
                q=tip+.088*rng.standard_normal(3)
                q[0]=np.clip(q[0],x-.723,x+.723)
                q[1]=np.clip(q[1],y-.475,y+.731)
                limb(tip,q,.009,.003)
                shade=.8+.27*(q[1]-y)+rng.uniform(-.15,.15)
                cnt=225
                points=.083*rng.standard_normal((cnt,3))+q[None]
                points[:,0]=np.clip(points[:,0],x-.888,x+.888)
                points[:,1]=np.clip(points[:,1],y-.616,y+.897)
                keep=((points[:,0]-x)**2+((points[:,1]-y-.12)*.97)**2<.812)
                clumps.append((points[keep],shade))
    def mesh(title,v,t):
        geo=bpy.data.meshes.new(title)
        geo.from_pydata(v,[],t)
        s.collection.objects.link(bpy.data.objects.new(title,geo))
        return geo
    def mat(name,tint):
        m=bpy.data.materials.new(name)
        m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=(*tint,1)
        p.inputs['Roughness'].default_value=.86
        p.inputs['Emission Color'].default_value=(*tint,1)
        p.inputs['Emission Strength'].default_value=.23
        return m
    limbs=mesh('Bark',coords,triangles)
    limbs.materials.append(mat('Bark',(.31,.246,.20)))
    leaves=np.concatenate([p for p,h in clumps])
    intensity=np.concatenate([np.full(len(p),h) for p,h in clumps])
    count=len(leaves)
    radii=rng.uniform(.009,.039,size=(count,1,1))
    theta=rng.uniform(-pi,pi,size=count)
    tilt=rng.uniform(-.9,.9,size=count)
    a=np.array([np.cos(theta),np.sin(theta),tilt]).T
    b=np.array([-a[:,1],a[:,0],rng.uniform(-.82,.82,size=count)]).T*.69
    blades=np.stack((a,b,-a,-b),axis=1)*radii
    vertices=(blades+leaves[:,None,:]).reshape((-1,3))
    faces=(np.array([[0,1,2],[0,2,3]])[None]+4*np.arange(count)[:,None,None]).reshape((-1,3))
    geo=mesh('Broadleaf crowns',vertices.tolist(),faces.tolist())
    for val in [.21,.31,.47,.64,.79,.95]:
        geo.materials.append(mat('Leaves',(val*.89,val,val*.79)))
    indices=np.clip(6.*(intensity+rng.normal(0,.14,count)-.32),0,5).astype(np.int32)
    geo.polygons.foreach_set('material_index',np.repeat(indices,2))
    for tilt,power in [((-.68,-.49,0),2.26),((0,.21,0),1.38)]:
        bpy.ops.object.light_add(type='SUN',rotation=tilt)
        bpy.context.object.data.energy=power
        bpy.context.object.data.angle=.16
    print('Leaves',count,flush=True)
    bake(s,'canopy')


if __name__=='__main__':
    canopy()
