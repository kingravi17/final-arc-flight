# Final Arc Android upload signing

Final Arc uses a dedicated local upload certificate for Play and a different certificate for sideloaded tests. The Play bundle is signed by the upload key. When the developer account is ready, choose Play App Signing in the new app in Play Console. The store signs the APKs delivered to players. The package name is games.finalarc.flight, subject to availability. Do not upload the test APK or the unsigned AAB.

## Maintainer workflow

Run from the FinalArc project root in Windows PowerShell. The signer uses Windows DPAPI, the current Windows user profile and the pinned Java toolchain from the mobile build. The generated Play upload identity stays outside the checkout and outside the game. No signing keys are included in source or release archives. Do not initialize a replacement identity for an existing application.

```powershell
python -B mobile/release.py
powershell.exe -NoProfile -ExecutionPolicy Bypass -File mobile/Sign-Play.ps1 -Action Sign
powershell.exe -NoProfile -ExecutionPolicy Bypass -File mobile/Sign-Play.ps1 -Action Verify
```

To create a separate identity for a brand new application on a clean machine, run the signer once with `-Action Initialize` after installing the build tools. This refuses to overwrite an existing identity. The original Final Arc application already has an upload key.

## Before the first upload

Keep an encrypted portable backup offline. An ordinary copy of the profile-bound DPAPI file will not unlock the key on another machine. Replace E: with your secure backup volume. Choose a strong, unique password and save it separately in a password manager. The script asks for it twice without echoing it. Keep the resulting file private. Never put it in a repository, ticket or chat.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File mobile/Sign-Play.ps1 -Action Backup -BackupPath E:\FinalArc-upload.p12
```

Upload `mobile/dist/FinalArc-Play.aab` to an internal test track first. The public verification certificate in `mobile/dist/Play-upload.cer` contains no private key. Check Play Console's upload certificate fingerprint after enrollment. Record installation, deep-link, gameplay and update tests from a Play-installed build. See [Google’s signing documentation](https://developer.android.com/studio/publish/app-signing).
