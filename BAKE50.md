# Final Arc terrain and scenery materials · V33.14

## Source and scope

**CPU preview.** The source fields came from a fresh hosted CPU run of the V50.1 generator. The receipt identifies this preview with `gpu: false`. A GPU render must pass validation separately before being credited. The local Blender 4.5.6 LTS Cycles bakes rendered 311,888 faces at 1024² per panel and 311,888 at 2048² per panel. Both runs used two CPU threads, seven surfaces and six samples per pixel. The UHD pair contains native 2048² render panels. The regular sheets use the separate 1024² render and the 512² phone panels are filtered from it.

The inputs are three independent 4096 × 4096 WebP files produced by [surface50.py](surface50.py) using a fixed generator seed of 501238. Only the new job's files contribute pixels to this bake. Existing game code still supplies the local terrain geometry, satellite colour and building outlines. The procedural materials describe surface detail and do not establish the position of any building or flight landmark.

* `fields50.webp` supplies mineral plaster, tile pigment, binder and aggregate, and deciduous canopy pigment.
* `relief50.webp` carries occlusion, height and roughness for the same four materials.
* `basin50.webp` supplies high-altitude rock, concrete, semiarid soil and the water field. Fifty-eight directional wave trains create the cap mask in R and signed slopes in G and B.

[cycles50.py](cycles50.py) creates a fresh set of displaced, periodic meshes. Extra geometry outside the orthographic camera catches repeat-edge shadows. The rock uses creases and small fracture networks, while the road surface combines pitched drainage grooves with rough granular material and worn tracks. The wall carries irregular brush marks and fine fissures. The roof uses lapped steel sheets, oxidised seams and capped fasteners. The canopy includes 13,700 folded leaves and extra copies at the borders. Cycles computes local shading, with a warm directional source and a cool fill. Diffuse materials are normalized in linear light to control glare. The game's daylight, weather and camera still control the dynamic lighting.

## Atlas layout

The table uses image order. With WebGL texture flipping enabled, the top row sits at V above 0.5. Use a half-texel margin or a mip-aware inset on every quadrant. The water panel requires raw RGB. Sampling through an sRGB texture must compensate for the colour transform before converting G and B to signed slopes. The water field bypasses the Cycles light rig and pigment transfer, and the 2K and mobile sheets use separate box filters on the original full-resolution source quadrant. The 4K sheet keeps the native 2048 × 2048 wave field. Its first row and first column repeat the opposite edge to suppress source WebP colour bleed at the internal quadrant boundary. Lossy WebP compression introduces small numerical differences in the packed channels.

| Sheet | Upper left | Upper right | Lower left | Lower right |
|---|---|---|---|---|
| `land50` | Runway asphalt | Concrete slabs | Fractured scree | Soil and scrub |
| `life50` | Lime plaster | Red corrugated steel | Deciduous canopy | Wave field |

## Measured outputs

| Sheet dimensions | Land bytes | Life bytes | Both files in bytes | Wave error R / G / B |
|---|---:|---:|---:|---:|
| 4096² | 3,189,982 | 3,653,214 | 6,843,196 | 2.94 / 2.97 / 4.84 |
| 2048² | 975,450 | 1,214,812 | 2,190,262 | 6.03 / 5.29 / 8.21 |
| 1024² | 262,844 | 312,828 | 575,672 | 9.00 / 7.70 / 12.08 |

The error is the mean absolute difference from each box-filtered reference channel on a 0–255 scale. The ratio of mean variation at wrap boundaries to mean adjacent-pixel variation ranged from 0.72 to 1.72. Each colour panel was measured after WebP decoding and conversion to linear Rec. 709 luminance.

| Surface | 4096² atlas mean | 2048² atlas mean | 1024² atlas mean |
|---|---:|---:|---:|
| asphalt | 0.07218 | 0.07197 | 0.07161 |
| concrete | 0.26254 | 0.26208 | 0.26196 |
| scree | 0.16677 | 0.16683 | 0.16597 |
| scrub | 0.18156 | 0.18156 | 0.18114 |
| limewash | 0.45061 | 0.44966 | 0.44914 |
| metal | 0.10800 | 0.10798 | 0.10668 |
| canopy | 0.12641 | 0.12641 | 0.12303 |

## Reproduce and check

The [base receipt](render50.json) and [UHD receipt](render50-4.json) record the source and output hashes, Cycles configuration, polygon counts and output sizes. Use Python 3.11, NumPy 1.26.4, Pillow 13.0.0 and bpy 4.5.6. Only the render command needs bpy. From the repository root, use the verified input folder containing the three source WebPs and `receipt50.json`. Keep the stage outside the web root.

```powershell
$inputs = 'D:\art\job50'
$stage = 'D:\art\stage50'
python -B cycles50.py $inputs $stage --preview
python -B verify50.py --stage $stage --inputs $inputs --preview
python -B cycles50.py $inputs $stage --uhd --preview
python -B verify50.py --stage $stage --inputs $inputs --all --preview
python -B verify50.py --all --preview
```

The first four commands render and verify a staging folder. The last command checks the files installed in the repository. With `--all`, the verifier also compares each native panel to its counterpart and rejects mixed source jobs. The verifier checks the receipts, input hashes when supplied, face counts, colour channels, repeat boundaries, clipping, byte budgets and continuity across resolutions. Supplying the source folder also remeasures the packed-water error against the original filtered channels. `--preview` selects a CPU source explicitly, and its receipt remains marked as a preview. Rendering the mobile sheets does not establish mobile performance. That requires a separate flight test.
