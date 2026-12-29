# Final Arc city heights

The [height source register](public/height46.json) lists every city and the provenance of its district heights. Heights are above local ground. A district covers the central 3 × 3 OpenFreeMap vector tiles at zoom 14 for its city. The flight engine renders a changing subset according to distance, aircraft position, device budget and runway clearance. A tile's roof counts are polygon rings, which can include a building's individual parts or clipped edges. They do not give a census of unique addresses. Airport survey geometry retains its own [separate audit](SURVEY44.md).

## How the records are selected

1. Start from the aircraft's registered runway coordinate system and transform each city footprint back to local east and north metres. This includes the rotation of the real runway.
2. Query ways and relations with explicit `height` values from [OpenStreetMap](https://wiki.openstreetmap.org/wiki/Key:height). Interpret metres and explicitly labeled feet or inches. Ignore invalid, open, incomplete or very small rings. Match polygons only with at least 73% intersection over union. Discard ambiguous matches with conflicting elevations. The tags are community records, which may themselves be estimates.
3. For New York, add [NYC Office of Technology and Innovation BUILDING](https://data.cityofnewyork.us/d/5zhs-2jue). Convert `height_roof` from feet to metres. Municipal matches with at least 80% overlap have priority, with special handling for taller mapped portions. The [metadata](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md) explains the mix of as-built plans, photogrammetry and other methods. A roof value need not include spires. [NYC Open Data terms](https://opendata.cityofnewyork.us/overview/).
4. In supported cities, fill some unmatched 5 m or unset tile values using [Google Research Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal). This is a 2023 satellite-derived prediction at approximately 4 m effective resolution. Only use the median of at least three distinct pixels inside a footprint of at least 55 m², with building presence at least 0.55. Reject inconsistent samples and estimates outside 2.8–95 m. Small structures, dense attached buildings and changes since 2023 remain sources of uncertainty. The vector data can also include genuine 5 m heights indistinguishable from the common 5 m placeholder.
5. The remaining vector heights use [OpenMapTiles display heights](https://openmaptiles.org/schema/#building). They can include estimates from floor counts. No model height is treated as a measurement. The game applies corrections before its common display and collision filters.

The sidecar `height46-XXX.json` binds to the specific OpenFreeMap snapshot in `coverage45.js`. Each district holds triples of ring index, above-ground height rounded to decimetres and source code. Code 1 represents an explicit OSM height, 2 a municipal roof record and 3 a modeled estimate. Code 4 is reserved for level-derived estimates. The browser only downloads the selected city while in flight. If a file is unavailable or stale the worker keeps its existing vector heights.

## Rebuild and verify

Use Node.js 24 and Python 3.11 or newer with NumPy, Shapely 2, Rasterio, affine and s2sphere. Keep the temporary cache outside the published assets. These commands consume public data without credentials. The requests may be throttled. A later invocation of the OSM importer will reuse the extracts already completed. Use a clean cache when taking a new dated snapshot.

```powershell
$cache = Join-Path $env:TEMP 'FinalArc-height46'
python -m pip install numpy 'shapely>=2' rasterio affine s2sphere
node height46.mjs $cache ALL
python -B height46.py $cache ALL
python -B height46_nyc.py $cache
python -B height46_raster.py $cache ALL
python -B height46_build.py $cache ALL
node height46.mjs $cache ALL --verify
node --test height46-test.js
```

The final two checks can run on the shipped files alone. They use the same decoder and height application code as gameplay. The first six commands are for rebuilding from public records. Future snapshots can change source coverage, counts and verification results.

The adopted city height database and sidecars are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [OpenFreeMap](https://openfreemap.org/) and [Overpass](https://overpass-api.de/), © [OpenMapTiles](https://openmaptiles.org/). Includes Google Research Open Buildings 2.5D Temporal 2023 estimates under its ODbL option and New York City open data. Sources and predictions have been transformed into game geometry. They are unsuitable for navigation or real flight planning.

## Release coverage

The centre districts for this release contain these ring counts. Each ring belongs to one of the five source columns. The final column counts changes of at least 0.05 m from the existing tile elevation. A matched explicit value can confirm an existing height. Paro had no explicit height tags in the queried area. Its refinements are modeled.

| Airport | Rings | OSM tags | Municipal | Modeled | Other existing tile values | Unset or 5 m | Changed |
|---|---:|---:|---:|---:|---:|---:|---:|
| BOM | 11,788 | 18 | 0 | 7,021 | 375 | 4,374 | 6,981 |
| DEL | 8,672 | 108 | 0 | 5,192 | 543 | 2,829 | 5,173 |
| BLR | 71,557 | 167 | 0 | 39,150 | 2,129 | 30,111 | 38,719 |
| HYD | 41,993 | 19 | 0 | 28,658 | 68 | 13,248 | 28,498 |
| MAA | 41,981 | 5 | 0 | 22,478 | 1,273 | 18,225 | 22,096 |
| CCU | 38,730 | 131 | 0 | 28,469 | 700 | 9,430 | 28,222 |
| GOI | 2,041 | 3 | 0 | 1,240 | 99 | 699 | 1,229 |
| COK | 26,889 | 26 | 0 | 9,560 | 606 | 16,697 | 9,345 |
| PNQ | 25,961 | 83 | 0 | 16,031 | 212 | 9,635 | 15,895 |
| JAI | 5,994 | 6 | 0 | 3,591 | 43 | 2,354 | 3,541 |
| AMD | 10,945 | 3 | 0 | 6,099 | 2,988 | 1,855 | 6,044 |
| IXL | 3,632 | 4 | 0 | 2,588 | 6 | 1,034 | 2,551 |
| DXB | 19,392 | 1,573 | 0 | 0 | 423 | 17,396 | 65 |
| SIN | 14,633 | 2,709 | 0 | 4,289 | 5,850 | 1,785 | 4,336 |
| LHR | 24,805 | 2,736 | 0 | 0 | 10,156 | 11,913 | 926 |
| JFK | 24,997 | 10,328 | 6,807 | 0 | 1,553 | 6,309 | 12,902 |
| SFO | 15,855 | 10,881 | 0 | 0 | 1,017 | 3,957 | 48 |
| FNC | 22,621 | 167 | 0 | 0 | 9,475 | 12,979 | 19 |
| SXM | 12,925 | 2 | 0 | 5,951 | 731 | 6,241 | 5,801 |
| INN | 12,109 | 68 | 0 | 0 | 5,130 | 6,911 | 6 |
| PBH | 3,628 | 0 | 0 | 1,316 | 47 | 2,265 | 1,302 |
| SAN | 16,196 | 158 | 0 | 0 | 765 | 15,273 | 39 |
| HKG | 11,951 | 649 | 0 | 0 | 5,953 | 5,349 | 112 |
| HND | 63,781 | 1,467 | 0 | 0 | 7,132 | 55,182 | 944 |
| SYD | 17,683 | 347 | 0 | 0 | 8,803 | 8,533 | 12 |
| MLE | 2,418 | 2 | 0 | 1,003 | 163 | 1,250 | 994 |
| BKK | 52,330 | 914 | 0 | 19,902 | 13,131 | 18,383 | 19,712 |
| KTM | 117,400 | 247 | 0 | 36,609 | 6,516 | 74,028 | 36,074 |
| CDG | 29,234 | 1,054 | 0 | 0 | 18,967 | 9,213 | 417 |
| ZRH | 22,379 | 196 | 0 | 0 | 6,938 | 15,245 | 102 |
| LAX | 21,838 | 18,115 | 0 | 0 | 2,607 | 1,116 | 16,283 |
| SEA | 11,955 | 591 | 0 | 0 | 1,769 | 9,595 | 333 |
| CPT | 15,375 | 380 | 0 | 7,110 | 5,449 | 2,436 | 7,177 |
| DOH | 3,264 | 228 | 0 | 0 | 1,455 | 1,581 | 10 |
| DPS | 120,407 | 12 | 0 | 57,281 | 412 | 62,702 | 54,771 |
| GIB | 11,847 | 50 | 0 | 0 | 139 | 11,658 | 46 |
| Total | 959,206 | 53,447 | 6,807 | 303,538 | 123,623 | 471,791 | 330,725 |
