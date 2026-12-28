# Final Arc mobile game · V33.8.1

[Store listing and review notes](listing/Store.md) · [Privacy](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/privacy.html) · [Support](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/support.html) · [Online game](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/)

[Source Xcode project](ios/FinalArc.xcodeproj/project.pbxproj) · [Build report template](ReportTemplate.md) · [Browser checks](capture.mjs)

The release script writes the local verification report to `mobile/Artifacts.md` and the Chromium results to `mobile/listing/packaged-checks.json`.

The included source builds two native app targets with local, installation-time game assets. Android uses the system WebView. Apple uses WKWebView and a local URL scheme. Cloud rankings, opt-in flight sync and live weather require connectivity. The game, all bundled airports, conditions, local records and replay work from the app package. The host handles sharing a score card or text, exporting logs, haptic feedback and app backgrounding. A native build never downloads a replacement game from the Worker. Web updates require a new store build to reach installed apps.

The source contains **no production signing key, Apple team or Google Play enrollment**. The bundled privacy and support pages include an email contact. Verify that the inbox works before publishing. `games.finalarc.flight` is proposed. Confirm availability with the publishing accounts before committing to an ID. Android and Apple IDs do not require the same value. Keep them stable after release. Each app stores its own local history and generates a fresh receipt per run. Shared standings use the existing Worker.

## Emergency flights

Choose **Emergency flights** to practise five incidents with prompts. **Emergency check** takes you through Gear jam, Engine out and Anti-skid loss without steering prompts. **Surprise check** draws three of the five incidents and varies the failures. Each check has its own on-device record. Restarting a leg turns the run into practice.

- In **Half flaps** at San Francisco, tap FLAPS once for 50%. Set power to 30%, then raise it to 45% at 150 kt. Cross the 1 km gate at 146–154 kt and within 30 ft of the glide path. Hold 50% flaps through touchdown.
- In **Hydraulic loss** at Madeira, tap SPLR to arm the backup spoilers before touchdown. Once the wheels settle, tap REV and hold BRAKE. Tap REV again near 60 kt and keep braking to stop before 1,600 m.
- On the Sydney departure in **Surprise check**, watch for an ABORT call before rotation. Close the throttles and hold the brake to stop before 1,320 m. If there is no call, rotate at 136 kt.

## New go-around missions

- **Touch and go** starts on final at Chennai. Lower the gear. Touch down in the first 700 m. When the wheels settle, use full thrust and leave the brake alone. Pull at 136 kt and release after liftoff.
- **Late clearance** starts in Mumbai. Lower the gear and wait for the tower before adding power. Pull briefly and release as the nose rises. Climb to 500 ft without touching down.

The winds and tower call change with the UTC date. Retry uses the same dispatch.

## Touch controls

Hold the stick with one thumb and operate GEAR, FLAPS or the throttle with the other. A red GEAR warning means the wheels are not locked. Check for green DOWN before touchdown. Tap FLAPS to cycle, or hold it and slide to a percentage. The bar shows actual travel. A manual configuration override in full flight is marked M until AP is re-engaged. Wheel brakes need continuous pressure. Wait for BRAKE NOW, then hold the pad. In Silent final, hold as soon as you land.

## V28 controls and carrier flights

Open **Joystick layout** to swap the stick and throttle, change stick size, drag its position or adjust the dead zone. The device saves these preferences. Choose **Carrier qualifications** to practice a wire catch, wave-off or touch-and-go across three conditions. The nine exercises use real-time controls and stay separate from ranked scores.

## Daily checkride

Choose **Daily checkride** for an unranked speed and glide challenge at today's airport. Start eight knots fast or slow. At 3.2 km, cross the gate at 137–143 knots and within 12 m of the glide path. The checkride keeps its best score on the device. Review the replay after a daily landing to see where an approach went off target.

## Special operations

Choose **Special operations** for five unranked flights. Best scores stay on this device. Carrier landing practice now shows when to release the controls, lets you review your timing and keeps practice separate from the full ranked attempt.

The browser accepts each code at `/refresh?mission=CODE`. The mobile targets register `finalarcflight://mission/CODE` so a supplied operation code opens its briefing on an installed app. These links do not send pilot information, do not import a score and cannot navigate to an arbitrary address. URL parameters and unknown values are rejected. An active flight takes priority. The public HTTPS URLs continue to open in a browser.

