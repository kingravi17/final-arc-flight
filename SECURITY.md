# Security

Please report suspected issues privately to the contact in [Support](public/support.html). Include the version, device, steps and expected behavior. Do not include account credentials, private pilot IDs, score deletion receipts, private keys or raw flight logs. Avoid posting security issues in public comments or testing against the shared production leaderboard.

The online game accepts optional score and flight submissions. Treat each device identity and its unpublished receipts as private. Keep server credentials, signing keys, local caches, personal data, console exports and private deployment configuration outside Git. Test changes with the local Worker and synthetic data. Run `npm.cmd run build` and check staged changes with a secret scanner before publishing.

The GitHub Pages edition has local-only scores. Publish only the output of `portable25.py` on that branch. The browser uses generated artwork and data bundled with the release. Weather requests may contact Open-Meteo when enabled.
