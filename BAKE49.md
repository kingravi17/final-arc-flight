# Final Arc ground materials 49.1

## What shipped in the atlas

Each quadrant is a separately rendered periodic surface. The 2048² sRGB WebP weighs 972,424 bytes and the 1024² alternative weighs 265,778 bytes. Select one for each device. Their dimensions refer to the full atlas. A single material has 1024² or 512² samples.

| Image quadrant | Material | Suggested physical coverage per repeat | Linear luminance mean ± SD at 2048² |
| --- | --- | --- | --- |
| Upper left | Transversely grooved asphalt, binder repairs and rubber | 16 m | 0.07166 ± 0.02276 |
| Upper right | Concrete, cut joints and aggregate pits | 20 m | 0.26173 ± 0.06792 |
| Lower left | Fractured mountain rock with folded strata and talus | 120 m | 0.16652 ± 0.07763 |
| Lower right | Dry grass tufts, loam and low scrub | 50 m | 0.18129 ± 0.07189 |

Coordinates above use image order. With vertical texture flipping, the upper row samples at V above 0.5. Wrap within the chosen quadrant. Leave a filtering margin and protect derivatives across UV wraps to prevent neighbouring colours from bleeding into the sample. The textures supply local relief and pigment. Cast shadows and changes in sun angle, moisture and reflections belong to the gameplay renderer. These are original procedural surfaces. They do not establish geographic accuracy or contain aerial photographs.

## Provenance

The bake reused the original [Kaggle Tesla T4 job](https://github.com/kingravi17/final-arc-flight/actions/runs/52462336667) from material generation 47.1 and its [verified retrieval](https://github.com/kingravi17/final-arc-flight/actions/runs/52472026436). No new GPU run was needed. The input receipt must match the source section of [render48.json](render48.json). The script also verifies the SHA-256 digests of [surface47.py](surface47.py), fields47.webp and relief47.webp before reading the textures. The asphalt, lime render and foliage quadrants contribute pigmentation, micro-occlusion, roughness and height. The rock uses the asphalt's mineral grain with new folded beds and fracture networks.

[bake49.py](bake49.py) builds an independent, overscanned periodic mesh for each material. The four surfaces total 113,300 quads. Blender 4.5.6 LTS rendered them locally with Cycles on two CPU threads using five samples per pixel, Principled BSDF, bump, displaced geometry and warm directional light with a cooler fill. The lower resolution is filtered independently per material with wrapped source borders. [render49.json](render49.json) records the input and output hashes, render configuration, mesh counts and timings. Final bake time including preparation and encoding was 28.94 seconds.

## Rebuild and verify

The asset check works without Blender or the private source files. Run from the repository root with Python, NumPy and Pillow.

```powershell
python -B verify49.py
```

For a full rebuild, use Python 3.11 with bpy 4.5.6, Pillow 13.0.0 and NumPy 1.26.4. Point the input directory at the archived Kaggle outputs including receipt47.json. Keep the stage outside the published game. This example uses PowerShell.

```powershell
$inputs = 'D:\art\gpu47'
$stage = 'D:\art\stage49'
python -B bake49.py $inputs $stage
python -B verify49.py --stage $stage --inputs $inputs
```

The verifier checks source and output hashes, shader bake parameters, image format, dimensions, payload limits, colour order, clipping, both wrap axes of each material and the correspondence between resolutions. At release, mean absolute brightness changes across repeat boundaries measured 0.92–1.19 times the ordinary adjacent-pixel difference. This checks the source textures. Texture filtering, frame time and mobile performance require separate checks in the game.
