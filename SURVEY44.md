# Final Arc V33.12.0 · Airport and city scenery

## Play on Windows

From the project folder or the extracted local edition, use Node.js 24 and run `node server.js`. The server listens only on this PC. No npm install is necessary for play. Open [Hyderabad practice](http://127.0.0.1:8080/index.html#practice-HYD) in a WebGL 2 browser. The local edition stores scores on the device.

1. Open **Graphics, ATC radio & cockpit seat** on the practice form.
2. On a supported desktop, choose **UHD** and **Erosion · PBR**. Use clear daylight for comparisons. Choose **Start landing**. Lower the gear with G or the gear button.
3. Pause to check the render size. A 16∶9 view can draw 3840 × 2160. The image is fitted to your display. Other aspect ratios fit within the same budget. Auto adapts to load. Small touch devices keep a lower budget.
4. The [airport survey](http://127.0.0.1:8080/survey44.html?airport=HYD) shares the game renderer. Choose a site, terminal, neighbourhood or final approach. Drag to orbit. The buttons zoom. Switch light or quality to compare.
5. Expand **Inspect map data**. Search for a feature type, OSM ID, or # followed by its zero-based row in the extract. The inspector shares a link to the selected ring, shows the source height information, and distinguishes scenery filtered out by the game. Open [the main terminal](http://127.0.0.1:8080/survey44.html?airport=HYD&outline=0). Use **Fly here** to open unranked practice for that site.
6. [City atlas](http://127.0.0.1:8080/city44.html?airport=HYD) opens a separate reference map. Choose **Load online map** to let OpenFreeMap receive tile requests. Switch between the airfield and city, pan, rotate or tilt, and tap buildings. The map uses estimated extrusion heights. A contact with the provider is unnecessary for local flights.

7. [Fly over Hyderabad](http://127.0.0.1:8080/#city-HYD) or choose **3D city flight** from home. Tap **Fly over city** for unranked practice above the city. Follow the displayed course to final, slow down and set gear and flaps to land. Pause to see how many streamed buildings and districts are active.

## What loads during a flight

The airport and city share a coordinate frame. The fixed airport survey takes priority on overlaps. The game loads from 1,024 compressed OpenFreeMap vector tiles (92.5 MB across all 36 sites) on demand. They cover selected city districts, approach areas and the route back to final. A worker decodes buildings, streets and waterways. The phone tier keeps up to six tiles resident and the desktop tier up to ten. Nearer districts get more geometry. Building footprints enter and leave collision checks with the corresponding visible meshes. Available heights and clearances are applied, with estimates for missing heights. Decorative roof fittings, building finishes, peripheral relief and uncharted areas are simulated.

The default uses the game host. Offline play reuses cached districts, with the most recent 32 vector tiles retained when browser storage allows. Optional **Extend coverage online** requests extra tiles from OpenFreeMap and shares the requested area and your network address. Missing data falls back to the existing scenery. The independent atlas can request its own online tiles.

### Street-level detail in city flights

Low pass is the default in city practice. Select Panorama to start higher. The nominal low pass uses the terrain and known roof clearances along the first 1.9 km. Towers can require several hundred metres of starting clearance. Steering off this path, descending, or continuing beyond it can lead to a collision. The simulation uses approximate data and is unsuitable for real navigation.

The map worker subdivides geometry into draw ranges. The renderer checks visibility from the game camera and reuses pools of road surfaces, bridge decks, parapets, lamps, vehicles, trees, roof equipment and projecting wall details. Road sections follow local gradients. Traffic animates along connected stretches, and crosses the edge of its simulated route with a fade. The simulation drops a district's collision index at the same time as its meshes. Decorative edges, balcony railings, moving cars and streetlights have no individual crash envelopes.

The daylight pass uses local shadow maps on nearby structures and projected silhouettes farther away. At night the game switches on vehicle lights, roadside lights and groups of windows. Automatic detail levels, including the distance at which individual roof fixtures disappear, depend on frame time and device. The six- or ten-district working set is independent of the browser disk cache. Passing beyond included tiles with online coverage off falls back to the wider landscape.

The [height audit](HEIGHT46.md) separates explicit, municipal and modeled matches. Overlaps prefer the detailed airport survey. Road widths, bridge clearance, signs, building finishes and roof detail are estimated. The [first Blender atlas](BAKE46.md) and [close surfaces](BAKE47.md) use procedurally generated materials and original geometry. The detail maps use 2048² on desktop and 1024² on phones. They are separate from display resolution.

All 36 centres have a 96 m relief grid and cropped vegetation height estimates. Ten have 2 m per pixel aerial layers across a central 4.096 km square, with partial coverage in Gibraltar and Saint Martin. Hyderabad uses the 10 m mosaic. Colours and dates can differ between the city and airport maps. [Imagery, elevation, canopy and building sources](public/credits.html).

On Windows, run `npm.cmd run build` and `node low46.mjs --verify`. For an Edge smoke test, supply a folder outside the repository for screenshots and the path to an installed Playwright Core directory. With `node server.js` running, use `node city45-smoke.mjs ..\flight-check ..\node_modules\playwright-core http://127.0.0.1:8080 HYD-phone-sample HYD-wide-wet-dusk SIN-wide-night SFO-wide HYD-land-wide`. The test blocks third-party requests and score submission. The phone sample counts completed scene renders to the canvas over 20 seconds as districts stream. Use `HYD-phone-long` separately for screenshots during the pass. Rendering performance in desktop Edge with a touch viewport can differ from a physical phone, especially after it warms up.

Suitable mapped buildings can have stepped floors, podiums, roof monitors and pitched or asymmetric rooflines. These shapes are inferred from footprint geometry and tags. Complex sites retain a simpler outline. The collision model conservatively keeps the full footprint and original maximum height, so a wing can touch the envelope above a recessed terrace. The game prioritises buildings ahead across a whole district, while reserving some detail for side views.

The near tree model groups several leaf clusters around each trunk. The street shader uses the same projected shade as the pavement, sampled along each road section. In daylight, a building or canopy can shade both the verge and the street. This lightweight projection approximates the outline and does not resolve individual leaves. Raised bridges use separate lighting. A slower phone or a connection with data saving enabled may show simpler surfaces.

### Distant districts

The city worker takes a second pass over footprints that exceeded the primary mesh budget. It generates a single indexed mesh per district with walls and roofs for eligible convex lots and grouped treetops from the canopy data. The added structures use the original horizontal ring and height or the existing height estimate. Each joins the solid collision index and is released with its district. Recessed and sloped roofs still use their full height envelope. The second pass excludes the approach corridor, courtyard rings and overhangs. Eco mode retains the original budget. Other modes can drop distant foliage under load without removing collision surfaces.

The [distant district atlas](BAKE48.md) uses a verified Kaggle Tesla T4 material job and a local Blender Cycles render. A 1024 × 1024 WebP supplies roof crops, woodland surfaces and distant shading. Buildings in the indexed mesh are distinct from the stylised surface patterns used for distant land. Blender details and colour variations are illustrative. Roads use the existing OSM lines, with projected shoulders and intersection lighting that remain visible farther out. Road centre lines can be incomplete where the open dataset ends.

### Imagery

The rolling terrain outside airport coverage blends north-up Copernicus Sentinel-2 imagery into the distance. Each 15.36 km square has 1,536 pixels on a side at 10 metres per pixel. The original airport imagery remains in place within its survey. Contains modified Copernicus Sentinel data 2023, 2024, 2025, 2026. [Scene sources and dates](public/imagery45.js) · [OpenFreeMap tile manifest](public/coverage45.js) · [OpenMapTiles](https://openmaptiles.org/) · [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).

A [Kaggle T4 bake](https://github.com/kingravi17/final-arc-flight/actions/runs/52445800497) generated grass, planted fields, soil, concrete, glass, window and roofing swatches. [GPU source](surface45.py) and [receipt](receipt45.json) accompany the WebP files. The 1,024 px pair totals 337,948 bytes, the 2,048 px pair 2,081,674 bytes. Each is loaded separately from the base menu. A large display can render more pixels than the source imagery contains.

To check the packaged files, run `node --test stream45-test.js tiles45-test.js landscape45-test.js shade45-test.js`. To rebuild the district packs, run `python citypack45.py` with Node 24 available and the snapshot online. For imagery, install the requirements in scenery39-requirements.txt and use `python -B cityphoto45.py ../city-cache ALL` followed by `python -B cityphoto45.py ../city-cache ALL --verify`. Updates may change the source dates and hashes. To rebuild materials on Kaggle, run surface45.py in a CUDA Python session with PyTorch and Pillow. Recheck the digests before replacing the assets.

## How to read the result

This build has on-demand airport and approach packs for all 36 land airports. Hyderabad covers 8.4 × 11.8 km. Most sites span 3.1 km across, from 1.5 km before the starting end to 700 m beyond the far end. The carrier and Hudson scenarios have their own environments.

The 2026-12-29 UTC snapshots yielded 138,327 outer footprints from 138,306 source buildings. Repeated relation IDs can describe different rings. There were 8,418 recorded heights, 3,496 estimates from levels and 126,413 without either. The default height uses area or building type. The game limits obstacles in the playable approach corridor and filters some small or invalid footprints. The geometry test produced 135,205 urban mesh records, 1,614 airfield outlines passing the clearance test and 19 selected tower sites. It excluded 1,489 outlines. This is a reproducible geometry audit. It does not certify an object against photographs or municipal surveys.

At Hyderabad, 927 of 928 outlines pass, including the [main terminal](https://www.openstreetmap.org/relation/13609059) and [control tower](https://www.openstreetmap.org/relation/3671846). No surveyed heights were available for those 928 outlines. The terminal's 28.2 m model height is an estimate. The layout uses 46 bridge lines. The parked aircraft at Hyderabad use approximate stands because this extract lacks parking lead-in lines. Where safe mapped parking positions exist, they take priority. Surrounding land uses Copernicus Sentinel-2 at 10 m per source pixel, supplemented by mapped parcels and procedural surface detail. A 4K frame cannot recover a missing facade, a surveyed height or a sub-metre ground photograph. The 4,096-pixel aircraft textures are authored for the game, with additional wing and engine panel texture detail for supported models.

Primary width comes from [OurAirports](https://ourairports.com/data/). Hyderabad 09R uses 4,260 × 60 m. The secondary strip follows mapped geometry. The [airport operator](https://www.hyderabad.aero/about-us/master-plan) and [historical AAI diagram](https://aim-india.aai.aero.in/eAIP_Archive/14-07-2022/eAIP/VOHS-ADC.pdf) provide context. Roof and glazing details are an interpretation of the [terminal design](https://www.aedas.com/en/project/rajiv-gandhi-international-airport/).

The mesh audit separates the original runway comparison from game adjustments. All geometry uses runway-local metres. The map moves to align the observed centreline at nine sites. Only a good length and end match allows along-track registration. Threshold displacement, incomplete centreline coverage or runway renumbering can cause differences. Check the fourteen original alignment flags before assuming a perfect match. Six uncertain comparisons remain at Kolkata, Pune, Jaipur, Leh, Paro and Hong Kong. Jaipur's two sources disagree on the runway number. The flight origin and scoring distance follow the game reference. This game is unsuitable for navigation.

## Reproduce the review from the source checkout

Use PowerShell with Node 24 and Python 3.11+. Python needs Shapely 2.x and Pillow 11+. The atlas uses the Windows Segoe UI and Consolas fonts. Flight does not need Python. Use a new cache directory for each import so dated snapshots and their checksums stay paired. No network calls to Overpass take place during play.

```powershell
python -m pip install "shapely>=2,<3" "pillow>=11"
$qa = Join-Path $env:TEMP 'FinalArc-Review'
$cache = Join-Path $qa 'raw'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
python extract44.py $cache ALL
python twin44.py $cache ALL
Invoke-WebRequest -Uri https://davidmegginson.github.io/ourairports-data/runways.csv -OutFile "$cache\runways.csv"
python runways44.py "$cache\runways.csv"
python audit44.py $cache "$qa\audit"
python atlas44.py "$qa\maps" ALL
python -m unittest test_twin44
$env:ARC_AUDIT44 = "$qa\mesh-audit.csv"
$env:ARC_BUILDINGS44 = "$qa\audit\gameplay-index.csv"
node --test twin44-test.js
python bundle44.py $qa
npm.cmd test
```

The importer reuses existing cache files. For a single airport, replace ALL with its three-letter ID on the extraction and import commands. A combined 36-site audit requires all matching raw files and corresponding packs. A fresh download can change object counts or coordinates. Review changes before release. The two JavaScript tests above can also run offline on the included packs without downloading source files. The browser smoke check uses a separate, temporary Playwright installation.

```powershell
npm.cmd install --prefix "$qa\checks" --ignore-scripts playwright-core
node survey44-smoke.mjs $qa "$qa\checks\node_modules\playwright-core" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" HYD HYD-phone LHR KTM SIN COK HYD-inspect HYD-city
```

The last case loads public map tiles. Omit HYD-city for a local check. The smoke harness uses a loopback server with the deployed content security policy. Device sizes are emulated. These tests do not measure sustained frame rate on a real phone.

## Data rights and dependencies

Airport extracts, source rows and derivative map tables are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download each pack from the inspector. Each pack includes its source, date, extent, query-result digest and source IDs. OurAirports runway records are public domain. See [scenery credits](public/credits.html) for imagery, terrain and building sources.

The optional city atlas uses [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). The bundled MapLibre GL JS 6.23.1 runtime, worker and CSS come from the npm distribution with [licences](public/maplibre-license.txt). They load only on the separate city page. The game never sends user location, flight history or pilot information to that service. The atlas does not request geolocation.

