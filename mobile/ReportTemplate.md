# Mobile build evidence · V{version}

Windows build on {date}. The two Android artifacts use application ID `games.finalarc.flight`, version code {number} and target SDK 36. Confirm the proposed ID in the publishing accounts.

| Artifact | Bytes | SHA-256 |
|---|---:|---|
{files}

## Android verification

- Verified the official bundletool validation, compiled manifest settings and matching local assets in the AAB and universal APK. Google's APK signature verifier checked the local test signature. The APK is for sideloading. The build command produces the unsigned input. For the separate Play upload bundle, see the [signing record](PlaySigning.md).
- Verified all {count} packaged web assets against the current public game staging output. The private test key remains outside the source and build artifacts. [Build and installation instructions](README.md) include a single command to regenerate these checks.
- Both Android packages and the shared iOS staging step include the V28 district textures and renderer, joystick layout, Daily checkride, parcel textures, privacy and support pages. Tests compared all four district and parcel textures against their render manifests and checked that the contact links use only an email subject. Opening a mail app still requires device testing.
- [Chromium evidence](listing/packaged-checks.json) records seven offline touch starts, pauses, resumes and exits with the web contents of the signed APK. The viewport tests include three Android phone flights, two iPhone-size flights and two iPad-size flights. Both carrier practice controls were reachable at 568 × 320. The mock host received haptic, text, PNG card and JSON log messages. There were no unhandled browser exceptions or unexpected external requests.
- Successful offline tests opened all {links} mission links from cold URL fragments and from the running game. These include seven Special operations, three carrier approaches, Daily checkride, Carrier flights, Emergency flights and five individual emergencies including Half flaps and Hydraulic loss. Unknown input was rejected. A launch attempt during Lifeline left the active flight intact. Real operating system link dispatch, screen insets, sharing and haptics still need device testing.

## Flight and timing tests

All {total} tests passed against JavaScript extracted from the signed APK. Tests covered aircraft-specific approach and rotation speeds, late gear locks, flap limits, backup spoilers and reverse, wet-runway braking, emergency sequences, unannounced takeoff decisions, direct and assisted turns, circuit time limits, small-screen joystick placement and dead zones, all nine carrier qualification starts, 288 timing trials, coached and constant-power approaches across eight daily checkrides, replay markers, score preservation, scenery and contact links. Six no-input carrier drills at 57% throttle produced no passes. The [no-input script](verify-drills.mjs) can repeat this check independently.

## Apple verification

- Compared Android and iOS build numbers to the public release. Parsed the Xcode project, shared scheme, Apple property lists, Swift syntax tree and asset catalog metadata. Verified the 1024 × 1024 opaque app icon, 512 × 512 RGBA Play icon, 1024 × 500 RGB Play feature art and flight screenshot sizes.
- Windows WebKit with an emulated HTTPS origin and mock message handler opened Runway closed from a cold link, opened Half flaps and Hydraulic loss from the running game, switched to Daily checkride and Carrier flights, and selected the storm bolter exercise by touch. A Black squall flight then started, paused, resumed and exited. This browser-engine test cannot verify the custom URL handler, entitlements or operation of the signed WKWebView application.
- A Mac, Xcode build and signing team are still needed to create an archive and test it with TestFlight. No iOS binary, app review, store listing submission or production signature is claimed.

## Before release

Use the [listing drafts](listing/Store.md), confirm the publisher identity, privacy disclosures and support details, then validate the browser-based draft screenshots against a signed device or official simulator build. Run offline-first, API, upgrade, link dispatch, performance, native control and background-resume tests on physical devices. Check each rebuilt artifact against its own `dist/SHA256SUMS.txt`.
