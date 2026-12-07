# Installed mobile apps

The mobile editions are native Android and iOS applications using Capacitor
to reuse the existing Freezlit study interface. All HTML/CSS/JavaScript ships
inside the app. There is no hosted app URL in the native configuration, and
no service worker or IndexedDB storage in these builds.

Cards, images, progress, and drafts save to private app-owned files:

- Android: `files/Freezlit/library.json`, written with Android AtomicFile.
- iOS: `Library/Application Support/Freezlit/library.json`, using the existing
  native Mac LibraryStore with atomic writes and private file permissions.

Both retain the preceding saved library and reject stale saves. Images are
deduplicated inside the portable JSON format. Existing Windows/Mac JSON
exports can be imported through the system file picker. Export opens the
native save picker; speech uses the system speech engine. The 100 MB library
limit and 8 MB image limit still apply. System speech voices may need a
download before working offline.

Deleting Safari/Chrome website data does not remove the native library.
Uninstalling the app or clearing its app data can remove it, as with other
installed apps. Keep exported backups. There is no automatic device sync.

## Android

The first [Android preview](https://github.com/parm2006/freezlit/releases/tag/android-preview-1)
provides a locally signed APK and SHA-256 checksum. It is an installed app,
with all study files bundled and native private-file storage. Physical-device
and native file-picker/speech checks remain necessary before a stable release.

Requires Node.js 22+, JDK 21, and Android SDK 36 with build tools. Android 7+
with an updated Android System WebView is the minimum. Build from the repository root:

```sh
npm ci
npm run sync:android
cd mobile/android
./gradlew assembleDebug
```

The installable development APK is
`mobile/android/app/build/outputs/apk/debug/app-debug.apk`. Debug APKs are for
testing; a fresh CI debug signing key does not provide a stable public update
identity. A public APK needs a persistent release key, higher version codes
for updates, and native device checks. Never commit signing keys/passwords.
Keep the same app ID and release signing identity so updates preserve data.

`Installed mobile apps` in GitHub Actions builds the APK and runs native
storage and WebView bridge tests in an Android emulator with Wi-Fi and mobile
data disabled. The tests exercise first boot from bundled files, card flips,
image edits, saves, rejected writes, and activity recreation. Download the
`Freezlit-Android` artifact only after a successful run. CI also produces
`app-release-unsigned.apk` for local signing.

On this Windows development machine, release signing uses
`scripts/sign-android.ps1`. Pass the unsigned APK, Google's `apksigner.jar`,
and the installed JDK's `keytool.exe`. The script creates or reuses a local
RSA key in ignored `.private/`, keeps its password encrypted with Windows
DPAPI, verifies the signed APK, and writes SHA-256 checksums under
`dist/mobile/`. No private signing credentials are uploaded to GitHub.
Back up the key and its password securely; DPAPI recovery is tied to this
Windows account. Publishing only the signed APK and checksum does not
publish the private key. Subsequent releases must reuse that key and
increment Android's `versionCode`.

## iPhone / iPad

Requires iOS 16+ on the device, and a Mac with Xcode 26+, Node.js 22+, and XcodeGen to build. Capacitor is pinned
to 8.6.3 through Swift Package Manager.

```sh
npm ci
npm run build:mobile
xcodegen generate --spec mobile/ios/project.yml
open mobile/ios/Freezlit.xcodeproj
```

Choose an iPhone simulator and run the Freezlit scheme. The project reuses
the same native storage tests as the Mac edition and runs the shared native
mobile smoke script inside WKWebView. CI also builds an unsigned device app.

The [native workflow](https://github.com/parm2006/freezlit/actions/runs/47728420090)
passed Android offline instrumentation tests, all nine iOS native/simulator
tests, and the unsigned iPhone device build. These checks used an Android
API 35 emulator and the hosted iPhone simulator, not physical phones.

An unsigned app is not an installable public iPhone download. For a physical
device, select the owner's Apple development team and configure signing.
For public users, configure Apple Developer Program signing and App Store
Connect, then upload a signed archive for TestFlight/App Store review. Those
account/signing steps are not supplied by GitHub Pages. No store acceptance
is implied by simulator tests or an unsigned device build.

## Icons and retained browser edition

App icons derive from `web/icon.svg`. Regenerate them with
`node scripts/render-mobile-icons.mjs` using the installed Playwright browser.
The old browser edition remains at `/app/` for users to export existing data;
the download homepage no longer presents it as the mobile app. Existing
browser libraries are not silently migrated into native app storage: export
JSON and import it in the installed app.
