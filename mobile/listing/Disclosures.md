# Final Arc · Privacy and ratings worksheet

This worksheet describes the V29 source. Before answering the consoles, compare it with the signed app, enabled backend logging and actual provider agreements. It makes no legal attestations. The linked [privacy page](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/privacy.html) is available both inside the app and on the web. [Support](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/support.html) accepts requests at ravi.dypcoe@gmail.com.

## Data flows

| Trigger | Data and destination | Retention or choice |
|---|---|---|
| Start game | Local storage holds a random installation ID, preferences, nickname, personal progress and flight logs. The online home screen requests daily statistics without including the pilot ID. The host sees the request IP. | The game can start offline. Confirm Cloudflare request logging and retention even for players who never submit. |
| Submit score | Cloudflare receives the pilot ID, attempt ID, generated callsign, country selection, date, score and landing measurements. Published boards show generated callsigns, flag, score and attempt count. | Explicit submission. Scores contribute to past and aggregate standings. Player-entered nicknames stay local. |
| Enable path sharing | Cloudflare receives future flight results and paths, simulated positions, time, aircraft, mission, airports and device-linked IDs. Radar displays shared flights. | Starts off. Disabling pauses pending uploads. Re-enabling can send the earlier queue. Flights created while off stay private. |
| View personal records | Personal history and eligible personalized rankings supply the pilot ID. | Private IDs and deletion receipts are excluded from public leaderboards. |
| Submit to the server | The backend keeps a dated IP-derived value for anti-abuse controls with game records. | Kept beyond the rate-limit window until removal. Do not mark this processing ephemeral. |
| Choose live weather | Open-Meteo receives simulated airport and route coordinates, with request IP. The game does not use device location. | Manual weather avoids this request. Open-Meteo describes troubleshooting logs retained for up to 90 days in its [terms](https://open-meteo.com/en/terms). |
| Share, export or email | The player chooses the destination in the system share or mail app. Support receives the sender's address and details they send. | The game does not automatically upload exports or support mail. Review mailbox retention. |

**Removal.** On the same installation, use My logbook → Recording & privacy → Remove my shared data while online. The server checks the saved pilot ID and an unpublished attempt receipt. It deletes matching flight, journey and callsign rows in the active database. Clear local storage only after removal. Lost receipts may prevent verification. Previously shared files and provider backups have separate retention. This is a record removal flow. The game creates no sign-in account.

## Apple App Privacy

Answer Yes to collection. The packaged privacy manifest declares the following types linked to the device, used for app functionality and excluded from tracking. Optional score publication and opt-in sync are core features whose data flows must be considered. See [Apple’s disclosure definitions](https://developer.apple.com/app-store/app-privacy-details/).

| Type in the manifest | Use |
|---|---|
| Device ID | Installation identifier used to match submissions, history and deletion. |
| Gameplay Content | Scores, attempts, flight records, achievements measured during play and simulated path samples. |
| Product Interaction | Mission choices, outcomes and session activity reflected in uploads. |
| Other Data Types | Country selection, simulated flight inputs and network-derived rate-limiting data. |

No advertising identifier, ad network or tracking SDK is integrated. Check the final archive's privacy report, including required-reason APIs. Revisit User ID if introducing an account or identity across devices. Reassess the support-mail flow if adding an in-app form. Verify provider collection and treatment of network data before publishing.

## Google Play Data safety

Proposed console answers under [Data safety guidance](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) and [User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) follow. Collection and third-party sharing are separate questions.

| Type | Collected | Purpose |
|---|---|---|
| Device or other IDs | Yes. The pilot ID accompanies submissions, personalized reads and history. Treat provider network identifiers as required if retained for all online launches. | App functionality and fraud prevention. |
| App activity → Other actions | Yes, optional and retained. Gameplay scores, attempted landings, outcomes and shared simulated tracks. | App functionality and verification. |
| App activity → App interactions | Yes, optional for the mission choices and sessions in uploaded logs. Check server analytics separately. | App functionality. |
| Personal info → Other info | Conservatively include the optional country/flag sent with a published score. | App functionality. |

- Online requests use HTTPS. The game requests no GPS, camera, contacts, microphone or advertising ID. A simulated crash is a gameplay outcome. No device crash reporting SDK is integrated. Review any IP-derived physical location processing by providers independently.
- No player data is sold. Confirm Cloudflare acts as a service provider and review Open-Meteo's own use before answering sharing. Apply the user-directed transfer exception only where the recipient and purpose are reasonably clear. Public standings and radar expose the fields above to other players. Do not mark the app as collecting no data.
- A player can request record deletion. The privacy URL above explains the in-app route and the lost-receipt support process. The game has no login or account creation. No independent mobile security certification is claimed.
- Reconcile country classification with its actual use as a player-selected flag. No physical location is inferred in the game code. Update responses if provider settings, SDKs, monetization or account features change.

## Content and distribution

The game depicts fictional civil and naval aviation with non-graphic accidents, warning sounds and fire or smoke effects. The jet has no weapons or combat gameplay. No open chat, public free-text nickname, loot boxes, gambling, real currency, subscription, in-app purchase or ads are integrated. Players can publish generated callsigns, flags and simulated flight records. Include that functionality when completing interactive-content questions. Answer age and target-audience questionnaires using actual content, release regions and publisher intent. This document assigns no rating.

Confirm distribution rights for bundled maps, scenery, fonts and audio using the [credits](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/credits.html). Preserve attribution. Confirm eligibility for [Open-Meteo’s noncommercial free service](https://open-meteo.com/en/terms) and its quotas before launch. Commercial use needs appropriate provider terms. Check publisher identity, contact and applicable trader requirements before selecting release countries.

## Code evidence

Inspect `public/app.js` (board and score), `public/recorder.js` (queue, consent, deletion), `public/live.js` (weather), `functions/api.js`, `functions/log.js`, `functions/erase25.js`, `mobile/native.js`, both native application sources and `mobile/ios/FinalArc/PrivacyInfo.xcprivacy` in the project.
