# Final Arc · Privacy and ratings worksheet

This worksheet describes the V33 local release candidate. Before answering the consoles, compare it with the signed app, enabled backend logging and actual provider agreements. It makes no legal attestations. The linked [privacy page](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/privacy.html) must be checked against the bundled policy after an approved deployment. [Support](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/support.html) accepts requests at ravi.dypcoe@gmail.com.

## Data flows

| Trigger | Data and destination | Retention or choice |
|---|---|---|
| Start game | Preferences and individual simulated flights remain on the device. The online home screen requests a daily summary without a pilot ID. | No account. The host sees network requests. |
| Share anonymous totals | A separate random receipt for each attempt, time, seed, mission, version, aircraft, airport, outcome, score and validation measurements go to Cloudflare. | Off by default. Records contribute to aggregated history. |
| Publish a score | Anonymous public listings need a separate choice. With automatic sharing off, a player can choose to disclose a nickname and country for one submitted score. | Public score, mission, date and elapsed time. Named submissions exclude paths. |
| Enable path sharing | An additional opt-in for future simulated flight paths and results on public radar. | Turning sharing off cancels queued automatic uploads using that option. |
| View personal records | Local history is read on the device. No access receipt appears on the public board. | Device identifiers from pre-update versions may be used to erase legacy records. |
| Submit to the server | Submission rate limits use a transient in-memory network bucket. The new table contains no network identifiers. | Review hosting logs separately. Pre-update tables retain historical data. |
| Choose live weather | Open-Meteo receives simulated airport and route coordinates, with request IP. The game does not use device location. | Manual weather avoids this request. Open-Meteo describes troubleshooting logs retained for up to 90 days in its [terms](https://open-meteo.com/en/terms). |
| Share, export or email | The player chooses the destination in the system share or mail app. Support receives the sender's address and details they send. | The game does not automatically upload exports or support mail. Review mailbox retention. |

**Removal.** Use My logbook → Privacy & sharing → Remove my shared flights. Keep the original app storage until deletion succeeds. This erases shared rows using a separate receipt for each run. Older linked records use the separate pre-update control. Deletion leaves local history in place.

## Apple App Privacy

Answer Yes to collection. The packaged privacy manifest declares the following types linked to the device, used for app functionality and excluded from tracking. Optional score publication and opt-in sync are core features whose data flows must be considered. See [Apple’s disclosure definitions](https://developer.apple.com/app-store/app-privacy-details/).

| Type in the manifest | Use |
|---|---|
| Device ID | Check the legacy deletion flow and host logs. V33 submissions carry no device ID. |
| Name | Player-entered nickname only when explicitly published. |
| Gameplay Content | Scores, attempts, flight records, achievements measured during play and simulated path samples. |
| Product Interaction | Mission choices, outcomes and session activity reflected in uploads. |
| Other Data Types | Country selection, simulated flight inputs and network-derived rate-limiting data. |

No advertising identifier, ad network or tracking SDK is integrated. Check the final archive's privacy report, including required-reason APIs. Revisit User ID if introducing an account or identity across devices. Reassess the support-mail flow if adding an in-app form. Verify provider collection and treatment of network data before publishing.

## Google Play Data safety

Proposed console answers under [Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) and [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) follow. Collection and third-party sharing are separate questions.

| Type | Collected | Purpose |
|---|---|---|
| Device or other IDs | Review legacy deletion and hosting logs. V33 submissions use one random receipt per attempt. Treat provider network identifiers as required if retained for all online launches. | App functionality and fraud prevention. |
| App activity → Other actions | Yes, optional and retained. Gameplay scores, attempted landings, outcomes and shared simulated tracks. | App functionality and verification. |
| App activity → App interactions | Yes, optional for the mission choices and sessions in uploaded logs. Check server analytics separately. | App functionality. |
| Personal info → Name | Optional public nickname. | Player-chosen score attribution. |
| Personal info → Other info | Conservatively include the optional country/flag sent with a published score. | App functionality. |

- Online requests use HTTPS. The game requests no GPS, camera, contacts, microphone or advertising ID. A simulated crash is a gameplay outcome. No device crash reporting SDK is integrated. Review any IP-derived physical location processing by providers independently.
- No player data is sold. Confirm Cloudflare acts as a service provider and review Open-Meteo's own use before answering sharing. Apply the user-directed transfer exception only where the recipient and purpose are reasonably clear. Public standings and radar expose the fields above to other players. Do not mark the app as collecting no data.
- A player can request record deletion. The privacy URL above explains the in-app route and the lost-receipt support process. The game has no login or account creation. No independent mobile security certification is claimed.
- Reconcile country classification with its actual use as a player-selected flag. No physical location is inferred in the game code. Update responses if provider settings, SDKs, monetization or account features change.

## Content and distribution

The game depicts fictional civil and naval aviation with non-graphic accidents, warning sounds and fire or smoke effects. The jet has no weapons or combat gameplay. No open chat, public free-text nickname, loot boxes, gambling, real currency, subscription, in-app purchase or ads are integrated. Players can publish optional nicknames, flags and simulated flight records. Review public names and moderation before distribution. Include that functionality when completing interactive-content questions. Answer age and target-audience questionnaires using actual content, release regions and publisher intent. This document assigns no rating.

Confirm distribution rights for bundled maps, scenery, fonts and audio using the [credits](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/credits.html). Preserve attribution. Confirm eligibility for [Open-Meteo’s noncommercial free service](https://open-meteo.com/en/terms) and its quotas before launch. Commercial use needs appropriate provider terms. Check publisher identity, contact and applicable trader requirements before selecting release countries.

## Code evidence

Inspect `public/app.js` (board and score), `public/recorder.js` (queue, consent, deletion), `public/live.js` (weather), `functions/api.js`, `functions/log.js`, `functions/erase25.js`, `mobile/native.js`, both native application sources and `mobile/ios/FinalArc/PrivacyInfo.xcprivacy` in the project.
