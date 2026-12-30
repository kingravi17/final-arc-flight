# Leh valley surface materials

[Fresh GPU job](https://github.com/kingravi17/final-arc-flight/actions/runs/52712135208) · [Generator](surface54.py) · [Kaggle launcher](bake54.py) · [Packer](ladakh54.py) · [Receipt](render54.json)

The Leh material sheet supplies fine variation as the aircraft descends. One RGB texture carries four repeating terrain finishes. The patterns and colours are illustrative. They contain no geographic coordinates and cannot establish the location of a road, building, mountain or flight path.

| Image quadrant | Offset after vertical flip | Linear luminance target | Content |
| --- | --- | ---: | --- |
| Upper left | (0,1) | 0.205 | Fractured cliff faces with dipping beds, pale veins and rusty iron stains |
| Upper right | (1,1) | 0.225 | Loose angular scree with rubble at three scales and pockets of silt |
| Lower left | (0,0) | 0.255 | An alluvial fan with shallow branching channels, gravel, sandbars and fine grains |
| Lower right | (1,0) | 0.130 | Irrigated terraces with furrows, barley, exposed soil and dry stems |

## How the materials were made

The private Kaggle job ran on a Tesla T4. PyTorch generated the pigment, height and roughness fields from periodic noise and Voronoi cells with varying slopes. Each quadrant has 64 pixels of repeated overscan on every side. Blender 4.5.6 Cycles displaced a grid of 665,856 quads and applied finer bumps from the same relief. Two angled lights on the orthographic stage reveal the edges of fractured stone. The 4352 × 4352 CUDA render used six samples per pixel. Removing overscan yielded four 2048 × 2048 panels.

The packer blends 68% of the Cycles render and 32% of the original colour. It balances roughness, darkens small recesses and calibrates mean luminance in linear light. It then resizes each panel independently, matching edges before WebP encoding. In the game, wrap texture coordinates inside each quadrant and avoid sampling adjacent materials at mip boundaries.

| Texture | Dimensions | Bytes | WebP quality |
| --- | --- | ---: | ---: |
| [ladakh54-4.webp](public/ladakh54-4.webp) | 4096 × 4096 | 3,597,888 | 84 |
| [ladakh54.webp](public/ladakh54.webp) | 2048 × 2048 | 801,590 | 78 |
| [ladakh54-1.webp](public/ladakh54-1.webp) | 1024 × 1024 | 206,168 | 72 |

## Validation

The [launcher](bake54.py) checks the private session, source, version, receipt, file hashes, image dimensions and decoder results. The runner’s credential stays outside the renderer. Only the standalone Python generator is submitted. Blender downloads from its official distribution host with a pinned SHA-256 digest. The receipt records the 55.7 seconds spent generating and rendering material files separately from the queue. Neither figure predicts frame rate.

From the checkout, use Python 3.11 or later with Pillow and NumPy. The first command checks the three shipped files against their receipt. To repeat the packing step, extract the four source artifact files into a separate directory. The second command repacks them and performs all checks. The third command verifies the staged files again, including the original source hashes.

```powershell
python -B ladakh54.py
python -B ladakh54.py --bake D:\art\source54 --stage D:\art\staged54
python -B ladakh54.py --inputs D:\art\source54 --stage D:\art\staged54
```

Tests cover hashes, dimensions, luminance, clipping, seams, cross-resolution correlation, GPU receipt, renderer settings and transfer budgets. The production check rejects CPU previews.
