# Close-range texture atlas 47

## Credits and scope

The Final Arc project authored the four materials and all of the meshes used here. No commercial assets, third-party textures, downloaded imagery, player data, CityGML files or map geometry entered this bake. The architectural details are illustrative. A mapped footprint does not establish a particular building's actual equipment or wall finish.

The [isolated material job](https://github.com/kingravi17/final-arc-flight/actions/runs/52466661351) used a private Kaggle CPU script with internet and GPU disabled. The [requested T4 session](https://github.com/kingravi17/final-arc-flight/actions/runs/52462336667) was still queued when this independent full-resolution CPU bake started. No GPU contribution is claimed for this pair. Two 4096 × 4096 atlases carry colour, ambient occlusion, height and roughness into Blender. Blender 4.5.6 LTS ran locally with three CPU render threads. Cycles rendered the static meshes orthographically with a key light, sky fill, local shadows and denoising. These textures contain baked local shading. Live shadows, lighting and mesh placement remain the responsibility of the game renderer.

## Layout

Only `public/close47.webp` at 2048 square and `public/close47-1.webp` at 1024 square are runtime images. Both are encoded as sRGB WebP. The table starts at the upper left of the stored image. For UVs measured from below, invert the vertical coordinate. Keep samples at least two texels inside the tile where possible.

| Position | Nominal area | Contents |
| --- | --- | --- |
| Upper left | 18 × 12.8 m | Five residential bays by four storeys. Recessed panes, varied blinds and curtains, weathered plaster, projecting balconies, awnings, railings, outdoor condenser fans, planter boxes and drain pipes. |
| Upper right | 24 × 24 m | Tiled gables and dirty concrete, roof access, water tanks, plumbing, skylights, ducts, vents and cooling equipment. |
| Lower left | 12 × 12 m | Asphalt without painted markings. Stone aggregate, worn binder, small rectangular repairs, seams and intermittent stress cracks. |
| Lower right | 10 × 10 m | Overhead crown of folded leaves with irregular clump edges and visible sky gaps. No trunk or floor. Black represents empty space. |

For keyed transparency, start with a threshold of 20/255 on the brightest sRGB channel, approximately 0.007 after conversion to linear colour. Check the key before any tint or night darkening. Avoid sampling the adjacent quadrants through coarse mip levels.

## Verification

Run these commands in the project root to verify the shipped pair without a GPU, Blender or credentials.

```powershell
python -m pip install Pillow
python verify47.py
```

The verifier compares the two generator hashes and both WebP hashes against `render47.json`, checks dimensions, the 300,000-byte mobile budget, the Kaggle CPU payload digest and receipt, mesh counts and quadrant contrast, and tests crown coverage, green dominance and black corners. A rebuilt image may vary with the renderer, driver or encoder. Compare regenerated files against the new receipt beside them.

## Rebuild

1. `surface47.py` generates plaster stains and chips, shaded clay tile courses, asphalt wear using warped Voronoi boundaries, and multiscale leaf pigment. It bakes ambient occlusion into colour. A second texture stores occlusion, height and roughness in its red, green and blue channels. The Cycles shaders use the green and blue channels for bump detail and roughness.
2. `cpu47.py` runs the existing `kaggle40.py` adapter in a dedicated process. It reuses a matching private job if available and otherwise submits a single new job. Run it only in a trusted environment with a free CPU allocation and an already configured Kaggle API credential supplied through the existing secret store. Keep credentials and temporary outputs outside version control.
3. `cycles47.py` constructs the 3D meshes, checks their tile bounds and UV orientation, then renders two independent sizes into the specified output directory.

Example rebuild from the project root in an isolated Python 3.11 environment with fresh output directories and an authorized credential already configured.

```powershell
python -m pip install kaggle==2.2.6 kagglesdk==0.1.40 Pillow==11.3.0
python -B cpu47.py
python verify47.py textures47
python -m pip install bpy==4.5.6 numpy
python cycles47.py textures47 rendered47 --samples 5 --threads 3
python verify47.py rendered47
```

For a small CPU preview, install PyTorch, Pillow, bpy 4.5.6 and NumPy in a separate test environment. The production verifier rejects a CPU preview unless you explicitly request preview validation.

```powershell
python -c "from surface47 import bake; bake('preview47', n=512, gpu=False)"
python verify47.py preview47 --preview
python cycles47.py preview47 trial47 --samples 3 --threads 3
python verify47.py trial47 --preview
```
