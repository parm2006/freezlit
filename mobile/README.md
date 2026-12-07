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

Requires Node.js 22+, JDK 21, and Android SDK 36 with build tools. Android 7+
is the minimum. Build from the repository root:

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
`Freezlit-Android-Test` artifact only after a successful run.

## iPhone / iPad

Requires a Mac with Xcode 26+, Node.js 22+, and XcodeGen. Capacitor is pinned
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
