# Final Arc facade materials · V33.16

The [build run](https://github.com/kingravi17/final-arc-flight/actions/runs/52669095626) sent [surface52.py](surface52.py) to a private Kaggle session. The Tesla T4 produced the source textures and rendered their relief in Blender 4.5.6 Cycles CUDA. The job recorded 53.58 seconds of processing. The only download in the Kaggle script was a checksum-pinned Blender build. Source inputs came from procedural geometry and noise, with seed 520711. No player, location or credential data is embedded in the sheets.

## What the materials represent

A single draw can sample a full building surface from a quadrant. Each wall sample covers six bays by four levels over a nominal 18 × 13.6 metres. Window centres follow the midpoint of each bay and level. Roof samples cover 18 × 18 metres. Sources use image order and sRGB encoding. For a vertically flipped WebGL upload the first two panels are above V 0.5.

| Quadrant | Material | Details |
|---|---|---|
| Upper left | Commercial glass | Dark floor edges, alternating vertical caps, horizontal rails, partly lowered blinds, curtain folds, pane tint and light deposits |
| Upper right | Residential | Recessed openings, warm cement, aged lintels, sill runoff, ventilated metal boxes, glazing and frames |
| Lower left | Precast | Exposed structural piers and joints, form ties, tinted clerestory windows, metal grilles and streaked mineral surfaces |
| Lower right | Roof | Oxidized standing seams, overlapping sheets, service routes, drains, pipes, raised equipment, fan grilles and flashing |

These reusable materials describe surfaces. They cannot establish the footprint, elevation, building type or actual appearance of a particular real property. Runtime placement, scale, tint, variation, real-time shadows, changing window reflections and the underlying map determine the final appearance.

## Rendering and delivery

The GPU creates separate 4096² pigment and material sheets. The latter carries height, roughness and metalness. Blender uses a displaced 816 × 816 grid with 665,856 faces, the same height field for fine bump and a Principled BSDF under two directional sources. Each panel extends 64 pixels on all four sides to receive shadows from its own periodic neighbours. Cycles renders at 4352² with six samples per pixel. Removing those margins gives four native 2048² panels in a 4096² sheet.

[facade52.py](facade52.py) combines the light response and pigment, adjusts exposure in linear light with a soft shoulder and filters each panel independently. Per-resolution edge blending limits seams without importing colour from the next quadrant. The unpacked reference sheets can remain outside the game. The browser needs just one WebP tier.

| Delivered atlas | Dimensions | Bytes | Mean linear luminance, upper left to lower right |
|---|---:|---:|---|
| `facade52-1.webp` | 1024 × 1024 | 180,258 | 0.204588, 0.340401, 0.277156, 0.235355 |
| `facade52.webp` | 2048 × 2048 | 653,318 | 0.205108, 0.340495, 0.277252, 0.235588 |
| `facade52-4.webp` | 4096 × 4096 | 2,410,934 | 0.205298, 0.340524, 0.277365, 0.235704 |

The checks cover source and program hashes, decoded resolution, seam variation, exposure, clipping, adjacent-tier content and byte budgets. The wrap test divides the mean edge jump by mean neighbouring variation, with a floor of one 8-bit code step. Measured wrap ratios ranged from 0.17 to 0.81. The [receipt](render52.json) records the generator and packer hashes, output quality, source device and Blender settings.

## Local verification

With Python, Pillow and NumPy installed, run the first command from this repository to check the shipped assets. To rerun the remaining commands, place `facadepaint52.webp`, `facadedata52.webp`, `facadelit52.webp` and `receipt52.json` from the original `surfaces52` artifact together in the source folder. Use a separate nonpublic staging directory.

```powershell
python -B facade52.py
$inputs = 'D:\art\facades52'
$stage = 'D:\art\stage52'
python -B facade52.py --bake $inputs --stage $stage
python -B facade52.py --inputs $inputs --stage $stage
```

The [isolated launcher](bake52.py) can retrieve the matching private session again when run by the repository owner in a trusted runner with its encrypted Kaggle secret. It pins the original session version and only handles named texture files. The packer runs separately without the credential. Device frame rate still requires measurement in the running game.
