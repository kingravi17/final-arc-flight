# V33.17.0 · Trees, ground cover and weathered masonry

[GPU bake](https://github.com/kingravi17/final-arc-flight/actions/runs/52688016485) · [Material generator](surface53.py) · [Packer](nature53.py) · [Provenance](render53.json)

This sheet contains four periodic surfaces. The rows below follow the file’s top-to-bottom order. A flipped WebGL upload puts the top row in the upper half of texture space. Use the quadrant offset with the wrapped local UVs, then halve both coordinates. Clamp the sampling margin to the selected mip level so neighbouring quadrants cannot bleed across the edge.

| Surface | Offset after vertical flip | Linear Rec. 709 luminance target | Construction |
| --- | --- | ---: | --- |
| Deciduous canopy | (0,1) | 0.067 | Overlapping leaf blades with lobes and midribs, branch forks in shaded gaps, changes in leaf angle and cluster size |
| Conifer canopy | (1,1) | 0.049 | Narrow needles in eight layers, darker hollows and warmer tips |
| Field | (0,0) | 0.125 | Exposed earth, blades of grass, pebbles, tufts, wind combing and scrub |
| Masonry | (1,0) | 0.252 | Staggered bricks, mortar, lime wash, mineral deposits, pitting and damp streaks |

Kaggle ran a private GPU job on a Tesla T4. The generator creates separate pigment and material maps on the GPU. The three material channels hold height, roughness and metalness. Blender 4.5.6 Cycles uses a displaced 816 × 816 grid with 665,856 quads and the original height map for smaller bumps. Two directional lights reveal the relief. Each panel has 64 pixels of wrapped overscan on every side to preserve periodic shadows. Cropping the 4352 × 4352 CUDA render at six samples per pixel gives four 2048 × 2048 tiles.

The packer blends 62% of the Cycles render with 38% of the original pigment, adjusts for surface roughness and recessed areas, then calibrates exposure in linear light. It filters each tile separately with wrapped edges before encoding each WebP file. The bake is a material reference. Time, visibility, placement and dynamic shadowing come from the scene. These surfaces are illustrative and cannot establish the appearance or species of trees at any particular airport.

| File | Dimensions | Bytes | WebP quality |
| --- | --- | ---: | ---: |
| [nature53-4.webp](public/nature53-4.webp) | 4096 × 4096 | 3,148,546 | 87 |
| [nature53.webp](public/nature53.webp) | 2048 × 2048 | 924,844 | 87 |
| [nature53-1.webp](public/nature53-1.webp) | 1024 × 1024 | 219,218 | 84 |

## Reproducibility

The GPU job uses the [isolated launcher](bake53.py). Its private session must match the exact source and account. Only the material script goes to the renderer. The workflow reads back three named texture files and a receipt with the session version and file hashes. The Blender download is checked against the SHA-256 digest in the generator. The launcher's Kaggle credential stays in the trusted Actions runner. Packing and verification do not require this credential.

Use Python with Pillow and NumPy to run the first command from the checkout. To reproduce packing, first place the source artifact’s three WebP images and receipt53.json in a private source folder. The second and third commands use separate source and staging folders.

```powershell
python -B nature53.py
python -B nature53.py --bake D:\art\surfaces53 --stage D:\art\packed53
python -B nature53.py --inputs D:\art\surfaces53 --stage D:\art\packed53
```

The checks cover generator and packer hashes, source receipt, file hashes, decoded dimensions, mean luminance, edge discontinuities, clipping, cross-tier image similarity and byte budgets. GPU bake time does not measure gameplay FPS.
