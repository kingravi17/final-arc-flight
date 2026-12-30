# Leh valley scenery

The Leh approach uses a separate permanent layer in `public/lehScene50.js`. Some streamed tiles at the bend have no mapped building footprints. The normal map guard reserves entire tiles, which previously left those areas bare. The valley layer checks physical footprints and the runway separately. The initial geometry stays in bounded batches throughout the flight, with the same collision surfaces and seeded layout across camera, weather and device settings.

## Where the geometry comes from

* [Google Research Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), June 2023. The [source raster](https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/38fdc_2023_06_30/tile_g9TQtGaDxUM.tif) provides estimated presence and height. We sample a 6.9 km window at 4 m spacing and fit oriented rectangles to connected groups of pixels. Estimated dimensions are bounded to local house sizes. Adjacent buildings can merge into one estimate, and the model may miss or misclassify structures.
* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via OpenFreeMap and the game's existing vector extracts. The bake rejects clashes with mapped roads, water, buildings, airfield infrastructure, steep slopes and earlier lots. Of 551 candidates, 308 passed the offline filters. Live reservations may suppress additional lots.
* The derived [building and planting data](public/lehLots50.js) are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). House records hold right and forward coordinates, width and depth in metres, estimated height in decimetres and rotation in degrees. Planting records hold right and forward coordinates and a canopy flag.
* The red-roofed courtyard, hillside hamlets that flank the turn, connecting tracks, stone terrace edges, extra poplar rows and individual facades are illustrative. The hillside hamlets are counted separately from homes inferred from the raster. Tapered earth walls, stone bases, timber lintels and stepped flat roofs draw on [regional building traditions](https://www.iglehm.ch/application/files/6915/4256/9668/lehm2004_b_herdick-indien.pdf#page=2). The red roof marks the fictional turn in the game. Its location is illustrative. Never use this scenery or route for navigation.

## Valley canopy and survey mode

Version 2 High Resolution Canopy Height Maps by WRI and Meta, 2026, [AWS Open Data](https://registry.opendata.aws/dataforgood-fb-forestsv2/), accessed 30 December 2026. Source imagery for CHM © 2016 [Vantor](https://vantor.com/). The original height data are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We cropped tile `1231033100` around the Leh valley and resampled it to 4 m cells over 8.192 km. This crop supplements the earlier city-centre map near the airport.

The model estimates canopy height. A canopy peak can represent more than one tree. Our filter looks for local maxima between 4.5 and 28 m with neighbouring cover. It rejects peaks over water, on steep sites, within existing structures, inside the airfield protection area or too close to roads. A second check tests the actual crown footprint at flight load. The derived `stands54` rows in [lehLots50.js](public/lehLots50.js) contain the centre in the original airport frame, estimated height in decimetres and a crown shape chosen for the game. The original frame is preserved for the entire lot dataset. The practice runway applies the same map transformation to homes, orchard rows and canopy peaks.

The shipped extract starts from 2,777 canopy candidates and retains 1,200 peaks before flight-specific reservations. The survey option draws the Open Buildings estimates and those canopy peaks alongside the existing city and airport scenery. It leaves out the handmade turn house, lanes, orchards and hillside hamlets. The guided and visual options keep the game landmark and stylised planting around it. All options use generated building and tree geometry. Roof colour, individual tree species and facade appearance are unverified.

## Dry valley floor

The fan uses the existing 10 m [Leh mosaic](public/approach46-IXL.webp) with its [source register](public/approach46.json). Contains modified Copernicus Sentinel data 2026. The paint pass traces branching lines down the registered terrain elevation field, beginning at illustrative points around the mouths of ravines. It stops when the next point would climb or leave dry ground. The main channels, tributaries, sediment and bank highlights are visual approximations of dry washes. They introduce no water, new collision surfaces or new terrain texture sampler. The gravel overlay reuses the game’s existing detail material. If the mosaic is unavailable, the same pass falls back to the land-cover colors. Painted compounds and lanes use a later pass.

## Rebuild the optional data layer

The complete game ships the generated file. No additional service is needed during play. To reproduce the dataset from the project root, use Node 22+ and Python with a working rasterio installation. Keep the scratch directory outside the public tree.

```powershell
python -m pip install numpy scipy s2sphere rasterio pillow
python lehSites50.py "$env:TEMP\FinalArcLeh"
node lehSites50.mjs "$env:TEMP\FinalArcLeh"
python lehCanopy54.py "$env:TEMP\FinalArcLeh"
node lehSites50.mjs "$env:TEMP\FinalArcLeh" --canopy
node --test --test-concurrency=1 lehScene50-test.js leh50-test.js
```

Each Python extractor needs internet access on first use. The canopy extractor also needs Pillow. The Node steps use local game vectors and terrain. To refresh canopy independently of homes, start at the `lehCanopy54.py` command. The historical Open Buildings selection predates the finer DEM. Refiltering homes with a different grid can change counts. Verify the registered IXL frame and regenerate if the airport survey or map tile coverage changes.
