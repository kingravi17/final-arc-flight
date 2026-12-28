# Final Arc · V33.6.0 · Store submission

The [English listing fields](en-US.json) are the source for both consoles. The package includes the full descriptions, keyword list, review notes, sample release notes and separate copyable text files. No account was used to reserve a name, publish an app or make a declaration.

## Enter the listing

| Field | Value or file |
|---|---|
| Product | Final Arc |
| Language | English (US) |
| Platforms | iPhone, iPad, Android phones and tablets |
| Category | Games → Simulation |
| Bundle ID and Android application ID | `games.finalarc.flight` pending availability and publisher confirmation |
| Release | 33.6.0 · 330600 |
| Play short description | Fly a daily landing, catch a carrier wire and replay your final approach. |
| Apple subtitle | Daily landings and carrier ops |
| Privacy policy | [Privacy and flight data](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/privacy.html) |
| Public contact | [ravi.dypcoe@gmail.com](mailto:ravi.dypcoe@gmail.com) |
| Support URL | [Help and support](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/support.html) |
| Marketing URL | [Final Arc](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/) |
| App access | All gameplay is accessible without sign-in. No demo credentials. |
| Business model | Proposed free app with no ads, purchases or subscriptions. Confirm pricing before creating the listing. |

The package's `apple/en-US` and `play/en-US` folders contain plain text to paste by field. Use the shared reviewer instructions for testing. Apple hides What’s New on the first submission. Use the update copy only where applicable. The publisher must provide their verified identity, rights holder, Apple SKU, availability, review contact name and international phone number in the consoles. Keep private account details out of this package.

## Test the product

1. Start offline. Open Carrier landing → Daylight → Train Direct bank. Keep the hook down and power at 57%. Tap with the cue, let the wings level and land without flaring. Check that pause, resume, retry and replay work.
2. Choose Carrier qualifications → Night storm → Hook check. Tap HOOK during the first five seconds. Compare a miss with a successful retry. Open Foul deck and Bolter recovery. Try the installed link `finalarcflight://mission/qualify` both cold and with the game in the lobby. Test `finalarcflight://mission/flaps` and `finalarcflight://mission/reserve` the same way. Verify the titles Half flaps and Hydraulic loss, then select All emergencies to see the five practice flights.
3. Swap joystick sides and resize it, rotate, background and resume the app, then restart. Verify the saved position, visibility of the carrier and throttle operation with two fingers. Choose the cockpit and compare both orientations. Test audio, haptics and system sharing on actual hardware.
4. Reconnect. Verify shared rankings and live weather. On a designated test installation only, check opt-in path sharing, export and deletion with the original local receipt. Verify the same data survives an app upgrade before removal. Do not delete a real player's history.
5. The package contains a local game with playable bundled scenery, controls, replay and optional online features. In review notes describe those features and native integrations honestly. Apple evaluates [minimum functionality](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality).

## Assets

The Play icon is 512 × 512 and the feature graphic is 1024 × 500. The Apple app icon is 1024 × 1024 in the Xcode catalog. The current browser captures are draft references. For the store submission capture the corresponding views on the actual signed app or official simulator, review for stale text or debug UI and use the gameplay-first ordering and accessibility descriptions in `assets` in the listing JSON. The ZIP intentionally separates the drafts from the icons and graphic.

| Set | Drafts | Landscape dimensions |
|---|---:|---|
| Android phone | 5 | 1920 × 1080 |
| iPhone 6.9-inch | 4 | 2868 × 1320 |
| iPad 13-inch | 3 | 2752 × 2064 |

See [Apple screenshot requirements](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) and [Google Play preview requirements](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en). Check [Apple app fields](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/), [Apple version and review fields](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) and [Play store fields](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) before upload.

## Submission gates

- Reconcile [privacy and ratings answers](Disclosures.md) with the signed build, provider settings, publisher, countries and intended audiences. Confirm a monitored support inbox.
- Google Play requires [target API 36 for new phone apps and updates](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en). Use the upload-signed AAB and Play App Signing. Install through the appropriate Play test track and verify the native checks above. For affected personal accounts created after November 13, 2023, [Google requires at least 12 continuously opted-in testers for 14 days before applying for production](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).
- Build and sign on a Mac using [Xcode 26 or newer and iOS/iPadOS 26 SDKs or newer](https://developer.apple.com/support/upcoming-requirements/). Review the archive's generated privacy report, export compliance and signing. Test the uploaded build on iPhone and iPad in [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/).
- Select a manual release when submitting if the publisher wants a separate launch decision after approval. A packaged draft cannot substitute for app review.
