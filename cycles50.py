"""Generate the V33.14 materials in Cycles from the new Kaggle material fields.

Use Python 3.11 with bpy 4.5.6, NumPy and Pillow. Run in the repository:
python -B cycles50.py <fresh-job-folder> <staging-folder>
python -B verify50.py --stage <staging-folder> --inputs <fresh-job-folder>
Add --uhd to both commands to generate or verify native 4K sheets.
Only copy verified WebPs into public/. Render intermediates stay in staging.
"""
import os
for key in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[key] = '2'

import argparse
from pathlib import Path
import time
import json

import bpy
from PIL import Image
import numpy as np

from verify50 import digest, read_source, reference_wave

parser = argparse.ArgumentParser()
parser.add_argument('inputs', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--preview', action='store_true', help='Mark CPU-source test renders explicitly')
parser.add_argument('--uhd', action='store_true', help='Render native 2048px quadrants for 4096px atlases')
parser.add_argument('--repack', action='store_true', help='Repackage an existing UHD preview from native Cycles PNG panels')
args = parser.parse_args()
if args.repack and not (args.uhd and args.preview):
    parser.error('--repack is available only for an existing --uhd --preview render')
root = Path(__file__).resolve().parent
src, dst = args.inputs.resolve(), args.output.resolve()
dst.mkdir(exist_ok=True, parents=True)
if dst == src or dst == root or dst.is_relative_to(root/'public'):
    raise ValueError("Use a separate, non-public staging directory")
start = time.monotonic()

receipt = read_source(src, preview=args.preview)
n = 2048 if args.uhd else 1024
work = dst/'native2048' if args.uhd else dst
work.mkdir(exist_ok=True)
rng = np.random.default_rng(501229)
axis = (np.arange(n, dtype=np.float32) + .5) / n
x, y = np.meshgrid(axis, axis)


def read(name, which):
    """Filter quadrants independently to eliminate cross-panel bleed."""
    u, v = (which % 2)*2048, (which // 2)*2048
    with Image.open(src / name) as tex:
        crop = tex.crop((u, v, u+2048, v+2048))
        return np.asarray(crop.resize((n, n), Image.Resampling.BOX), np.float32)


def source_patch(which):
    occ, elevation, roughness = (read('relief50.webp', which) / 255).transpose(2, 0, 1)
    return read('fields50.webp', which), occ, elevation, roughness


def pigment_contrast(a):
    g = a @ np.asarray([.2126, .7152, .0722], 'f')
    return np.clip((g - g.mean()) / max(2., float(g.std())), -3., 3.)


def noise(w, h=None):
    """Tileable bicubic value noise at independently controllable scales."""
    h = h or w
    grid = rng.standard_normal((h, w), dtype=np.float32)
    padded = Image.fromarray(np.pad(grid, 2, mode='wrap'))
    return np.asarray(padded.resize((n, n), Image.Resampling.BICUBIC, box=(2, 2, w+2, h+2)))


def fbm(w, h=None, levels=5, decay=.6):
    return sum(noise(w << i, (h or w) << i) * decay**i for i in range(levels))


def sample(a, u, v):
    """Bilinear sampling with periodic boundaries for folded strata."""
    u, v = u*n-.5, v*n-.5
    i, j = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    dx, dy = u-i.astype('f'), v-j.astype('f')
    i, j = i % n, j % n
    ip, jp = (i+1) % n, (j+1) % n
    return (a[j, i]*(1-dx) + a[j, ip]*dx)*(1-dy) + (a[jp, i]*(1-dx) + a[jp, ip]*dx)*dy


def clamp(a):
    return np.clip(a, 0., 1.)


def ramp(lo, hi, a):
    b = clamp((a-lo)/(hi-lo))
    return b*b*(3-2*b)


def dist(x):
    return abs(x-np.round(x))


def mix(a, b, t):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    return a + (b-a)*clamp(t)[..., None]


def faults(k, u, v):
    """Distances to angular joint networks at bedrock and talus scales."""
    a, b = u*k, v*k
    i, j = np.floor(a).astype(np.int32), np.floor(b).astype(np.int32)
    a, b = a-i.astype('f'), b-j.astype('f')
    near = second = np.full_like(a, 8.)
    points = rng.uniform(.07, .93, (2, k, k)).astype('f')
    for dx in range(-1, 2):
        for dy in range(-1, 2):
            ix = (i+dx) % k
            iy = (j+dy) % k
            d = (a-dx-points[0, iy, ix])**2 + (b-dy-points[1, iy, ix])**2
            second = np.minimum(np.maximum(near, d), second)
            near = np.minimum(near, d)
    return np.sqrt(second)-np.sqrt(near)



def asphalt():
    gravel, occ, h, r = source_patch(2)
    grit = noise(929)
    track = fbm(23, 2, 5)
    shoulder = fbm(6, 11)
    chips = ramp(.92, 1.8, grit + .16*shoulder)
    # Darken rolled binder where a wheel polishes the aggregate.
    rub = ramp(.74, 1.78, track + .45*noise(98, 14))
    cut = ramp(.144, .016, dist(193*y+.018*noise(47)))
    grit_ridge = ramp(.84, 1.82, h + .42*grit)
    multiplier = .917 + .043*shoulder + .092*grit_ridge - .093*cut - .119*rub + .024*grit
    stone = mix(gravel*multiplier[...,None], (126,125,117), chips*.45)
    return stone, h+.034*grit+.068*chips-.09*cut-.024*rub, r+.026*grit-.19*rub, occ


def concrete():
    binder = read('basin50.webp', 1)
    _, occ, h, r = source_patch(0)
    grit = noise(823)
    stains = fbm(8, 13, 6)
    wear = fbm(68, levels=4)
    # Twenty metres, four staggered sections of concrete with patched
    # corners and small rolled beads of sealant at the sawcuts.
    u, v = 4*x+.217+.002*wear, 4*y+.327+.0026*noise(134)
    joint = np.minimum(dist(u), dist(v))
    slab = rng.uniform(-1,1,(4,4)).astype('f')[np.floor(v).astype(int)%4,np.floor(u).astype(int)%4]
    kerf = ramp(.011,.001,joint)
    lip = ramp(.036,.006,joint)
    spall = ramp(.043,.004,joint) * ramp(.42,1.74,wear+.58*grit)
    pore = ramp(1.01,1.64,grit+.23*wear)
    chip = ramp(.173,.039,dist(173*x+.19*wear))
    binder = mix(binder,(187,189,184), .14+.079*slab)
    relief = .052*pigment_contrast(binder) + .022*grit-.14*spall-.043*chip-.29*kerf-.081*pore
    d = .935 + .046*slab + .037*stains + .046*grit+.049*lip
    color = binder*(d-.085*spall-.39*kerf-.087*pore-.045*chip)[...,None]
    return color,.5+.27*(h-.5)+relief,.57*r+.316+.07*slab+.031*wear,occ


def scree():
    # Merge the GPU's valley albedo with folded surfaces, fracture edges
    # and sloping fans of scree. Preserve the source's broad light response.
    mineral = read('basin50.webp',0)
    _, occ, h, r = source_patch(2)
    pigment = pigment_contrast(mineral)
    u = x+.043*fbm(3, 4, 6, .52)
    v = y+.036*fbm(6, 3, 6, .49)
    flank = sample(fbm(7, 3, 7, .54),u+v,v)
    fault = sample(fbm(10, 5, 6, .54),u,v-u)
    ridge = np.exp(-1.6*abs(flank))
    layer = sample(fbm(55, 6, 5, .57),u+v,v)
    gravel = noise(483)+noise(1021)*.56
    loose = fbm(25, 26)
    warp = fbm(64, levels=4)
    joint = faults(23, x-.20*(v-y)+.0013*warp, y+.12*(u-x)+.001*gravel)
    talus = faults(127, x+v+.0008*gravel,y+.001*warp)
    debris = ramp(-.84,.83,fault+.48*loose)
    cleft = ramp(.124,.014,joint)*ramp(-1.4,.29,.31*loose-layer)
    stone = ramp(.151,.012,talus)*debris
    plate = .13*debris*np.sqrt(talus)+.091*np.sqrt(joint)-.153*stone-.27*cleft
    lobe = .66+.062*flank+.059*layer+.077*gravel+.029*loose+.138*ridge+plate
    dust = mix((94,87,79),(188,148,112),ramp(-1.87,1.43,layer*.72+fault*.49+pigment*.66))
    base = mix(mineral,dust,.28+.05*gravel)*lobe[...,None]
    height = .367+.086*pigment+.091*ridge+.048*flank+.04*layer+.19*plate+.018*gravel+.14*(h-.43)
    return base,height,.35*r+.59+.046*gravel,occ


def scrub():
    soil = read('basin50.webp',2)
    leaves,occ,h,r = source_patch(3)
    u = x+.036*fbm(5,6,6,.48)
    v = y+.023*fbm(6,5,6,.57)
    drainage = sample(fbm(7,15,5),u,v)
    dry = fbm(12,17)
    straw = sample(noise(773,234),x+y+.0014*noise(53),y)
    tuft = noise(218,173)+straw*.46
    stalk = ramp(.64,1.72,tuft+.14*dry)
    shadow = ramp(-.37,1.22,drainage+.4*dry+.51*tuft)
    dust = pigment_contrast(soil)
    grass = mix(leaves,(164,146,81),.52+.098*dry+.11*straw)
    base = mix(soil,grass,.13+.46*shadow)
    base = mix(base,(183,159,91),stalk*.47)
    base *= (.967+.063*straw+.068*tuft-.104*shadow+.051*dry)[...,None]
    elevation = .27+.068*shadow+.118*stalk+.069*tuft+.054*dry+.26*h+.04*dust
    return base,elevation,.57+.36*r+.042*tuft,occ


def limewash():
    # Sun-bleached mineral plaster with brush drag, aggregate, and wet
    # streaks under previous window flashings. Crack sites follow the relief.
    wall,occ,h,r = source_patch(0)
    stains = fbm(21,5)
    trowel = sample(fbm(5,66,4,.54),x,y+.025*noise(12))
    vein = faults(12,x+.014*fbm(12,14),y+.009*fbm(14,9))
    chip = ramp(.055,.002,vein) * ramp(.22,1.61,noise(48)+.43*stains)
    pore = ramp(.48,.20,h)
    sand = noise(1010)
    plaster = mix(wall,(219,216,201),.053*trowel+.061)
    plaster *= (.965+.043*trowel+.041*stains-.37*chip-.16*pore+.024*sand)[...,None]
    return plaster,h+.035*trowel+.028*sand-.24*chip,r+.036*trowel-.052*stains,occ


def metal():
    # Sun-faded oxide pigment over seventeen corrugations on each of four
    # lapped sheets. Alternating rows of dark seals surround steel screw caps.
    clay,occ,h,r = source_patch(1)
    profile = 68*x+5.00+.005*noise(24,12)
    row = y*3+.26+.0021*noise(100)
    periodic = .5+.5*np.cos(np.float32(2*np.pi)*profile)
    rib = ramp(.04,.96,periodic)
    side = ramp(.036,.005,dist(profile/17))
    lip = ramp(.018,.002,dist(row))
    fastener = (dist((profile-.6)/4)*17.1)**2 + (dist(row-.038)*85.)**2
    rubber = ramp(1.48,.51,fastener)
    steel = ramp(.51,.04,fastener)
    rain = fbm(84,5)
    aged = ramp(.61,1.84,noise(117,9)+.36*rain)
    oxidation = ramp(.18,1.24,rain)*ramp(-.23,1.62,noise(302)+.63*fbm(17))
    tone = rng.uniform(-1,1,(3,4)).astype('f')[np.floor(row).astype(int)%3,np.floor(profile/17).astype(int)%4]
    under = clay * np.array([1.13,.52,.46],'f')
    coat = mix(under,(169,35,27),.54+.15*tone)
    coat = mix(coat,(185,112,66),.49*oxidation+.09*aged)
    coat *= (.974+.048*tone+.057*rain+.058*rib-.09*side-.31*lip-.44*rubber)[...,None]
    coat = mix(coat,(177,177,168),steel)
    height = .217+.31*rib+.15*side-.16*lip+.12*(row%1)+.17*rubber+.091*steel+.12*h
    return coat,height,.103+.31*r+.16*aged+.15*oxidation+.035*rain,occ


def canopy():
    leaf,occ,h,r = source_patch(3)
    branch = fbm(8,7)
    tuft = noise(44)+noise(153)*.39
    pale = ramp(.57,1.88,tuft+.5*branch)
    wax = ramp(-.09,1.27,noise(207)+noise(683)*.52)
    leaf = mix(leaf,(169,183,93),.28*pale+.12*wax)
    leaf *= (.928+.122*tuft+.075*branch+.041*wax)[...,None]
    return leaf,.095+.074*branch+.042*tuft+.021*wax+.56*h,.28+.43*r-.147*wax,occ

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.edit.use_global_undo = False
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2
scene.cycles.samples = 6
scene.cycles.max_bounces = 0
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = False
scene.cycles.seed = 501229
scene.view_settings.view_transform = 'Standard'
scene.render.filter_size = .93
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = n
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.world = bpy.data.worlds.new('Neutral studio')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = 0
bpy.ops.object.camera_add(location=(0,0,6))
camera = scene.camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 1.0
camera.data.clip_end = 12.
# Warm sky and cool fill from a pair of nearly collimated sources. Gentle local
# self-shadows remain legible under the game's time-of-day lighting.
for rotation, power, color, spread in [
    ((-.54, -.67, 0), 3.42, (1., .977, .947), .054),
    ((.11, .21, 0), .992, (.826, .9, 1.), .19),
]:
    bpy.ops.object.light_add(type='SUN', rotation=rotation)
    sun = bpy.context.object.data
    sun.energy = power
    sun.color = color
    sun.angle = spread


def save_texture(data, path):
    Image.fromarray(np.clip(data, 0, 255).round().astype(np.uint8)).save(path, compress_level=2)


def material(name, bump_distance):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    shader = nodes.get('Principled BSDF')
    shader.inputs['Specular IOR Level'].default_value = .235
    def texture(suffix):
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(work/f'{name}-{suffix}.png'))
        tex.extension = 'REPEAT'
        if suffix == 'data':
            tex.image.colorspace_settings.name = 'Non-Color'
        return tex.outputs[0]
    link(texture('pigment'), shader.inputs['Base Color'])
    channels = nodes.new('ShaderNodeSeparateXYZ')
    link(texture('data'), channels.inputs[0])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Distance'].default_value = bump_distance
    bump.inputs['Strength'].default_value = .72
    link(channels.outputs[1], bump.inputs['Height'])
    link(bump.outputs['Normal'], shader.inputs['Normal'])
    link(channels.outputs[2], shader.inputs['Roughness'])
    return mat


def terrain(name, height, steps, displacement):
    # Continuous geometry extends beyond the camera's crop on all sides.
    # The extra margin captures shadows from the next repetition.
    margin = max(2, steps//12)
    extent = range(-margin, steps+margin+1)
    stride = len(extent)
    verts = []
    faces = []
    for j in extent:
        for i in extent:
            z = height[(j*n//steps) % n, (i*n//steps) % n]-.5
            verts.append((i/steps-.5, .5-j/steps, displacement*z))
            if i != extent[0] and j != extent[0]:
                k = len(verts)-1
                faces.append((k-stride-1, k-1, k, k-stride))
    return mesh_object(name, verts, faces)


def mesh_object(name, verts, faces, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    coords = np.asarray(verts, 'f')[:, :2]+.5
    layer = mesh.uv_layers.new(name='UVMap')
    indices = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', indices)
    layer.data.foreach_set('uv', coords[indices].ravel())
    if smooth:
        mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj



def folded_leaves(height):
    """Generate pale, ovate poplar leaves around branch tips on the canopy.

    Form each leaf from two pairs of triangles meeting on a central vein.
    Repeat all samples crossing the crop for continuous coverage and shadows.
    """
    count = 13700
    py, px = rng.integers(0, n, size=(2, count))
    local = height[py, px]-.5
    uu, vv = (px+.5)/n, (py+.5)/n
    azimuth = (np.sin(uu*2*np.pi*8)+np.cos(vv*2*np.pi*11))*1.58 + rng.normal(0, .94, count)
    cs, sn = np.cos(azimuth), np.sin(azimuth)
    length = rng.uniform(.007, .021, count)
    width = length*rng.uniform(.24, .56, count)
    fold = length*rng.uniform(-.14,.33,count)
    incline = length*rng.uniform(-.47,.37,count)
    elevation = local*.023 + rng.uniform(.0015,.0082,count)
    points, triangles = [], []
    for ay in (-1,0,1):
        for ax in (-1,0,1):
            ok = (uu+ax>-.045)&(uu+ax<1.045)&(vv+ay>-.045)&(vv+ay<1.045)
            for k in np.nonzero(ok)[0]:
                a,b=uu[k]+ax-.5,.5-vv[k]-ay
                cx,cy=cs[k],sn[k]
                radius,span,camber,tilt = length[k],width[k],fold[k],incline[k]
                first=len(points)
                for advance,across,sag in ((-.42,0,0),(-.09,-1,1),(.58,0,0),
                                           (-.09,1,1),(.01,0,0)):
                    points.append((a+advance*radius*cx-across*span*cy,
                                   b+advance*radius*cy+across*span*cx,
                                   elevation[k]+tilt*advance-camber*sag))
                for edge in range(4):
                    triangles.append((first+4, first+edge, first+(edge+1)%4))
    return mesh_object('folded leaves',points,triangles,smooth=False)


def draw(fn, steps, displacement, bump):
    name = fn.__name__
    print('Preparing',name,flush=True)
    pigment,height,rough,occ=fn()
    if not all(np.isfinite(field).all() for field in (pigment,height,rough,occ)):
        raise ValueError('Invalid material')
    height=clamp(height)
    pigment *= (.92+.08*occ)[...,None]
    save_texture(pigment,work/f'{name}-pigment.png')
    save_texture(np.stack((occ,height,rough),axis=-1)*255,work/f'{name}-data.png')
    # Keep physical bump amplitudes consistent across resolutions. The
    # finer texels show considerably more roughness on native source noise.
    mat=material(name,bump*.86 if args.uhd else bump)
    del pigment, rough, occ
    objects=[terrain(name,height,steps,displacement)]
    if name=='canopy':
        objects.append(folded_leaves(height))
    for obj in objects:
        obj.data.materials.append(mat)
    path=work/f'{name}.png'
    scene.render.filepath=str(path)
    del height
    before=time.monotonic()
    bpy.ops.render.render(write_still=True)
    faces=sum(len(obj.data.polygons) for obj in objects)
    for obj in objects:
        mesh=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    bpy.data.materials.remove(mat)
    for image in list(bpy.data.images):
        if image.users==0 and image.source=='FILE':
            bpy.data.images.remove(image)
    return dict(material=name,faces=faces,seconds=round(time.monotonic()-before,2))


def average_light(image):
    unit=np.asarray(image,'f')/255
    linear=np.where(unit>.04045,((unit+.055)/1.055)**2.4,unit/12.92)
    return np.mean(linear @ np.array([.2126,.7152,.0722],dtype='f'))


def balanced_image(name, target):
    """Normalize reflected radiance to the game's per-material exposure.

    Water bypasses both the light rig and this display transfer. The game
    needs its original packed RGB for the waves to point the right way.
    """
    with Image.open(work/f'{name}.png') as image:
        ratio=float(target/average_light(image))
        if not .34<ratio<3.9:
            raise ValueError(f'Check exposure on {name}: {ratio}')
        channel=np.arange(256,dtype='f')/255.
        linear=np.where(channel>.04045,((channel+.055)/1.055)**2.4,channel/12.92)*ratio
        srgb=np.where(linear>.0031308,1.055*linear**(1/2.4)-.055,linear*12.92)
        # Use the same transfer for RGB to retain the measured scatter.
        lut=np.round(clamp(srgb)*255).astype('uint8').tolist()
        return image.point(lut*3),round(ratio,6)


def assemble(sheet, size, limit):
    frame=Image.new('RGB',(size,size))
    m=size//2
    for i,name in enumerate(tiles[sheet]):
        if name=='waves':
            tile=reference_wave(src/'basin50.webp',m)
            original_wave=tile
            if m==2048:
                # The source WebP uses subsampled chroma across the internal
                # quadrant border. Replace that single contaminated row and
                # column with the opposite edge of the periodic wave field.
                pixels=np.array(tile)
                pixels[0]=pixels[-1]
                pixels[:,0]=pixels[:,-1]
                tile=Image.fromarray(pixels)
        else:
            tile=panels[name]
            if m>n:
                raise ValueError('Native samples required')
            if m!=n:
                padded=Image.fromarray(np.pad(np.asarray(tile),((8,8),(8,8),(0,0)),mode='wrap'))
                tile=padded.resize((m,m),Image.Resampling.LANCZOS,box=(8,8,n+8,n+8))
        frame.paste(tile,(i%2*m,i//2*m))
    file=sheet+{4096:'-4',2048:'',1024:'-1'}[size]+'.webp'
    path=dst/file
    # Favor high quality in the channels containing water slopes. WebP
    # chroma subsampling already smooths these on decode.
    levels=(81,78,75,72,68,63) if size==4096 else (86,82,79,76,72,68,63,56)
    for quality in levels:
        frame.save(path,quality=quality,method=4)
        budget=limit
        if size==4096 and quality>75:
            budget=min(limit,3450000 if sheet=='land50' else 3700000)
        if path.stat().st_size<=budget:
            data=dict(file=file,size=size,bytes=path.stat().st_size,
                      quality=quality,sha256=digest(path))
            if sheet=='life50':
                with Image.open(path) as compressed:
                    pixels=np.asarray(compressed.crop((m,m,size,size)),'f')
                diff=np.abs(pixels-np.asarray(original_wave,'f'))
                data['wave_mae']=np.mean(diff,axis=(0,1),dtype=np.float64).round(4).tolist()
            return data
    raise ValueError(f'Budget exceeded for {file}')


tiles={'land50':['asphalt','concrete','scree','scrub'],
       'life50':['limewash','metal','canopy','waves']}
target=[.0717,.262,.1665,.1813,.45,.108,.127]
manifest='render50-4.json' if args.uhd else 'render50.json'
if args.repack:
    prior=json.loads((dst/manifest).read_text(encoding='utf8'))
    if not (prior['preview'] and prior['source']==receipt and prior['panel_resolution']==n and
            prior['tiles']==tiles and prior['engine']==scene.render.engine and
            prior['blender']==bpy.app.version_string):
        raise ValueError('Preview rendering does not match this source')
    surfaces=prior['surfaces']
    if [s['material'] for s in surfaces]!=tiles['land50']+tiles['life50'][:3]:
        raise ValueError('Unexpected panel list')
else:
    surfaces=[
        draw(asphalt,64,.0009,.0032),
        draw(concrete,64,.0012,.0037),
        draw(scree,256,.031,.0073),
        draw(scrub,128,.005,.0047),
        draw(limewash,64,.0007,.0036),
        draw(metal,272,.006,.0045),
        draw(canopy,120,.023,.0038),
    ]
panels={}
for surface,level in zip(surfaces,target):
    name=surface['material']
    panels[name],exposure=balanced_image(name,level)
    if panels[name].size!=(n,n):
        raise ValueError('Incorrect native panel resolution')
    if args.repack and exposure!=surface['exposure']:
        raise ValueError('Unexpected change in rendered exposure')
    surface['exposure']=exposure

if args.uhd:
    images=[assemble('land50',4096,4800000),assemble('life50',4096,4800000)]
else:
    images=[assemble('land50',2048,1050000),assemble('land50',1024,280000),
            assemble('life50',2048,1300000),assemble('life50',1024,350000)]
result=dict(version='50.1',preview=args.preview,bake_sha256=digest(Path(__file__)),source=receipt,
            blender=bpy.app.version_string,engine=scene.render.engine,threads=scene.render.threads,
            samples=scene.cycles.samples,panel_resolution=n,surfaces=surfaces,tiles=tiles,images=images,
            total_seconds=round(time.monotonic()-start,2))
if args.repack:
    result['preview_renderer_sha256']=prior.get('preview_renderer_sha256',prior['bake_sha256'])
    result['total_seconds']+=prior['total_seconds']
(dst/manifest).write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')
print(surfaces,images,flush=True)
