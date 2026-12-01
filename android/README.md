# EduPro for Android

A small Android app (a **Trusted Web Activity**) that opens the EduPro
website full-screen, with the EduPro icon and blue status bar. Because it
shows the live site, website updates reach the app at once; a new APK is
only needed to change the app itself (icon, name, address).

- App id: `com.edupro.school`
- Opens: `https://edupro-a0nc.onrender.com/` (set `eduproHost` in `gradle.properties`)
- The site proves the app is its own with `client/public/.well-known/assetlinks.json`
  (app id + the signing key's SHA-256 fingerprint). With it, the app opens with
  no browser bar; without it (or with another key), Chrome shows a small address bar.

## Getting the APK
- **GitHub:** Actions → *Android app* → latest run → Artifacts → `edupro-android-apk`.
  It runs on every push to `main` that touches `android/`, or by hand (*Run workflow*).
- **Locally:** JDK 17+ and the Android SDK (platform 34), then
  `cd android && ./gradlew assembleRelease` → `app/build/outputs/apk/release/app-release.apk`.

## Signing (keep the key safe)
Every version must be signed with the **same key**, or phones refuse the update
and the site's `assetlinks.json` no longer matches. The key is never committed.
Builds read it from environment variables (in GitHub, repository secrets):

| Variable | |
| --- | --- |
| `ANDROID_KEYSTORE_FILE` (local) / `ANDROID_KEYSTORE_BASE64` (GitHub secret) | the `.jks` file |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | its passwords and alias |

If the key changes, update the fingerprint in `assetlinks.json`
(`keytool -list -v -keystore your.jks -alias edupro`).

## Installing on a phone
Copy the APK to the phone and open it. Android asks to allow installs from
that app (Files, Chrome, WhatsApp…) the first time. To publish on Google Play,
upload the same app signed with this key (Play may ask for an `.aab`:
`./gradlew bundleRelease`).
