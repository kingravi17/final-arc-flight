# Final Arc daily production

The [game](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=outlook) reads a rolling [three-day outlook](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/api/outlook). A Cloudflare trigger advances the window at 00:01 UTC. The Worker also checks the UTC day on reads. Each date gets one locked airport and simulated conditions for everyone. A new run cannot change the challenge seed.

## Cloud workflow

The [daily workflow](https://github.com/kingravi17/final-arc-flight/actions/workflows/daily.yml) checks the window at 00:17, 08:17 and 16:17 UTC. It also checks at 27 minutes past every fourth hour UTC, starting at 00:27. GitHub may delay or skip a scheduled trigger. Each automatic run waits for the previous one and checks live coverage again before requesting a GPU. The Actions summary shows the trigger, planned date and any verified publication. It fills one missing date per run, starting with uncovered days. If all three dates are ready, the render and publish jobs are skipped. Manual dispatch uses the same checks. Set `require_gpu` to refuse CPU fallback, and `flight_date` to select one pending date. If a job outlasts the wait, `resume_version` checks that Kaggle version for the same input without submitting new work. Set `cpu_check` with a pending date for a separate CPU-only verification. Choose a different date from any active GPU release. Scheduled and GPU-only runs allow up to 125 minutes for queueing and transfer. Manual runs with CPU fallback allow up to 45 minutes. Queued time does not require an allocated GPU. Reconnecting requires the original date and GPU-only mode and never requests an additional GPU. The identity check sends an empty unsigned payload with a valid short-lived identity and expects rejection for its zero size. The accelerator session itself stays capped at ten minutes. Each job uses a standard Linux runner for the public main branch. No persistent computer or paid GPU is required.

1. The producer compares the hosted game files to the checked-out renderer and verifies a simulated flight with server scoring. It fetches mapped geometry, runway coordinates and licensed photographic ground data for the selected airport. The data sources and dates accompany each release.
2. The optional secret `KAGGLE_API_TOKEN` goes only to the submission step. It creates or updates one private Final Arc input dataset and one private T4 script on the authenticated Kaggle account. Only licensed scenery data and the rendering program are sent. The GPU script has internet disabled and a 600-second session limit. It computes 3D contact shading from extruded footprints and a perspective inspection image. The flight and flyover both use the processed aerial texture and 3D city geometry. The game draws moving scenes in WebGL. The video uses the game camera on the runner. Software capture uses the adaptive 864 × 486 scene with a native 1280 × 720 caption composite at 24 fps. Live gameplay renders separately on each device. This is a reconstruction with estimated heights and procedural surfaces, not a live photogrammetric scan.
3. If the GPU quota, account or service is unavailable, the standard runner executes the same map renderer on CPU. The log and the published sources identify the renderer. If source, render or gameplay checks fail, the date stays unpublished and the next check retries. A working earlier pack remains available at its original URL.
4. A separate publishing job verifies the checked bundle, obtains short-lived GitHub identities for staging and activation, reads back every file, checks video seeking and verifies the released ID. The Worker only accepts the pinned repository IDs, branch, workflow, event, date, operation and content digest. The workflow has no Cloudflare account key. Only scenery is uploaded. It cannot deploy Worker code or read the player database.
5. Check `cloudDates` and `packs` in the outlook. The renderer is in `/scenery/{date}/{id}/sources.json` under `processing.renderer`. Historic releases without this field came from the earlier producer. Published identifiers are immutable.

## Operations

Keep the repository public and protect write access to main and workflows. The Kaggle credential has account-level privileges. Rotate it at [Kaggle](https://www.kaggle.com/settings/api) and update [Actions secrets](https://github.com/kingravi17/final-arc-flight/settings/secrets/actions). Never add it to a checkout, artifact or command line. Preventing charges takes priority over obtaining a GPU. No paid runner or paid fallback is configured.

GitHub [scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) may be delayed and can be disabled after 60 days without repository activity. Re-enable in Actions if needed. A successful no-op means all three cloud releases already exist. Check failures in the run log, then use Run workflow on main. No calendar rebuild or desktop process is necessary.

```sh
gh workflow run daily.yml --ref main
gh run list --workflow daily.yml --limit 5
node cloud40.mjs plan
npm run build
```

For isolated offline tests with Node 24.15 and Python 3.11, install the wheels in scenery39-requirements.txt. Run `python -B -m unittest stage38_test kaggle40_test`. The extra renderer tests in gpu40_test require PyTorch. The hosted publishing gate requires a real GitHub Actions identity and rejects a local login. Use local tests for mock publication.

## Rankings

[Names](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=names) group exact public nicknames and selected flags. [Countries](https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/refresh?mission=countries) group only opted-in flights using the approximate connection country supplied by Cloudflare at upload. These views support total points for countries and arithmetic averages across eligible contributed flights. A shared crash counts as one attempt and zero points. Abandoned flights have no result. Only positive results can rank. Older private flights are never assigned a location. A VPN can change which country receives a contribution. Offline mode labels saved flags separately.
