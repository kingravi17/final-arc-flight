# Leh practice · geography check, 30 December 2026

This game is unsuitable for navigation or pilot training. Map geometry, a simulation exercise and a real-world procedure are different things.

## Which runway?

[Airports Authority of India, VILH AD 2.12 and 2.20](https://aim-india.aai.aero.in/eaip/eaip-v2-06-2026/eAIP/IN-AD%202.1VILH-en-GB.html) lists 07 for landing, a true bearing of 69° and a 2,774 × 45 m runway. The [archived edition](https://aim-india.aai.aero.in/eAIP_Archive/06-08-2026/eAIP/IN-AD%202.1VILH-en-GB.html) offers an additional reference. The ground projection follows the line between the two published threshold coordinates. The heads-up display uses the published bearing. The two differ by about 1.8° in the game's local coordinates. No scaling is applied to the surrounding land. The difference between the declared length and the local projected separation is under 10 m.

The legacy model snapped to a partial parallel strip. Its origin differs from the published landing threshold by about 173 m. [OpenStreetMap way 23206429](https://www.openstreetmap.org/way/23206429), labelled 07R/25L on that map, is the better match. Both ends of its continuous 2.77 km portion agree with the AAI thresholds within 8 m in the bundled [OSM survey](public/twin44-IXL.json). On 30 December I checked the two ends again with Overpass. The landing end differs by about 1.6 m. The registration verifies both ends independent of the order in which the map was traced. If that survey does not match, the original map alignment can still load.

Practice landings use a separate cached model. The geographic coordinates of houses, mapped canopy, elevation and imagery stay fixed when switching strips. Other flight modes, ranked runs and the historical airport geometry retain the previous reference. The game still grades the runway flat and simplifies some slopes to keep gameplay possible.

## Route and landmark

* The new **Mapped valley · no red roof** exercise uses the last two points of the [IVAO India simulator guide, section 6](https://in.ivao.aero/files/files/VILH_APPROACH_SIM_VERSION.pdf) to set the entry point and initial tangent. A rounded turn intercepts the runway axis before the second point. This is a simulator reference, not an official arrival procedure. The turn radius, vertical profile, timing and feedback are game choices. The preview uses the same path function as the aircraft and the forward tile requests.
* The guided and visual red-roof options retain a fictional courtyard and left-turn cue. A [map of the game cue area](https://www.openstreetmap.org/#map=15/34.120772/77.482968) provides context only. Queries to [Overpass](https://overpass-api.de/) found no tagged buildings within 2 km of the corrected cue and no roof colour tags for the tested area. The query used a radius of 3 km for roof:colour and 2.45 km for roof:color. The earlier cue location was also inconclusive. In [Open Buildings Temporal](https://sites.research.google/gr/open-buildings/temporal/) for June 2023 the closest qualifying cell to the corrected cue is about 775 m away using presence ≥0.55 and height ≥2.3 m. At the previous location it was about 636 m away. Neither these estimates nor 10 m Sentinel imagery can confirm individual roof colours or pilot usage. Missing coverage cannot establish that a real building is absent.
* The mapped exercise removes the staged marker, village clusters, planted rows, hand-drawn lanes and turn rings, while retaining the independently estimated canopy and homes. The architecture, shadows, fine surface detail, drainage, lighting and weather are rendered interpretations.

## Terrain and rendering

The [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) digital surface model is sampled every 32 m across a 15.36 km square. See [local receipt](relief54.json) and [extended receipt](peaks54.json). The outer visual layer stores 72,072 samples across four source tiles and uses a coarser mesh on phones. The game keeps a 53.5 km far clip for the practice valley and places the sky beyond the visible peaks. Distant scenery blends with the existing rolling terrain. Long-range collision and diversion altitudes still use the previous coarser model. The local grid and outer grid share 361 sample positions. The elevation values agree there within rounding precision.

The [Sentinel mosaic register](public/approach46.json), [canopy and house workflow](LEH50.md) and [new Kaggle materials](BAKE54.md) cover the other inputs. See [credits](public/credits.html) for attribution. The preview is drawn on demand, using the bundled image. Map and texture requests never transmit player positions to external map providers.

## Reproduction

From the project root on Windows, use the same Python environment as the [Leh tree build](LEH50.md).

```powershell
python relief54.py "$env:TEMP\FinalArc-Leh54"
python peaks54.py "$env:TEMP\FinalArc-Leh54"
python -B ladakh54.py
node --test lehRunway54-test.js relief54-test.js lehScene50-test.js leh50-test.js
npm.cmd run build
```

The two optional terrain rebuild commands use public downloads. Their binaries are included. The tests also check crosswind landings, rejection of a wrong strip, clearance above the flight path, lot reprojection and the GPU receipt.
