# Airport detail packs

These packs enrich the approach, airport and nearby neighbourhoods at Hyderabad, San Francisco and Zürich. Each contains 4,000 selected footprints, secondary runways, taxiways and aprons. Heights, architecture and object coverage vary by source. All coordinates serve game visuals only.

## Inspect and regenerate

Use Python 3.10 or newer and the repository's Node test environment. The importer uses the Python standard library. Run the following in PowerShell from the project root. Start with an empty cache folder outside the published project for a new snapshot. Keep the populated cache to rebuild offline.

```powershell
$cache = Join-Path $env:LOCALAPPDATA "FinalArc\map38"
python detail38.py $cache --fetch
python detail38.py $cache
node --test detail38-test.js
```

The first call downloads three Overpass extracts, the OurAirports runway table and one Microsoft footprint tile. The second call rebuilds using only cached inputs. A fresh download can reflect newer map edits. Review changes to alignment and retained coverage before publishing. Keep [the public manifest](public/detail38.json), [the CDLA notice](public/CDLA-Permissive-2.0.txt), the three modules and [credits](public/credits.html) together.

## Alignment

Distances below compare the model origin with the nearest OpenStreetMap runway segment end. The model uses the physical end of the paved runway. At SFO, the mapped landing threshold is about 91 m farther down the pavement. This pack preserves the scoring origin. Alignment data describe map comparisons, with no survey or navigation guarantee.

| Runway | Paved end, latitude and longitude | Axis, degrees true | Size, m | OSM difference | Displacement |
| --- | --- | ---: | ---: | ---: | ---: |
| HYD 09R | 17.228572, 78.412823 | 89.2060 | 4,260 × 60 | 5 m | 0 m |
| SFO 28R | 37.613538, −122.357160 | 297.8575 | 3,618 × 61 | 3 m | 91.44 m |
| ZRH 16 | 47.475601, 8.535950 | 155.0193 | 3,700 × 60 | 12.6 m | 0 m |

Each module exports a default object using rounded local metres. Positive X points right and positive Z points forward along the runway. The heading comes from the existing site map. The field `source.alignment` records the projected and published headings, the estimated threshold and the mapped runway comparison.

- Each building row is `[areaM2, heightM, flatXZ, heightSource, baseOverlap, microsoft]`. The outer ring omits the closing vertex. The height source is 0 for unknown, 1 for an explicit OSM height or 2 for an estimate at 3.1 m per storey. Unknown heights are stored as 0. Renderers supply their own estimates in that case.
- Skip rows with `baseOverlap === 1` when drawing the base airport buildings. The overlap test uses rectangles and is approximate.
- The `source.complete` bands contain `[x0,z0,x1,z1]` rectangles with exclusive upper bounds. All qualifying source centroids in these 250 m cells were retained. Data gaps, simplified outlines and undetected structures remain possible. The importer removes very small or malformed polygons and conflicts with runway clearance.
- Each runway row stores `[designator, startX, startZ, endX, endZ, widthM]`. The taxiway and apron arrays contain flattened XZ paths.

## Sources

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Overpass](https://overpass-api.de/) provided airport surfaces, buildings, tagged heights and the independent alignment comparison. The adapted database is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The public-domain [OurAirports](https://ourairports.com/data/) runway table supplies physical ends, dimensions, elevations and displaced thresholds.

Hyderabad rows marked `microsoft === 1` come from [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints#license), India quadkey 123301333. These image-derived polygons provide no verified building height in the pack. They retain the [CDLA Permissive 2.0 terms](public/CDLA-Permissive-2.0.txt). The manifest lists source URLs, snapshot dates and download hashes for the runway table and the Microsoft file.
