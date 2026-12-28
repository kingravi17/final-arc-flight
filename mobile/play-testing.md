# Android release verification

The app stores its game locally and uses a WebView for rendering. Keep the app identifier and upload key consistent between builds. Run the checks from the project's `mobile` directory.

## V29.0.1 evidence

Build 290001 passed [all ten checks](play-host-results.txt) on Windows under Android API 36 in Robolectric 4.18.1. The APK and AAB had matching DEX and 395 game entries. The run used the APK with SHA-256 `30a14369a7dde69c03421e575834b17aab5e5bf16b31e81bb437e1cf4be49eef` and unsigned AAB with SHA-256 `7e676fabe330416313c658b447549fff72a73d552d89e9d5caf4a8e5db297df7`. Java reported deprecated API use. The framework printed resource ID zero warnings during activity starts. The tests passed, including app asset loading. Verify appearance and lifecycle on the emulator and physical devices. No ADB, existing Android SDK installation or licensed emulator was available on this workstation.

## Android framework checks on a workstation

Use JDK 21, Maven 3.9 or later, Python 3.11 or later and curl. Create the test APK and app bundle with the [release build](README.md). Run these commands in PowerShell.

```powershell
python -B play-host.py
python -B play-host.py --offline
```

The first run downloads test-only dependencies into the user cache. The second reuses them. Supply `--jdk C:\path\to\jdk`, `--maven C:\path\to\mvn.cmd` and `--cache C:\path\to\cache` for custom locations. The Android SDK and a connected phone are unnecessary for these host checks.

The runner compares the bundle's bytecode and every bundled game asset with the installer, checks the version against the source manifest, and runs the production Java host against the APK's packaged resources and manifest from bundletool. [Robolectric](https://robolectric.org/) provides the sandboxed Android API 36 implementation and WebView test double. This measures Android activity code, intent dispatch, viewport insets, access to local assets, navigation and teardown. It cannot establish GPU behavior, rendered game content, Play delivery or performance on a phone.

## Dedicated Android emulator

Use a clean emulator with Android 16 and an updated system WebView. [Install the SDK components](https://developer.android.com/studio/intro/update) and accept any required licenses yourself. Start the emulator and replace the example serial with its entry from `adb devices`. The script accepts emulated devices only. Keep the Play-installed tests and sideloaded APKs on separate emulators because their signatures usually differ.

```powershell
adb devices
python -B play-smoke.py --serial emulator-5554
```

For an upgrade use the following command **instead** of the preceding install command. It expects a clean emulator and a previous test APK signed with the same test key. It opens an old briefing and then uses [adb install -r](https://developer.android.com/tools/adb) to replace the app without clearing data.

```powershell
python -B play-smoke.py --serial emulator-5554 --previous C:\path\to\previous-test.apk
```

On a Play-enabled emulator, install the candidate through the testing track first. Repeat after upgrading through Play. The following command checks links only and never installs an APK.

```powershell
python -B play-smoke.py --serial emulator-5556 --installed --output play-track-check.json
```

The script checks all 18 links with the app stopped and running. For each of the 36 launches, it inspects the briefing title through Android accessibility. Check that `flaps` opens Half flaps and `reserve` opens Hydraulic loss. It force-stops only this game on the emulator. It sends no gameplay inputs and never uninstalls software or clears app storage. A missing title fails the run. Check the installed WebView and accessibility hierarchy before diagnosing a link failure. A Play-track test still needs live checks on physical phones for score persistence, contract-specific signing, haptics, sharing, touch latency, upgrades, 20-minute frame pacing and thermal behavior.

### Native implementation notes

Android 15 and later enforce [edge-to-edge behavior](https://developer.android.com/develop/ui/views/layout/edge-to-edge) on targeted releases. The native parent applies bar, cutout and keyboard insets so the game receives a usable viewport. Incoming requests wait for document initialization before dispatch. The host detaches its [failed renderer](https://developer.android.com/reference/android/webkit/WebViewClient#onRenderProcessGone(android.webkit.WebView,%20android.webkit.RenderProcessGoneDetail)) before recreating the activity.
