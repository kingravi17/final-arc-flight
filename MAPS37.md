# Airport map data

Each flight loads a local site file for its airport. The bundled OpenStreetMap snapshot is deterministic and needs no player network query or key. The airport selector on the scenery credits page offers the same files for download.

The existing source data covers airport buildings, taxiways, aprons, roads and rail. The extra map layer comes from the [OpenFreeMap](https://openfreemap.org/) planet snapshot and an [Overpass](https://overpass-api.de/) query of [OpenStreetMap](https://www.openstreetmap.org/copyright) billboard and public information board tags. These adapted map data are shared under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The source dates in each site file record tile release and Overpass database date. They do not indicate when a feature was surveyed.

Coordinates are integer metres relative to the airport's approach threshold. X is positive to the pilot's right and Z runs down the selected runway. Map geometry is projected locally, rounded and simplified. These representations are for entertainment only.

- `osm.fields37` stores up to 80 nearby [kind, flat alternating x and z coordinates] records for farm, grass, park, wood, sand and inland water polygons. The importer clips to tile boundaries, omits holes, removes crossings and keeps the runway strip clear. Mapped labels do not specify individual crops, seasonal appearance or exact texture.
- `osm.boards37` stores up to 64 [x, z, face angle in radians relative to the runway, width in metres, kind] records. The kind is billboard or information. Unknown direction and width remain null. Real ad or sign content is never copied. The renderer can omit signs that would overlap a road, building or runway. Empty arrays are expected where no eligible signs are mapped.
- `osm.source37` identifies the two data snapshots. Building heights, where unavailable or unsuitable for gameplay, can still be estimates.

## Optional data refresh

This is a maintenance operation. No daily bulk download is needed. For an update, install the two development-only parsers and use the commands below from the repository root with Node 24 and Python 3.11 or later. For example, to stage a single airport, here shown as Bengaluru, get the published snapshot id from the OpenFreeMap metadata and isolate the tile cache by release.

```powershell
npm.cmd install --no-save --package-lock=false @mapbox/vector-tile@3.0.0 pbf@5.2.1
$airport = 'BLR'
$template = (Invoke-RestMethod -Uri 'https://tiles.openfreemap.org/planet').tiles[0]
if ($template -notmatch '^https://tiles\.openfreemap\.org/planet/(\d{8}_\d{6}_pt)/') { throw 'Review OpenFreeMap metadata' }
$version = $Matches[1]
$cache = Join-Path $env:LOCALAPPDATA "FinalArc\maps\$version"
python boards37.py "$cache\boards" --airport $airport --refresh
if ($LASTEXITCODE -ne 0) { throw 'Check Overpass availability' }
node map37.mjs "$cache\tiles" "$cache\boards" $version $airport --fetch
if ($LASTEXITCODE -ne 0) { throw 'Check tile data' }
node --test map37-test.js ground37-test.js terminal21-test.js
```

The board importer makes one small query per group of up to six airports with a delay between groups. Only geometry and display-relevant tags are retained. A missing file, invalid response or partial Overpass query stops the import. A valid empty sign query produces an empty array. Omit `--fetch` for offline regeneration from local uncompressed zoom-13 OpenFreeMap vector tiles, named `13-X-Y.pbf`. Omit the airport on both commands to process all airports from existing caches. Review the changed site file and visual approach before including a new snapshot in a release. Apply mapping updates before the next daily challenge opens to avoid varying a scored task midway through play.

