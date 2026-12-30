# Final Arc

[Airport geometry, city atlas and UHD graphics](SURVEY44.md)

[Automatic daily scenery and launch](CLOUD40.md) · [Open airport data](DETAIL38.md) · [Airport map data](MAPS37.md)

[Play on GitHub Pages](https://kingravi17.github.io/final-arc-flight/) · [Online rankings and daily recap](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh) · [Night storm](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=storm)

Land an airliner in a daily challenge or bring a fighter back to a moving deck. The browser game includes 36 airports, takeoffs, full flights, carrier qualifications, flight replays and training. It uses simplified flight mechanics and approximate scenery for entertainment.

The GitHub Pages edition stores scores and flight paths locally. The Cloudflare edition shares rankings and supports optional flight sync. No account or installation is needed to play. Each origin has separate local progress. The public repository contains game source and build tools. Native distribution packages, signing materials and private deployment state are kept out of the repository.

## V33.18.0 · Leh valley and runway 07

Open [Leh practice](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=practice-IXL). Expand **Preview the valley turn** to see the flight over the Sentinel mosaic. The two red-roof options retain an illustrative house and bend. **Mapped valley · no red roof** crosses the river from a different direction and omits the staged courtyard, hamlets, planted rows and gates. **Short final** skips the bend.

[Route and map audit](LEH54.md) · [Tree and house sources](LEH50.md) · [Kaggle and Blender materials](BAKE54.md). These are simulation exercises and are unsuitable for navigation.

## V33.17.0 · Tree crowns, land cover and city rendering

The [Kaggle and Blender surface build](BAKE53.md) supplies two tree canopies, mixed grass and earth, and weathered masonry. For a closer look, try [Leh](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=practice-IXL) or [Hyderabad city flight](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=city-HYD). In graphics settings choose **Native 4K · Fixed** on a capable desktop and **Auto** on phones. Pause to inspect frame timing and the actual dimensions.

The game projects ground detail in metres and keeps it clear of taxiways, pavement and water. Fine detail fades with distance. The aircraft can pass over the tops of tree crowns without seeing the old gap between upright cutouts. Wall and roof weathering vary per plot. The material sheet loads once per tier and the original shading remains available without it. The sheet adds surface detail to places where those surfaces exist. Carrier flights keep marine materials. The buildings and vegetation are approximations for gameplay.

The renderer skips water hidden by land, avoids drawing a second background behind a complete sky dome, and specialises the city camera shader at native resolution. Mapped daylight fields no longer need the fallback neighbourhood painting canvas. The HUD commits one final update per field. The Leh entry requests the next tiles before the turn. Slow connections can still deliver tiles during flight. Texture upload and scene attachment then run on separate frames. Score and collision rules are unchanged.

The browser test commands below verify scene size, texture uploads and completed render submissions. A touch-sized browser on a PC uses its host GPU. Physical phone testing is still required to establish performance on that phone.

## V33.16.0 · City detail and native 4K rendering

A [new Blender Cycles bake on Kaggle](BAKE52.md) supplies reflective office glazing, inset windows, precast walls and service roofs. The renderer chooses a 1024, 2048 or 4096 pixel sheet for the device. Airports, neighbourhoods, the Hudson skyline and the carrier use the new materials where applicable. These are reusable surface details. The game does not have a photographic survey of every building.

For a native-resolution test on a supported desktop, select **Native 4K · Fixed** and pause to check for **3840×2160**. A 4K screen or 4K texture alone does not establish the render resolution. This preset keeps the scene and final grade at full resolution, prefilters the bloom on the atmospheric grid and rejects hidden wall pixels before the facade pass. City blocks outside the camera view no longer require a draw of the entire airport survey. The shadow pass keeps its own field of view. A 3D cloud texture filters the same density field at every ray step.

On **Auto** the game adjusts rendering cost for the device. Both paths spread district preparation across frames and publish collision data with the corresponding geometry. A 60 FPS target allows about 16.7 ms per frame. Results depend on the local GPU, power settings, screen size and scene. Kaggle builds the assets offline. Each device renders its own flight.

To sample 20 seconds of completed frames in Edge, use the local server and Playwright Core setup below. The following run also checks the actual WebGL world dimensions, texture uploads and phone controls.

```powershell
node city45-smoke.mjs .\qa-run .\node_modules\playwright-core http://127.0.0.1:8080 IXL-land-native-sample HYD-native-sample HYD-wide-sample HYD-phone-cockpit-sample
```

## V33.15.0 · Adaptive 4K and rebuilt aircraft

Open **Graphics, ATC radio & cockpit seat** before a flight or pause and change **Graphics**. Saved settings carry over. Use **Auto** on phones. It has independent scene and instrument budgets. Desktop players can choose either of the following on eligible devices with data saving off.

* **4K output · Adaptive** presents up to 3840 × 2160. It starts the 3D world at up to 1920 × 1080, adjusts its pixel count using recent frame intervals and scales the final colour image for display. The cockpit is drawn afterwards. There is no synthetic frame generation. This option targets 60 FPS. Actual frame rates depend on the device and scene.
* **Native 4K · Fixed** draws the entire scene at the output resolution, up to 3840 × 2160. It retains the cinematic effects and costs more GPU time. The 4K choices both request the large material sheets on capable desktops. A 4096-pixel material describes texture size, independently of screen resolution.

Pause to inspect measured FPS and output dimensions. If the scene and display resolutions differ, the report also shows 3D scene size. The world uses the same flight controls, map coordinates and collision data in both modes.

The new aircraft surfaces use a [fresh Blender Cycles GPU bake](BAKE51.md). Moving engine components, swept tail sections, gear, flaps and fighter control surfaces are modeled in the shared aircraft code. On mapped terrain with aerial coverage, the shader takes colour and parcel shapes from the site image and adds slope erosion, ground cover, snow, rippling water and directional shading where applicable. Sites without that input retain the existing procedural fallback. Airport fittings, facade details and lot layouts are illustrative. The game is an approximation for entertainment.

For the optional browser regression pass, start the local server on port 8080, install Edge and Playwright Core, then use the following command. Replace the second path with the directory containing Playwright Core’s index.mjs. The script uses isolated browser profiles and blocks score submissions.

```powershell
node city45-smoke.mjs C:\Temp\ArcFrames .\node_modules\playwright-core http://127.0.0.1:8080 IXL-land-adaptive-sample IXL-land-native-sample IXL-land-phone-sample HYD-wide-sample
```

Each sample counts actual presentations and browser callbacks for 20 seconds, checks uploaded terrain and aircraft texture dimensions and saves a screenshot. The phone and landscape runs emulate touch and viewport size on the host GPU. Device validation still requires the target phones.

## V33.14.1 · Leh valley arrival and light tracking

This release replaces the V33.14.0 CPU preview surfaces with results from a [private Kaggle Tesla T4 render via Actions](https://github.com/kingravi17/final-arc-flight/actions/runs/52586502255). The GPU generated three 4096² source maps. A Blender 4.5.6 Cycles CUDA pass supplied directional detail for the rock surface. A second Blender bake produced the final panels for three screen tiers. You can check both receipts and every shipped file with `python -B verify50.py --all`. The interactive renderer remains WebGL in the browser.

[Fly the valley turn at Leh](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=practice-IXL) · [Inspect Hyderabad from low altitude](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=city-HYD)

In practice, select **IXL** and **Landing**. **Valley turn · guide rings** starts about 7.9 km along the route from the threshold. Follow the green rings to the red roof, bank left at the amber cue and roll level to join final. You can hide the rings with the visual option or start on the original short final. You fly the turn yourself. This fictional practice route and landmark are unsuitable for real navigation. Ranked starts, scoring and full flight entry points are unchanged.

The [Leh field notes](LEH50.md) describe the estimated home locations, added village geometry, irrigation and drainage. [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply a 61.44 km outer elevation grid around each mountain airport, meshed at coarser spacing on small screens. Each optional file contains 321 × 321 unsigned 16-bit heights on a 192 m runway-aligned grid. Run `python -B range50.py ..\terrain-cache` with the Python dependencies for `terrain46.py` to rebuild all eight grids. See [terrain attributions](public/terrain-credits.txt). Airport and city survey heights have priority. Beyond the data the ground smoothly returns to simulated relief.

Open **Graphics, ATC radio & cockpit seat** to change quality. **Coated · PVC sheen** is the default finish for new players. Existing preferences take priority. This is an optical model for painted aircraft, roofs and road markings. Soil, leaves and flowing water each use their own material response. **Auto** on a phone uses two shared 1024² scenery sheets with adaptive screen resolution. Standard desktops use 2048². **UHD** on compatible desktops opts into 4096² textures and a render target up to 3840 × 2160. The browser can fall back to smaller textures. See the [Blender bake notes](BAKE50.md). The performance report on pause gives the actual rendered dimensions and recent frame times.

Use `npm run build` for the regression suite. With the local server running, desktop Edge installed and Playwright Core available, run `node city45-smoke.mjs ../qa ./node_modules/playwright-core http://127.0.0.1:8080 IXL-land-phone-bank IXL-land-visual-wide IXL-land-straight HYD-phone-sample` from this directory. Add `IXL-land-native` to exercise 4K if supported. The test blocks non-GET requests, verifies the texture uploads and records real WebGL frames. Browser emulation does not measure a physical phone.

## V33.13.1 · Mountain approaches, light and currents

[Try Leh on final](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=practice-IXL) · [Try a low city flight](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=city-SFO) · [Try the Hudson](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=hudson)

Open **Graphics, ATC radio & cockpit seat** before flight. With **Surface detail** set to **Erosion · PBR**, select **Natural**, **Coated · PVC sheen** or **Soft grain** under **Texture finish**. The selection stays on this device. Coated strengthens grazing reflections on sealed markings and aircraft paint. It has no effect on grip, scoring or brakes. Simple skips the extra texture pass. Auto adapts resolution during flight. Pause to check the current rendering resolution.

The local height survey now casts directional ridge shadows. The mountains beyond the runway use an extended view of the existing terrain grid and a graded departure corridor. The selected map and mission still govern which features are visible. The game uses a mixture of survey data, illustrative relief and procedural materials. Currents, bank shallows and wave reflections are simulated. Near trees and their shadows fade into the view as the aircraft moves. Camera jumps can still unload entire districts.

The [material recipe and render receipt](BAKE49.md) document which Kaggle T4 source maps were used and how Blender Cycles produced the new surfaces. Desktop and mobile use different sizes. Texture sheets cache after a successful first flight. The game can fall back to the previous ground shader on limited connections.

## V33.12.0 · Distant city detail and street lighting

[Fly San Francisco](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=city-SFO) for the downtown skyline. The worker fills out distant blocks from additional mapped footprints. The game uses a lighter 3D model for each extra building and tree, while roads keep visible junctions, shadows and shoulders farther into the distance. The [Kaggle T4 and Blender rendering notes](BAKE48.md) document the new texture and its sources.

[Fly Hyderabad](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=city-HYD) · [Start on final](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=practice-HYD)

Choose **3D city flight** and select any of the 36 airports. The default **Low pass** starts closer to the rooftops. **Panorama** starts higher. Try Singapore at night or San Francisco in daylight, and pause to see the active street and building counts. [Lighting and mapping notes](SURVEY44.md) · [Height audit](HEIGHT46.md) · [Kaggle and Blender materials](BAKE47.md).

Fly low over the neighbourhood for stepped upper floors, balconies, roof tanks, separate clusters of foliage and roads that follow the slope across the street. The game reserves some of the nearby building budget for turning. Open the pause screen to check performance on your device.

Bank over the city in unranked practice or follow the course to final. Land missions load mapped districts in the flight engine as you fly. The airport survey and city atlas remain available for inspection. [Coverage, texture sources and local tests](SURVEY44.md) describe the model and its limits.

## V33.8.1 · Aircraft and surface detail

In the flight briefing, open **Graphics** and choose **Surface detail**. **Erosion · PBR** is the default across missions. It adds sediment, rain channels, tide staining and weathered runway or deck finishes where applicable. The setting is saved on this device. Use **Simple** for less surface detail and **Eco** to reduce graphics load.

The three commercial jets, Hudson special livery and Kestrel F7 use distinct procedural artwork up to 4096 × 2048 on supported hardware. The fuselage and tail share a texture. Screen resolution is separate. Select **UHD** on a capable desktop to render up to 3840 × 2160. Small devices get lower texture and display resolutions. Turbofan exhaust bends the background when viewed from outside. Each operating fighter nozzle lights as it spools up. Cutoffs suppress the corresponding plume. Low-power modes and reduced motion limit post-processing.

The erosion field is calculated offline. To regenerate the rock, runoff and sediment data, run `python -m pip install numpy scipy pillow` and `python erosion42.py` from the project root. To regenerate the transparent riverbank tree sheets, use the Blender Python environment described below and run `python canopy42.py`. The four crowns are orthographic renders of procedurally grown branches and leaves. The game uses these on crossed planes to limit mobile draw costs. The standard daily cloud job and individual players don't need Blender installed.

## V33.8 · Hudson Magic

[Fly Hudson Magic](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=hudson) or open Special operations and choose Hudson Magic. The engine-out glide has its own scoring, logbook history and optional mission ranking. Keep the landing gear up. Stay in the middle 600 m of the river with level wings. At 35 ft, pull back on the stick or press the down arrow for about a second, then release. A safe entry still needs to be inside the rescue corridor. In NAV, green shows this corridor, amber marks boats and magenta marks the best entry point. Replay includes a 35 ft marker and a water entry marker. All flight mechanics and radio are fictional game aids.

The waterfront is a procedural interpretation of New York. Geographic street and building positions are approximate. The Blender Ocean modifier produces a 46 m patch of surface normals. Cycles renders a contact sheet of 16 simulated droplet frames. A real-time shader animates the river and uses a simplified reflected skyline, sun, aircraft shadow, wake and spray. Use python hudson42.py to regenerate both texture tiers in the same Python environment as the material generator, with numpy installed. The game uses a 4096-pixel-wide fuselage texture on larger desktops. Mobile uses a smaller livery and the same mission physics.

## V33.8 · Light, weather and surfaces

Desktop pilots can choose **UHD** in graphics settings for an output of up to 3840 × 2160 on a capable GPU. This can reduce frame rate. Choose Auto to restore adaptive rendering. UHD, High and Cinema use two 4096 × 4096 WebP atlases for paving and architectural materials. Each packs four 2048 × 2048 swatches. The shaders add detail in world units as you get close. Auto on touchscreens, Eco, data saver and devices reporting 4 GB of RAM or less use the 1024 editions. These are surface resolutions. The game scales its drawing resolution and effects separately to protect frame times. Open a flight or the 3D airport tour to load the materials. The home screen doesn't need them.

The source materials are original Blender Cycles renders. To remake them in an isolated Python 3.11 environment, install bpy==4.5.6 and run python materials42.py from the project root. Normal play and the daily cloud job use the checked-in atlases. The daily process still bakes the local aerial and footprint data separately. Real mapped footprints have approximated roof, facade and room details. Aircraft, nearby roofs and vehicles cast dynamic sunlight shadows, with a lighter fallback on slower hardware. Wet-runway spray follows wheel contact, speed and wind. Coastal water and cloud lighting move during the flight.

## V33.7 · Low flight near buildings

- Airport approaches and cities streamed in full flight check the path between simulation steps. The obstacle alert projects the current track six seconds ahead. Hitting a wall or roof with the airframe, wings or extended gear ends the flight with zero points. The impact camera shows where contact occurred. The reduced motion setting limits camera movement and flashes.
- Close views of the city add window frames, reflective glass, masonry, roof surfaces and rooftop equipment. Survey outlines are used where available. Missing heights, finishes and rooftop details are estimates.
- Natural wind changes with position, time and height. Open water, urban shelter and slopes influence the simulated airflow. The cockpit shows crosswind and headwind or tailwind. Steady wind practice remains available. Local variations are simulated even when the background forecast comes from live weather.

## V33 · Manual approaches and flight records

- Normal airborne approaches start with gear UP. Lower it early with G or GEAR. The two cockpit throttle handles are linked. Either one, the HUD slider or W/S sets the same thrust demand. Bring it to idle after landing before braking for the target. Takeoff, configured drills, emergency systems and full-flight autopilot have their own schedules.
- Open `/#reject` for Chennai. Touch down in the first 700 m, advance power within six seconds, rotate at 136 kt and climb to 500 ft. Open `/#tower` for Mumbai. Wait for the clearance change, apply power and climb without touching down. The UTC seed varies winds and the tower trigger. The original Singapore ring mission stays available.
- `/#glide` features the dual-engine Mayday. Choose Mira Sen or Dev Rao in the briefing or tap a captain in Pilot mode for a radio check. The game remembers that choice on this device. All mission briefings, pilot and controller transmissions use bundled AI-generated recordings. You can also select the pilot voice in the flight settings. Carrier calls follow hook position, wire capture and missed approaches. Unavailable audio falls back to captions. No device speech service or microphone is used. Tap Radio on a fresh link to allow browser audio. Spoken warnings take precedence over scripted calls. Skip, mute or read the flight steps. Mission time runs independently of speech. These scenarios are for entertainment.
- Fuel uses simulated elapsed time, actual engine power, reverse, engine failures and aircraft type. The initial supply depends on route length or a scenario override. The gauge warns at 20% and 8%. Fuel exhaustion removes engine power. The aircraft can glide. Beyond local airport surveys, procedural terrain uses a moving fixed-size grid. The same triangles supply the surface height for collision checks. The game retains a rolling replay and a longer sampled track.
- My logbook saves starts and outcomes locally, including restarts and unsubmitted runs. Use the source, period, mission and seed controls to explore history. Private flights never become pending automatically. Anonymous totals, public Anonymous listings and public game paths are distinct choices for future flights. With automatic sharing off, a successful ranked run can be published once from its result, anonymously or with a nickname and country explicitly chosen for that run. Named submissions never send a path. The local export excludes credentials and names.
- Individual ranks require a positive, successful score. Nickname averages combine publicly shared attempts with the same exact nickname and chosen flag. Names are unverified and may be shared by different players. With separate permission the country board totals points by approximate network country at upload. It can also rank by average. Shared crashes count as zero. Private attempts stay out of both public averages. The offline board groups saved flags. There is no unique player count or account tracking. Public totals cover participating flights only. Failed objectives and crashes are separate counts. Both count toward the unsuccessful rate. The percentage denominator is successes + failed objectives + crashes. Exits and restarts are separate no-results.
- The Worker routes `/api/runs` to a separate SQLite table in the existing Durable Object. The additive schema is applied on initialization. Existing tables and endpoints remain for older clients. Every write uses a random single-run receipt, including retry and removal. Legacy device IDs are only used for archive access or removal in the new client. Change the rules identifier or increment the edition in `public/runs34.js` when changing score semantics. Keep stable mission IDs. The API only pools the matching edition and rules, with date and seed filters for historical comparisons. Pending explicit submissions can retry online, but new public rankings close at midnight UTC.
- The standalone and GitHub Pages packages disable cloud submission. To direct a local packaging test to a separate file, run `python portable25.py --pages --output ../preview.zip`. The local Worker command below enables the full shared-board experience on a test database. Use a fresh `--persist-to` directory for isolated tests. Review the data disclosure and obtain release approval before deploying this version.

## V32 · Emergency flights

[Open the emergency hangar](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=emergency) and practise each incident with cues. Emergency check combines Hong Kong, Sydney and London without steering prompts. One failure ends the run. You can restart a leg to practise, but only uninterrupted clears save a local check score out of 3,000. These flights do not affect the ranked daily leaderboard.

| Aircraft | Rotation | Final | Emergency |
| --- | ---: | ---: | --- |
| Kite 90 | 124 kt | 128 kt | Hong Kong at night. Reset the jam and lock the gear by 200 ft. |
| Arc 320 | 136 kt | 140 kt | Sydney. Lose the left engine at 100 ft and climb to 500 ft inside a 24 m corridor on either side. |
| Atlas 76F | 148 kt | 152 kt | London in rain. Modulate wheel braking to avoid skidding for three seconds. Stop before 2,350 m. |
| Kestrel F7 | — | 145 kt | Separate carrier flight model and qualifications. |

These are standard game targets for fictional aircraft. Realistic mode derives indicated speeds from load, wing area and maximum lift. Throttle lag, lift, drag, pitch and roll response, and braking differ across the fleet. Full-flight automation tracks the selected aircraft. The failures and recovery steps are game mechanics only.

**[Half flaps](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=flaps)** brings the Arc 320 into San Francisco. Select 50% flaps (tap once or press 5), reduce power to 30%, then restore 45% at 150 kt. Cross the 1 km gate at 146–154 kt within 30 ft of the glide path. Stop before 2,000 m.

**[Hydraulic loss](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=reserve)** leaves the Kite 90 with reduced braking in Madeira. Tap SPLR (B) before touchdown. Engage REV (V) when the wheels settle, hold the brake and stow reverse at 60 kt. Stop before 1,600 m.

**Surprise check** draws three different flights from the five and changes gear travel before the jam, which side of centre you start on, the brake grip profile and which engine fails. On the Sydney takeoff roll an ABORT warning can replace the airborne failure. Pull thrust to idle and hold the brake to stop before 1,320 m. If the runway stays clear, rotate at 136 kt and counter the failed engine. The same fault plan is retained during a restart. A new run draws a fresh plan. In London, the pools of standing water vary between draws. Release before each patch and resume braking once clear with risk under 12%. Practice and the fixed check keep the original wet runway for learning.

Use **Copy challenge** in the briefing or final debrief to share the same draw. The link contains a seed only. **Repeat draw** keeps the same order, faults and grip. Local bests for the last 40 completed draws let pilots compare identical conditions. Separate combination records distinguish an aborted takeoff from a left or right engine failure. Surprise scores stay separate from the fixed check.

## Controls

Pull the stick down to lift the nose. Push up to descend. Bank with the horizontal axis. Adjust the throttle on the right. On a keyboard use arrows, W and S for power, hold Space for brakes, C for the camera and J for the carrier hook. The Controls menu adjusts stick position, size, dead zone and sensitivity.

Tap **GEAR** or press **G** in flight to raise or lower the wheels. Green **DOWN** means the gear has locked. Transit takes five seconds on the transports or three seconds on the fighter. A red warning and a callout flag unlocked gear on approach below 500 ft. **FLAPS** or **F** cycles 0%, 50% and 100%. To select a setting directly, hold **FLAPS**, slide onto a percentage and release, or press **4**, **5** or **6**. Keep steering with the other thumb. The bar shows actual flap movement. Full-flight automation manages both until a manual selection. Re-engage AP to resume the automatic schedule. **H** hides or restores just the stick. Keep pressing the brake through **HELD** until the aircraft stops or the release cue appears.

Assisted controls help with quick course corrections. Hold a turn to bank continuously and let go to level. Heading can wrap through 360°. Each mode retains its bank limits. Diversions can leave the airport area. A missed objective, impact or fuel starvation can still affect the outcome. Realistic mode holds bank until you apply opposite stick.

On the carrier approach start with 57% thrust and aim for 145 kt. In Direct bank release the stick to level on your new heading. Approach assist uses gentle automatic corrections after short inputs. A sustained turn at landing power can stall the aircraft. In the night storm watch for the low-path cue and fly through contact without a flare.

## Singapore practice

[Runway closed](https://kingravi17.github.io/final-arc-flight/#wave) is a go-around. Fly through the ring, then apply full power and climb to 500 ft. For a landing choose Free flight, Landing and Singapore.

## Run and test

Use Node.js 24 and Python 3.11 or later. The browser build already includes its JavaScript and artwork. In Windows PowerShell run the following from the repository root.

```powershell
npm.cmd run build
npm.cmd start
```

Open [localhost](http://127.0.0.1:8080). This uses the offline leaderboard fallback. For a local Worker with an isolated SQLite-backed Durable Object, run the following instead.

```powershell
npx.cmd --yes wrangler@4.177.0 dev --config worker.toml --port 8788
```

The UTC date seeds the shared challenge. The Worker validates telemetry, deduplicates attempts, applies rate limits and ranks consenting public scores per run. This is an arcade leaderboard. Client-side flight telemetry cannot establish a tamper-proof competition result.

## Distribution

- `python portable25.py` creates `FinalArc-HTML5.zip` one level above the checkout. For GitHub Pages, run `python portable25.py --pages` to create `FinalArc-Pages.zip` with device-only records and no public score submissions. The gh-pages branch contains its extracted files and a .nojekyll marker. No Worker access or GitHub Action secrets are needed.
- For a different Cloudflare account, use a unique Worker name in worker.toml, then run `npx.cmd --yes wrangler@4.177.0 login` and `npx.cmd --yes wrangler@4.177.0 deploy --config worker.toml`. The binding and first migration are in the config. Review host and contact settings before distributing a fork.
- [Android and iOS](mobile/README.md) use bundled game files. Each requires its own developer identity, signing, store checks and real device testing. Never commit credentials.

## Data and credits

[Credits and third-party licenses](public/credits.html) · [Privacy](public/privacy.html) · [Support](public/support.html) · [Reporting a security issue](SECURITY.md)

Review third-party terms before redistribution or commercial use. Live weather uses the free non-commercial Open-Meteo API. No endorsement by a platform or competition is implied.
