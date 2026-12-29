# Leh valley scenery

The Leh approach uses a separate permanent layer in `public/lehScene50.js`. Some streamed tiles at the bend have no mapped building footprints. The normal map guard reserves entire tiles, which previously left those areas bare. The valley layer checks physical footprints and the runway separately. The initial geometry stays in bounded batches throughout the flight, with the same collision surfaces and seeded layout across camera, weather and device settings.

## Where the geometry comes from

* [Google Research Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), June 2023. The [source raster](https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/38fdc_2023_06_30/tile_g9TQtGaDxUM.tif) provides estimated presence and height. We sample a 6.9 km window at 4 m spacing and fit oriented rectangles to connected groups of pixels. Estimated dimensions are bounded to local house sizes. Adjacent buildings can merge into one estimate, and the model may miss or misclassify structures.
* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via OpenFreeMap and the game's existing vector extracts. The bake rejects clashes with mapped roads, water, buildings, airfield infrastructure, steep slopes and earlier lots. Of 551 candidates, 308 passed the offline filters. Live reservations may suppress additional lots.
* The derived [building and planting data](public/lehLots50.js) are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). House records hold right and forward coordinates, width and depth in metres, estimated height in decimetres and rotation in degrees. Planting records hold right and forward coordinates and a canopy flag.
* The red-roofed courtyard, hillside hamlets that flank the turn, connecting tracks, stone terrace edges, poplar rows, trees and individual facades are art direction. The hillside hamlets are counted separately from homes inferred from the raster. Whitewashed walls, stone bases, timber lintels, stepped flat roofs and planted windbreaks draw on [regional building traditions](https://www.vernacular-architecture.in/regions/himalayas/). The red roof marks the fictional turn in the game. Its location is illustrative. Never use this scenery or route for navigation.

## Dry valley floor

The fan uses the existing 10 m [Leh mosaic](public/approach46-IXL.webp) with its [source register](public/approach46.json). Contains modified Copernicus Sentinel data 2026. The paint pass traces branching lines down the registered terrain elevation field, beginning at illustrative points around the mouths of ravines. It stops when the next point would climb or leave dry ground. The main channels, tributaries, sediment and bank highlights are visual approximations of dry washes. They introduce no water, new collision surfaces or new terrain texture sampler. The gravel overlay reuses the game’s existing detail material. If the mosaic is unavailable, the same pass falls back to the land-cover colors. Painted compounds and lanes use a later pass.

## Rebuild the optional data layer

The complete game ships the generated file. No additional service is needed during play. To reproduce the dataset from the project root, use Node 22+ and Python with a working rasterio installation. Keep the scratch directory outside the public tree.

```powershell
python -m pip install numpy scipy s2sphere rasterio
python lehSites50.py "$env:TEMP\FinalArcLeh"
node lehSites50.mjs "$env:TEMP\FinalArcLeh"
node --test --test-concurrency=1 lehScene50-test.js leh50-test.js
```

The first command that reads imagery needs internet access. Delete the scratch copy of `LEH.npz` before repeating that download. The Node step uses the local game vectors and terrain only. Verify the registered IXL frame and regenerate if the airport survey or map tile coverage changes.
