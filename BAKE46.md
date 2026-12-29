# Final Arc texture atlas 46

## Credits and scope

The Final Arc project created these materials, building details and tree crowns procedurally. No photographs, scraped textures, commercial assets, third-party meshes or map geometry enter this bake. The stone, glazing, apartment balconies, vegetation and rooftop equipment represent common architectural and landscape features. They do not establish the actual finish, height or roof equipment of any particular mapped building. The glass sky gradient and local shadows are baked into the atlas. Movement, weather lighting and world geometry belong to the game renderer.

The production source generator ran in a private Kaggle session on an NVIDIA Tesla T4. The [bounded material job](https://github.com/kingravi17/final-arc-flight/actions/runs/52449035341) used the existing authenticated Kaggle adapter with GPU enabled and notebook internet disabled. The Cycles pass then ran separately in Blender 4.5.6 LTS on a local CPU with three render threads. Only the two WebP files in `public` are runtime assets.

## Atlas layout

Both atlases are sRGB. The origin in this table is the top left of the image. Use the corresponding vertical flip when mapping from bottom-left UVs. Inset tile coordinates slightly to prevent bleed into the next quadrant at the edges.

| Tile | Nominal footprint | Geometry and materials |
| --- | --- | --- |
| Upper left | 21.6 × 16 m | Six commercial bays and four storeys. Each bay has three panes, reveals, mullions, limestone piers and bands of louvres. |
| Upper right | 19.2 × 12.8 m | Six apartment bays and four storeys. Recessed glazing, projecting balcony slabs, balustrades, blinds and planter boxes. |
| Lower left | 48 × 48 m | Overhead view of eroded ground with scrub, individual tufts and multi-lobed tree crowns. |
| Lower right | 24 × 24 m | Overhead mechanical roof with skylights, vents, cooling fans, photovoltaic panels and conduits. |

## Verification

The checked-in `render46.json` records the generator and renderer hashes, kernel version, GPU identity, material hashes, render samples, mesh face counts, WebP sizes, encoding quality and checksums. Verify both game atlases from the project root without credentials, GPU access or Blender.

```powershell
python -m pip install Pillow
python verify46.py
```

The verifier checks the two published image hashes and dimensions, checks all eight tiles for contrast, checks for duplicate quadrants, and enforces a 300,000-byte mobile cap. It also verifies that the Python shading and geometry sources match the receipt. A rebuilt image can differ by render environment or encoder. Verify a rebuild against the receipt produced alongside it.

## Rebuild

1. `surface46.py` creates 4096 × 4096 colour and material atlases using PyTorch, including a periodic moisture and sediment pass, procedural grass blades, stained and pitted stone, glazing and weathered membrane seams. The second file packs occlusion, relief and roughness into red, green and blue. The material colour includes ambient occlusion. Blender uses the relief as a bump input and the roughness to shade the surface.
2. `bake46.py` reuses the project’s `kaggle40.py` client in a separate process. It looks for a matching private job and reuses its results if available. Otherwise it submits a single GPU job under the authenticated account. Run it only in a trusted free GPU environment with a valid Kaggle credential supplied through the existing secret store. It needs no user or flight data. Keep outputs and environment files outside version control.
3. `cycles46.py` builds four meshes, applies the generated material fields and renders two independent orthographic views with Open Image Denoise. It writes into the requested output directory and never edits game assets in place.

Example rebuild in an isolated Python 3.11 environment, starting in the project root with fresh output directories and an already configured Kaggle API credential.

```powershell
python -m pip install kaggle==2.2.6 kagglesdk==0.1.40 Pillow==11.3.0
python -B bake46.py
python verify46.py textures46
python -m pip install bpy==4.5.6 numpy
python cycles46.py textures46 rendered --samples 5 --threads 3
python verify46.py rendered
```

For a local material preview, install PyTorch in a test environment and run the following commands. This preview uses CPU-generated inputs and bypasses the production GPU requirement only when `--preview` is given explicitly.

```powershell
python -c "from surface46 import bake; bake('preview46', n=512, gpu=False)"
python verify46.py preview46 --preview
python cycles46.py preview46 test46 --samples 3 --threads 3
python verify46.py test46 --preview
```
