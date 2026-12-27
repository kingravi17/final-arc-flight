# Final Arc · Apple release

The source includes a Swift app, an Xcode project, a WebKit simulator probe and a local archive verifier. Run commands from `FinalArc/mobile` after extracting the full iOS source ZIP. Keep `FinalArc/public` next to `mobile`.

## What passed on Windows

- V32.0.0, build 320000. The app uses the proposed ID `games.finalarc.flight`. Both Xcode configurations carry the same versions. The project, Swift syntax, privacy manifest, icon, URL registration and local asset payload passed source checks.
- The [browser probe](apple-probe.mjs) runs the actual JavaScript embedded in the [Swift source](ios/FinalArc/Game.swift) with a mock WK message handler in Playwright WebKit. The storage marker survived navigation. A storm flight started, paused, resumed, paused again and returned home. No external requests escaped the offline fixture.
- The browser fixture uses a simulated HTTPS origin. Windows cannot verify Apple compilation, the custom scheme, native link dispatch, provisioning, a physical device, signed upgrades, or App Store acceptance. Those checks remain open.

## Run locally

The current browser probe checks 16 links at startup and while running. Verify that `flaps` opens Half flaps and `reserve` opens Hydraulic loss.

From Windows or macOS with Python 3.9 or newer, run `python3 -B apple-release.py check` (use `python` on Windows). To reproduce the browser check with the mobile npm dependencies installed, use the commands below. Use an empty staging folder.

```sh
npm install --no-save --package-lock=false
node node_modules/playwright-core/cli.js install webkit
python3 -B prepare.py /tmp/finalarc-webkit
node apple-probe.mjs /tmp/finalarc-webkit ios/FinalArc/Game.swift
```

## Run in native iPhone and iPad simulators

Use a Mac with [Xcode 26 or later and a current iOS SDK](https://developer.apple.com/support/upcoming-requirements/). The app targets iOS 16 and later. Install an iOS runtime in Xcode Settings → Components. Run the following before signing.

```sh
python3 -B apple-release.py smoke
```

The runner creates and disposes of two fresh simulators. It builds an instrumented simulator app, checks its asset hashes, and uses the OS to open all 16 mission links on fresh and warm launches. An offline probe verifies the corresponding briefing, a local storage marker after a same-build reinstall, and the start, pause, resume and quit sequence for a storm flight. Controls in that sequence receive programmatic clicks. Check simultaneous fingers, haptics, audio, physical orientation, and safe areas on real hardware. The runner leaves screenshots, an Xcode log and a JSON report in a unique directory under your home folder.

## Produce and verify the signed local archive

Choose the publishing team in Xcode and confirm an available bundle ID in the Apple developer account. Set the values below to that team and ID. The default uses existing signing credentials and profiles.

```sh
export APPLE_TEAM_ID='YOUR_TEAM_ID'
python3 -B apple-release.py archive --identifier games.finalarc.flight
```

When profiles must be created or updated, use Xcode Signing & Capabilities or append `--provision` to allow Xcode to request provisioning updates. The script checks the signed team, build metadata, app icon catalog, privacy manifest, both device families and all game file hashes. It rejects an archive containing the simulator probe. It does not distribute an app.

Open the printed `FinalArc.xcarchive` in Organizer. Validate the archive, check privacy and export answers, and use [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) to exercise a signed install and upgrade. Verify local bests, joystick settings and saved flight data survive the upgrade. Follow the [acceptance checks](README.md#platform-and-acceptance-checks), including actual native calls to the Worker from `finalarc://localhost`, before submitting. Use [Apple's distribution workflow](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases) and verify [listing captures](listing/Store.md) against the signed app.

