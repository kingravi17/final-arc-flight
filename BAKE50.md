# Final Arc terrain and scenery materials · V33.14.1

## Source and scope

**GPU source.** Kaggle kernel version 1 generated these material fields on a Tesla T4 in 43.78 seconds of reported processing time. Blender 4.5.6 Cycles CUDA on Kaggle rendered the rock shadow pass at 1536 × 1536 using 154,449 vertices. The separate local Blender 4.5.6 LTS Cycles bakes rendered 311,888 faces at 1024² per panel and 311,888 at 2048² per panel. Both runs used two CPU threads, seven surfaces and six samples per pixel. The UHD pair contains native 2048² render panels. The regular sheets use the separate 1024² render and the 512² phone panels are filtered from it.

The inputs are three independent 4096 × 4096 WebP files produced by [surface50.py](surface50.py) using a fixed generator seed of 501238. Every source image hash differs from the separately tested CPU preview. No preview image or older job contributes pixels to these sheets. Separate runtime data supplies the terrain shape, satellite colour and building outlines. The procedural materials describe surface detail and do not establish the position of any building or flight landmark.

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
| 4096² | 3,261,812 | 3,645,944 | 6,907,756 | 2.95 / 3.00 / 4.81 |
| 2048² | 985,256 | 1,212,318 | 2,197,574 | 6.00 / 5.25 / 8.08 |
| 1024² | 266,516 | 312,666 | 579,182 | 8.98 / 7.72 / 12.06 |

The error is the mean absolute difference from each box-filtered reference channel on a 0–255 scale. The ratio of mean variation at wrap boundaries to mean adjacent-pixel variation ranged from 0.70 to 1.73. Each colour panel was measured after WebP decoding and conversion to linear Rec. 709 luminance.

| Surface | 4096² atlas mean | 2048² atlas mean | 1024² atlas mean |
|---|---:|---:|---:|
| asphalt | 0.07137 | 0.07203 | 0.07166 |
| concrete | 0.26284 | 0.26259 | 0.26246 |
| scree | 0.16674 | 0.16666 | 0.16568 |
| scrub | 0.18157 | 0.18159 | 0.18113 |
| limewash | 0.45157 | 0.45202 | 0.45140 |
| metal | 0.10803 | 0.10800 | 0.10672 |
| canopy | 0.12639 | 0.12644 | 0.12290 |

## Reproduce and check

The [base receipt](render50.json) and [UHD receipt](render50-4.json) record the source and output hashes, Cycles configuration, polygon counts and output sizes. Use Python 3.11, NumPy 1.26.4, Pillow 13.0.0 and bpy 4.5.6. Only the render command needs bpy. From the repository root, use the verified input folder containing the three source WebPs and `receipt50.json`. Keep the stage outside the web root.

```powershell
$inputs = 'D:\art\job50'
$stage = 'D:\art\stage50'
python -B cycles50.py $inputs $stage
python -B verify50.py --stage $stage --inputs $inputs
python -B cycles50.py $inputs $stage --uhd
python -B verify50.py --stage $stage --inputs $inputs --all
python -B verify50.py --all
```

The first four commands render and verify a staging folder. The last command checks the files installed in the repository. With `--all`, the verifier also compares each native panel to its counterpart and rejects mixed source jobs. The verifier checks the receipts, input hashes when supplied, face counts, colour channels, repeat boundaries, clipping, byte budgets and continuity across resolutions. Supplying the source folder also remeasures the packed-water error against the original filtered channels. `--preview` selects a CPU source explicitly, and its receipt remains marked as a preview. Rendering the mobile sheets does not establish mobile performance. That requires a separate flight test.