| Code | Briefing | Goal |
|---|---|---|
| wave | Runway closed | Go around at Singapore |
| drop | Lifeline | Drop a life raft near a rescue boat |
| turn | Monsoon turn | Depart Kochi and hold the requested heading |
| scan | Valley survey | Complete three level-wing scans at Innsbruck |
| reject | Touch and go | Touch down in Chennai and take off again |
| tower | Late clearance | Wait for the tower call and climb away over Mumbai |
| glide | Silent final | Land and stop over the Malé lagoon without engine power |
| carrier | Catch the wire | Fly the daylight carrier approach |
| crosswind | Crosswind watch | Arrest on the ship at dusk |
| storm | Black squall | Land in a night storm |
| emergency | Emergency flights | Practise an incident or choose a three-leg check |
| gear | Gear jam | Reset a simulated gear fault at night |
| engine | Engine out | Counter asymmetric thrust on climb |
| brakes | Anti-skid loss | Modulate the brake in rain |
| flaps | Half flaps | Cross the speed gate at San Francisco with 50% flaps |
| reserve | Hydraulic loss | Use backup spoilers and reverse to stop at Madeira |
| energy | Daily checkride | Recover from a fast or slow approach and cross the speed gate |
| qualify | Carrier flights | Practice a wire catch, wave-off or touch-and-go |

On a connected test phone run `adb shell am start -a android.intent.action.VIEW -d finalarcflight://mission/flaps games.finalarc.flight`. On a Mac with the simulator build installed run `xcrun simctl openurl booted finalarcflight://mission/reserve`.

## One-command refresh on Windows

In `FinalArc/mobile`, run the following once the public build is final. It reads the public version, updates both native targets, recompiles, validates the app bundle and test certificate, compares asset hashes, runs the extracted flight tests, checks Swift and Xcode structure, refreshes the listing captures and regenerates the report. It neither uploads the app nor uses a publisher key. Browser checks run sequentially.

```powershell
python -B release.py
```

This workspace has cached dependencies. On a fresh Windows machine with Python 3.11+, Node 24, tar and curl, first run these commands in `mobile`.

```powershell
npm.cmd install --no-save --package-lock=false
node .\node_modules\playwright-core\cli.js install chromium webkit
python -m pip install tree-sitter==0.27.0 tree-sitter-swift==0.7.4
```

Use `python -B release.py --metadata-only` to synchronize source versions and check native metadata without launching browsers or building a package. Use `python -B release.py --recheck` to rerun checks against current artifacts after an interrupted test. Increment the public game version before an actual patch release. Native build numbers use major × 10000 + minor × 100 + patch.

## Android

Final Arc uses a dedicated upload key separate from the test installer. See the [signing record](PlaySigning.md) for the existing app and the [Android test instructions](play-testing.md). Apple simulator and release steps are in the [Xcode guide](apple-README.md).

- Android 9 or later, WebGL 2 and a current system WebView. The AAB targets Android 16 / API 36. It contains no bundled native libraries.
- `dist/FinalArc-test.apk` is a universal APK signed with a local test certificate. Check [the checksums](dist/SHA256SUMS.txt) first. Open it on a testing device or run `adb install -r dist/FinalArc-test.apk` on a machine with the connected test phone authorized. The APK is non-debuggable and intentionally uses the release package ID. The store-signed app will require a clean install because its signature differs. Export logs first. Clearing app data can lose removal receipts.
- `dist/FinalArc-unsigned.aab` is the unsigned release bundle. Sign a copy with your publisher-owned **upload** key. Google Play App Signing controls the distributed signing key. The packaged app uses its own bundled game rather than a Trusted Web Activity. No Digital Asset Links are required for this architecture, which does not claim verified web links.
- `dist/` is produced by the build. A source-only ZIP may omit the generated files.

Start in `FinalArc/mobile` on Windows with Python 3.11+, curl and tar. The first build downloads pinned JDK, D8, AAPT2, Android 36 framework, apksig and bundletool artifacts. SHA-256 checks precede extraction. The framework is a compile-time input. It is excluded from the APK. The commands do not modify system PATH or require an Android Studio installation.

```powershell
python -B build.py
python -B verify.py
Get-FileHash .\dist\FinalArc-test.apk -Algorithm SHA256
Get-FileHash .\dist\FinalArc-unsigned.aab -Algorithm SHA256
```

To sign, set `ARC_UPLOAD_KEYSTORE` to the path to your own upload keystore and `ARC_UPLOAD_ALIAS` to its alias in the current terminal. With the default build directory the following prompts for the passphrase. Keep the private key and passphrase out of this repository.

```powershell
$jdk = "$HOME\.finalarc-build\jdk-21.0.13.1+2\bin"
if (!(Test-Path -LiteralPath $env:ARC_UPLOAD_KEYSTORE) -or !$env:ARC_UPLOAD_ALIAS) { throw 'Set ARC_UPLOAD_KEYSTORE and ARC_UPLOAD_ALIAS to your publisher key first.' }
& "$jdk\jarsigner.exe" -keystore $env:ARC_UPLOAD_KEYSTORE -signedjar .\dist\FinalArc-upload.aab .\dist\FinalArc-unsigned.aab $env:ARC_UPLOAD_ALIAS
& "$jdk\jarsigner.exe" -verify .\dist\FinalArc-upload.aab
& "$jdk\java.exe" -jar "$HOME\.finalarc-build\bundle.jar" validate --bundle=.\dist\FinalArc-upload.aab
```

