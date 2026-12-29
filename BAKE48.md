# Final Arc distant district atlas 48

## Provenance

The [original private material job](https://github.com/kingravi17/final-arc-flight/actions/runs/52462336667) was still queued when the first GitHub monitor reached its deadline. A later [read-only retrieval](https://github.com/kingravi17/final-arc-flight/actions/runs/52472026436) authenticated the original source and version 1, confirmed Kaggle's COMPLETE status and downloaded its two WebPs. No new notebook or GPU job was submitted. The returned receipt records a Tesla T4 and 7.81 seconds inside the generator. That figure excludes queueing, transfers and the local Cycles render.

`surface47.py` generates original plaster, clay tile, asphalt and foliage fields. Each of the two 4096 × 4096 maps contains four 2048 × 2048 regions. Colour includes baked ambient occlusion. The companion material channels contain occlusion, height and roughness. Blender uses height for bump shading and the blue channel for specular roughness. The previously released close-up textures used a separate CPU bake. They are unchanged.

`cycles48.py` constructs four new 3D neighbourhoods for a straight-down orthographic render. It includes sloped roofs, water tanks, plant rooms, tree crowns, roof ventilation, parked vehicles, loading aprons, streets and shadow-casting geometry. The final asset was rendered locally in Blender 4.5.6 LTS using Cycles with two CPU threads and nine samples. The four meshes total 75,625 faces. The lighting and local shadows in the texture are static.

Final Arc created all model geometry and materials for these tiles procedurally. No photographic or third-party map imagery is embedded. The neighbourhoods are designed as distant visual fill. The arrangement of specific houses, equipment and trees is illustrative and should not be treated as survey or location evidence.

## Runtime layout

Only `public/distance48.webp` ships as a game texture. The file measures 1024 × 1024 pixels and 262,254 bytes. The GPU source images and Blender geometry stay out of the game payload. One decoded RGBA8 image of this size occupies 4 MiB before mipmaps. Physical-device frame rate depends on the host renderer.

Tile coordinates below start at the upper left of the stored image and increase downwards. Each 512 × 512 quadrant has its own normalized coordinates from zero to one. The roof crops are listed as left, top, right, bottom relative to their quadrant. Invert the vertical coordinate for a bottom-up reader as appropriate. Inset samples to limit bleed from neighbouring tiles.

| Position | Width and height | Contents | Suggested roof crop |
| --- | --- | --- | --- |
| Upper left | 96 m | Dense residential roofs, terraces, solar panels and water tanks | 0.36, 0.39, 0.64, 0.61 |
| Upper left | 96 m | Alternate clay tile detail | 0.06, 0.065, 0.268, 0.24 |
| Upper right | 112 m | Office plant, atria, shaded courtyards and a planted roof | 0.345, 0.375, 0.655, 0.625 |
| Lower left | 144 m | Industrial sheds, skylights, freight yards and access roads | 0.29, 0.335, 0.71, 0.665 |
| Lower right | 72 m | Broadleaf groups and shaded grassy clearings | Whole quadrant |

## Verify and reproduce

From the project root, verify the game asset, procedural source hashes, GPU receipt, geometry, image budget, four quadrants, eight road junctions and four roof crops. Only Pillow is needed for this check.

```powershell
python -m pip install Pillow
python -B verify48.py
```

For a fresh rebuild, use an isolated Python 3.11 environment with an existing authorized Kaggle API credential supplied by a trusted secret store. Use fresh output directories. `retrieve48.py` is restricted to the exact original private source and kernel version 1. It cannot submit a job. If Kaggle no longer retains those outputs, use an archived verified copy of the same three files. Treat any changed source hashes as a separate bake.

```powershell
python -m pip install kaggle==2.2.6 kagglesdk==0.1.40 Pillow==11.3.0
python -B retrieve48.py
if (!(Test-Path 'textures47/receipt47.json')) { throw 'Original outputs unavailable' }
python -B verify47.py textures47
python -m pip install bpy==4.5.6 numpy
python -B cycles48.py textures47 rendered48 --samples 9 --threads 2
python -B verify48.py rendered48 textures47
```

The hardware, renderer build and WebP encoder may change the output hash. A new render writes its own `render48.json` in the requested output directory. Keep credentials, working material maps and raw job logs outside the repository.

