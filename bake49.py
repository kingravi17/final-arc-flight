"""Final Arc 49. Authenticated T4 materials to independent, periodic Cycles tiles.
Run with the Blender Python module, Pillow and NumPy. See BAKE49.md.
"""
import os
for key in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[key] = '2'

import argparse
from pathlib import Path
import hashlib
import time
import json

import bpy
from PIL import Image
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('inputs', type=Path, help='Original Kaggle kernel version 1 outputs')
parser.add_argument('output', type=Path, help='Staging directory outside public/')
args = parser.parse_args()
root = Path(__file__).resolve().parent
src = args.inputs.resolve()
dst = args.output.resolve()
dst.mkdir(exist_ok=True, parents=True)
start = time.monotonic()


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


receipt = json.loads((src / 'receipt47.json').read_text())
if not (receipt == json.loads((root / 'render48.json').read_text())['source'] and
        receipt['device_name'] == 'Tesla T4' and receipt['gpu'] is True and
        receipt['source_sha256'] == digest(root / 'surface47.py')):
    raise ValueError('Expected the original Kaggle receipt and surface47.py')
for f in ('fields47.webp', 'relief47.webp'):
    if receipt['files'][f] != digest(src / f):
        raise ValueError(f'Unverified T4 input {f}')

n = 1024
rng = np.random.default_rng(490013)
axis = (np.arange(n, dtype=np.float32) + .5) / n
x, y = np.meshgrid(axis, axis)