Use the [Play App Signing instructions](https://developer.android.com/studio/publish/app-signing) if an upload key has not been created. Never use the autogenerated test key for Play. In Play Console, reserve the name, confirm identifiers, upload to internal testing and check the pre-launch report. Follow any [closed-test requirement](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) on the actual account. Complete the data, age, target audience, content, ads, app access and distribution questionnaires after verifying the disclosures.

To change only the Android application ID, edit `package` and the provider's `android:authorities` prefix in `android/AndroidManifest.xml`. Keep the Java class names unchanged. The Java provider authority follows the runtime package. Increment `android:versionCode` for each upload.

## iPhone and iPad

[FinalArc.xcodeproj](ios/FinalArc.xcodeproj/project.pbxproj) includes the shared FinalArc scheme, a phone and tablet target for iOS 16+, AppIcon, launch color, an [app privacy manifest](ios/FinalArc/PrivacyInfo.xcprivacy), native code and a phase which runs [prepare.py](prepare.py) to bundle the current public directory before signing. Keep `mobile` beside `public`. Swift and project syntax can be checked on Windows, but Xcode compilation, signature validation and installation require a Mac with a [supported SDK](https://developer.apple.com/support/upcoming-requirements/).

On macOS with Xcode 26 or later and Python 3 in the build environment, run these from `FinalArc/mobile`.

```sh
xcodebuild -list -project ios/FinalArc.xcodeproj
xcodebuild -project ios/FinalArc.xcodeproj -scheme FinalArc -configuration Debug -destination "generic/platform=iOS Simulator" CODE_SIGNING_ALLOWED=NO clean build
open ios/FinalArc.xcodeproj
```

In **Signing & Capabilities**, choose the publishing team and confirm the Bundle Identifier. Check the build number. Select a connected iPhone and iPad, launch the game, and run the acceptance checks below. Set `APPLE_TEAM_ID` to your signing team's identifier for a command-line archive, or use Product → Archive.

```sh
xcodebuild -project ios/FinalArc.xcodeproj -scheme FinalArc -configuration Release -destination "generic/platform=iOS" -archivePath "$PWD/FinalArc.xcarchive" DEVELOPMENT_TEAM="$APPLE_TEAM_ID" archive
```

Validate in Xcode Organizer and distribute to TestFlight. Review the generated app privacy report, update App Store Connect disclosures and export compliance responses against the final binary, and exercise the TestFlight installation before submitting. No external SDK, advertising integration or StoreKit purchase flow is included.

## Platform and acceptance checks

To rerun the packaged web checks, run the following from this folder with Node 24. The scripts read files extracted from the signed APK, check their hashes, emulate a local HTTPS origin, block outbound networking and mock native share/haptic requests. The Chromium script saves screenshots, a generated feature graphic and a JSON report to the new test directory. The WebKit script exercises a Windows browser engine. Neither script launches a phone application.

```powershell
npm.cmd install --no-save --package-lock=false
node .\node_modules\playwright-core\cli.js install chromium webkit
$trial = Join-Path $env:TEMP ("FinalArc-" + [guid]::NewGuid())
python -B verify.py --extract "$trial\game"
node verify-drills.mjs "$trial\game"
node capture.mjs "$trial\game" "$trial\art"
node webkit.mjs "$trial\game"
```

The Android origin is `https://appassets.androidplatform.net`. Apple uses `finalarc://localhost`. The Worker must allow both origins on its intended API routes. The bridge routes relative `/api` paths to the public host and omits credentials. Modifying the Worker domain requires updating `prepare.py`, both native network allowlists and the tests.

- Check offline cold launch with airplane mode enabled on first start. Verify an approach, carrier mission, repeated retry, two-finger controls, crash, replay and export. Confirm no install page appears.
- On the actual apps, check foreground and background audio, haptics, native share, phase changes, resize/cutouts, scrollable results, alert presentation, iPad share popover and Windows/Android back behavior.
- On staging check anonymous and explicitly named scores, verification receipts, consent refusal, synchronization after opt-in, disconnection/reconnection, withdrawal, export and deletion. Verify no score is published without explicit action. Verify the origins directly on the devices.
- Check an install and upgrade on store testing tracks. Follow a full 20-minute route on a midrange Android and iPhone. Record battery, heat, frame pacing and memory. No desktop emulation result is a device certification.
- Public listing images in this folder are **drafts from browser emulation of the packaged game**. Verify or replace them with physical-device or official-simulator captures of the shipping archive before submission.
