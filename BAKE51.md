# Aircraft materials for Final Arc V33.15.0

The [isolated workflow](https://github.com/kingravi17/final-arc-flight/actions/runs/52658855917) produced the three original 4096 × 4096 intermediate images for this release. The job ran the new [surface generator](surface51.py) on a Kaggle Tesla T4 with seed 510411. It recorded 49.46 seconds of processing time. The runner sent procedural source code to a private session. The session received no gameplay data, user files or existing art assets.

## What the bake contains

The generator paints periodic pigment, height, roughness and metalness fields. A separate Blender 4.5.6 process loads those fields on a 512 × 512 quad mesh, displaces vertices using the height field and adds finer relief in the shader. It uses principled materials and warm and cool directional sources. Cycles renders the sheet on CUDA at 4096 × 4096 with six samples per pixel. The [packer](alloy51.py) combines this light response with pigment and small-scale recesses before adjusting the linear exposure and encoding WebP files. The GPU generates the source material. The flight renderer remains responsible for the shape and changing reflections of each aircraft.

Use the following image quadrants. A flipped WebGL upload places the two upper panels in V above 0.5. Keep texture coordinates inside the selected panel and include a margin for mipmaps. The colour panels are encoded in sRGB.

| Position | Surface | Details | Target mean linear luminance |
|---|---|---|---:|
| Upper left | Painted alloy | Flush rivets, inspection panel, paint batches and runoff | 0.720 |
| Upper right | Brushed steel | Horizontal grain, oxide tint and grooves | 0.208 |
| Lower left | Tire | Tread parallel to U, shoulder cuts and brake dust | 0.029 |
| Lower right | Bare aluminium | Bright rolled grain and recessed seams | 0.355 |

| Output | Dimensions | Bytes | Mean linear luminance by quadrant |
|---|---:|---:|---|
| `alloy51-1.webp` | 1024 × 1024 | 137,002 | 0.7205, 0.2070, 0.0292, 0.3548 |
| `alloy51.webp` | 2048 × 2048 | 498,358 | 0.7206, 0.2078, 0.0291, 0.3553 |
| `alloy51-4.webp` | 4096 × 4096 | 2,805,100 | 0.7205, 0.2087, 0.0291, 0.3555 |

Each native quadrant is 2048 × 2048. Lower tiers are downsampled separately, with wrapping at the panel boundaries. At each resolution the first and last five rows and columns blend into their counterparts. For the installed files, mean variation at a wrap boundary relative to neighbouring samples ranged from 0.15 to 1.16. The comparison uses a one-code-value minimum for 8-bit near-flat regions.

## Reproduce and verify

The [render receipt](render51.json) contains SHA-256 checksums for the three inputs and all output files. To check the installed assets, run the first command below in the repository root using Python 3.11+ with Pillow and NumPy. The remaining commands require the original three WebPs and their `receipt51.json` from the pinned job. Keep temporary files outside the public site.

```powershell
python -B alloy51.py
$inputs = 'D:\art\aircraft51'
$stage = 'D:\art\pack51'
python -B alloy51.py --bake $inputs --stage $stage
python -B alloy51.py --inputs $inputs --stage $stage
```

The [Kaggle launcher](bake51.py) uses the existing Kaggle client in an isolated runner. It requires the repository's encrypted credential. It verifies the private session, pins the kernel version, and downloads only the named material outputs. A repeat run looks up that session first. The original Blender download is verified against its pinned SHA-256 hash. The public game requires no Kaggle credentials or connection.

The checks cover provenance, output budgets, measured brightness and detail, edge continuity and the same material layout at each resolution. They do not measure device frame rates.