def gpu_patch(which):
    """Downsample separate T4 tiles. Never blend components from other materials."""
    x0, y0 = (which % 2) * n * 2, (which // 2) * n * 2
    def read(name):
        with Image.open(src / name) as tex:
            crop = tex.crop((x0, y0, x0 + n*2, y0 + n*2))
            return np.asarray(crop.resize((n, n), Image.Resampling.BOX), np.float32)
    occ, height, rough = (read('relief47.webp') / 255).transpose(2, 0, 1)
    return read('fields47.webp'), occ, height, rough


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


def asphalt():
    base, occ, height, rough = gpu_patch(2)
    stone = noise(988)
    dust = fbm(6, 11)
    chip = ramp(.83, 1.64, stone + .28*dust)
    # Crossfall drainage grooves run perpendicular to the wheel paths.
    groove = ramp(.16, .035, dist(212*y + .014*noise(84)))
    wheel = ramp(.44, 1.72, noise(33, 3)+.55*noise(140, 8)+.28*noise(706, 17))
    rubber = ramp(.75, 1.18, noise(755, 241)+wheel*.54)
    base = base*(.906+.042*dust-.098*groove-.15*wheel-.20*rubber+.057*stone)[..., None]
    base = mix(base, (173, 166, 147), chip*.32)
    height = height + .045*stone + .041*chip - .093*groove - .032*wheel
    return base, height, rough+.046*stone-.126*wheel, occ


def concrete():
    base, occ, height, rough = gpu_patch(0)
    grit = noise(823)
    mottling = fbm(10)
    warp = fbm(91, levels=4)
    u, v = 4*x+.157+.0034*warp, 4*y+.203+.0022*noise(140)+.002*grit
    joint = np.minimum(dist(u), dist(v))
    panels = rng.uniform(-1, 1, (4,4)).astype('f')[np.floor(v).astype(int)%4, np.floor(u).astype(int)%4]
    cut = ramp(.011, .002, joint)
    chip = ramp(.029, .002, joint) * ramp(.25, 1.75, warp+grit*.47)
    border = ramp(.036, .003, joint)
    etch = ramp(.1, .01, dist(x*319+.26*warp))
    pore = ramp(.87, 1.6, grit+.22*warp)
    # Dilute the source's narrow rain streaks with limestone. Large pours
    # have distinct binder colours while the fine pits remain dark.
    base = mix(base, (193, 198, 196), .46 + .16*panels + .09*mottling)
    d = .743 + .056*panels + .057*mottling + .045*grit + .053*border
    base = base*(d-.084*chip-.31*cut-.084*pore-.042*etch)[..., None]
    height = .5 + .42*(height-.5) + .025*grit-.12*chip-.032*etch-.24*cut-.063*pore
    return base, height, .66*rough+.209+.057*panels+.04*warp, occ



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


def scree():
    mineral, occ, height, rough = gpu_patch(2)
    # Folded sedimentary beds, fractured gullies and loose talus. Integral
    # coefficients keep the oblique warp periodic along both tile axes.
    u = x+.036*fbm(4, 4, 6, .51)
    v = y+.053*fbm(4, 3, 7, .48)
    bedding = u + v
    flank = sample(fbm(7, 3, 7, .57), bedding, v)
    fault = sample(fbm(9, 5, 6, .55), u, v-u)
    basin = ramp(-1.45, .36, flank+.29*fault)
    ridge = np.exp(-1.49*abs(flank))
    cracks = np.exp(-7.8*abs(fault))
    layer = sample(fbm(42, 5, 5, .54), bedding, v)
    split = np.exp(-3.6*abs(layer))
    gravel = noise(503)+noise(1020)*.61
    iron = sample(fbm(9, 6, 5), u, v)
    bed = mix((94,91,90), (193,148,98), .49+.218*iron+.118*layer)
    bed = mix(bed, (187,165,138), .24*basin+.19*ridge)
    loose = fbm(28, 23)
    # Seasonal freeze-thaw fracture lines break up the smoother foliation.
    warp = fbm(56, levels=4)
    joint = faults(19, x-.23*(u-x)+.0011*warp, y+.14*(u-x)+.001*gravel)
    talus = faults(97, x+v+.001*gravel, y+.001*warp)
    detritus = ramp(-.67, .96, fault+.38*loose)
    groove = ramp(.083, .005, joint)*ramp(-1.28, .34, .37*loose-layer)
    chips = ramp(.16, .018, talus)*detritus
    plate = .171*detritus*np.sqrt(talus) + .12*np.sqrt(joint)-.21*chips-.285*groove
    pigment = (.76+.061*flank+.071*layer+.083*gravel-.15*split-.139*cracks+.088*ridge+plate)
    base = bed*(pigment+.0028*(mineral.mean(axis=-1)-82))[..., None]
    height = (.29+.141*basin+.099*ridge+.037*flank+.033*layer-.039*split-.063*cracks+.225*plate
              + .016*gravel+.23*(height-.38))
    return base, height, rough*.64+.36*.91+.021*gravel, occ


def scrub():
    leaves, occ, height, rough = gpu_patch(3)
    u = x+.039*fbm(6, 5, 6, .48)
    v = y+.021*fbm(5, 4, 6, .52)
    drainage = sample(fbm(6, 12, 5), u, v)
    loam = fbm(14, 17)
    straw = sample(noise(735, 228), x+y+.0016*noise(45), y)
    tufts = noise(218, 193)+straw*.57
    stalk = ramp(.31, 1.7, tufts+.15*loam)
    crowns = ramp(-.53, 1.2, drainage+.4*loam+.57*tufts)
    soil = mix((94,70,49), (191,153,112), .62+.186*loam+.129*noise(366))
    grass = mix(leaves, (161,147,83), .55+.135*loam+.13*straw)
    base = mix(soil, grass, .21+.77*crowns)
    base = mix(base, (204,183,110), stalk*.49)
    base *= (.95+.059*straw+.059*tufts-.103*crowns+.052*loam)[..., None]
    height = .27+.124*crowns+.115*stalk+.057*tufts+.059*loam+.27*height
    return base, height, .61+.41*rough+.043*tufts, occ


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2
scene.cycles.samples = 5
scene.cycles.max_bounces = 0
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = False
scene.cycles.seed = 490012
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
        tex.image = bpy.data.images.load(str(dst/f'{name}-{suffix}.png'))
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
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    coords = np.asarray(verts, 'f')[:, :2]+.5
    layer = mesh.uv_layers.new(name='UVMap')
    indices = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get('vertex_index', indices)
    layer.data.foreach_set('uv', coords[indices].ravel())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def draw(fn, steps, height_scale, relief):
    name = fn.__name__
    print('Preparing', name, flush=True)
    pigment, height, rough, occ = fn()
    if not all(np.isfinite(field).all() for field in (pigment, height, rough, occ)):
        raise ValueError('Invalid material')
    height = clamp(height)
    # Keep the T4 micro-occlusion where it survives pigment blending.
    pigment *= (.92+.08*occ)[..., None]
    save_texture(pigment, dst/f'{name}-pigment.png')
    save_texture(np.stack((occ, height, rough), axis=-1)*255, dst/f'{name}-data.png')
    obj = terrain(name, height, steps, height_scale)
    obj.data.materials.append(material(name, relief))
    render_path = dst/f'{name}.png'
    scene.render.filepath = str(render_path)
    before = time.monotonic()
    bpy.ops.render.render(write_still=True)
    faces = len(obj.data.polygons)
    obj.hide_render = True
    return dict(material=name, faces=faces, seconds=round(time.monotonic()-before, 2))


surfaces = [
    draw(asphalt,   32,   .0007, .0034),
    draw(concrete,  32,   .0008, .0036),
    draw(scree,    256,   .032,  .0081),
    draw(scrub,    128,   .004,  .0042),
]


def assemble(size, filename, limit):
    atlas = Image.new('RGB', (size, size))
    m = size//2
    for index, tile in enumerate(surfaces):
        with Image.open(dst/(tile['material']+'.png')) as rgb:
            if m == n:
                patch = rgb.copy()
            else:
                # Wrap each tile independently for the half-size mip kernel.
                padded = Image.fromarray(np.pad(np.asarray(rgb), ((8,8), (8,8), (0,0)), mode='wrap'))
                patch = padded.resize((m, m), Image.Resampling.LANCZOS, box=(8,8,n+8,n+8))
            atlas.paste(patch, (index%2*m, index//2*m))
    path = dst / filename
    for quality in (85, 81, 78, 75, 70, 66, 60, 55):
        atlas.save(path, quality=quality, method=4)
        if path.stat().st_size <= limit:
            return dict(file=filename, size=size, bytes=path.stat().st_size,
                        quality=quality, sha256=digest(path))
    raise RuntimeError(f'{filename} too large')


images = [assemble(2048, 'land49.webp', 1_050_000), assemble(1024, 'land49-1.webp', 280_000)]
result = dict(version='49.1', bake_sha256=digest(Path(__file__)), source=receipt,
              blender=bpy.app.version_string, engine=scene.render.engine,
              threads=scene.render.threads, samples=scene.cycles.samples, surfaces=surfaces,
              images=images, total_seconds=round(time.monotonic()-start,2))
(dst/'render49.json').write_text(json.dumps(result, indent=2)+'\n', encoding='utf8')
print(surfaces, images, flush=True)

