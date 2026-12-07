# Distribution

Supported platforms are Windows, macOS, and Android phones. iPhone/iPad
support has been dropped. All three supported editions keep libraries on
the device and work offline. GitHub Pages hosts download instructions;
it does not host the installed apps' UI or library.

Windows uses the EXE installer, macOS uses a native app packaged as ZIP/DMG,
and Android uses a signed APK. No App Store publication or periodic user
signing refresh is required for these distribution routes. Android signing
is local: the private key and password are not uploaded to GitHub. See
[mobile/README.md](mobile/README.md) for Android builds and storage.

## Publish the installer page

1. Commit and push these changes to the repository's default branch.
2. In the repository's **Settings → Pages → Build and deployment**, select
   **GitHub Actions** as the source.
3. Run **Actions → Publish Freezlit website → Run workflow** from that branch.
   It checks the installer page and retained browser build before deploying.
4. Share the deployment URL returned by the workflow. For this repository,
   the homepage is [parm2006.github.io/freezlit](https://parm2006.github.io/freezlit/),
   with the previous browser edition retained at `/app/` so existing users
   can export data. It is no longer offered as the mobile installation path.

The homepage's **Download for Windows** button uses GitHub's stable latest
asset URL: `https://github.com/parm2006/freezlit/releases/latest/download/FreezlitSetup.exe`.
Keep the `FreezlitSetup.exe` asset name when publishing releases, as the
Windows packaging workflow already does. Draft releases are not downloads
for the public; publish the tested release to make it available.

The workflow is manual so a source push does not silently publish a new
website version. Later releases use the same workflow and URL. A custom
HTTPS domain or another static host can serve the same `dist/site/` files.
Never upload desktop libraries or the repository's build/test data.

For the full website: `npm ci`, then `npm run build:site`. Serve `dist/site/`
to preview the installer homepage and `/app/`; run `npm run test:site` to
check the page and download link. The standalone PWA build remains available
with `npm run build:web`. To run the app's browser
checks: `npx playwright-core install chromium webkit`, then set
`FREEZLIT_TEST_WEBKIT=1` and run `npm run test:mobile`. Linux runners also
need browser system dependencies (`install --with-deps`). Windows uses the
installed Edge browser for Chromium checks.

## Retained browser edition and data transfer

The former browser edition is retained for existing users to export a JSON
backup and import it into an installed app. Its IndexedDB library and service
worker are separate from the native mobile editions. Native apps bundle all
study files and save to native private storage from their first launch.

For users of that legacy browser edition: browser
tabs, Home Screen apps, private browsing, different browsers, and different
devices may have separate storage. This edition does not synchronize them.
Use Export library and Import cards to transfer a JSON backup, including
images and progress. Browser storage capacity varies; the app also enforces
a 100 MB library limit. Clearing site data or removing the app may erase
its library. Keep exported backups outside browser storage.

The service worker caches only the app files, scoped to the deployment
directory. A new version waits for old app windows/tabs to close before
activating, so an update does not replace scripts during a study session.
Reopen online to download updates, close all Freezlit windows, then reopen.

## Native distribution

| Platform | Download | Status |
| --- | --- | --- |
| Windows | Latest GitHub Release EXE installer | Published; the homepage tracks the latest stable installer. |
| macOS | Native universal ZIP/DMG | Verified preview published on GitHub Releases. Ad hoc signed and not notarized. |
| Android phones | GitHub Release APK | Signed preview published; users allow installation from their browser/file manager. |

The Android shell bundles the shared study UI with native private-file
storage, export pickers, and speech. Future APK updates must reuse the
existing signing key and increment the version code. Check Android's
current alternative-distribution and developer-verification requirements
before publishing future releases. Store publication is outside the plan.

## Mac downloads

[Download the Mac DMG](https://github.com/parm2006/freezlit/releases/download/mac-preview-1/Freezlit-macOS.dmg). The installer homepage has one direct
Mac download button. Open the DMG, drag Freezlit to Applications, and launch it.
The [release page](https://github.com/parm2006/freezlit/releases/tag/mac-preview-1) also includes a ZIP and SHA-256 checksums.

For future builds:

Run **macOS build and native checks** in GitHub Actions. Only use ZIP/DMG
artifacts from a successful run with a passing `native-proof.json`. Attach
the ZIP, DMG, and SHA-256 checksums to a GitHub Release. See
[macos/README.md](macos/README.md) for source build and Gatekeeper details.
These builds are ad hoc signed; Developer ID signing and notarization are
not configured. Actual launch on both Intel and Apple Silicon Macs should
be checked before advertising both as runtime verified.

## Release checks still needed

Native Mac checks [passed on the hosted macOS runner](https://github.com/parm2006/freezlit/actions/runs/47723771921)
on December 6, 2026, including release-app smoke tests and universal packaging.
Real-device launch checks on both Mac architectures and Gatekeeper/notarization
checks remain separate from that result. On real Android
hardware, verify Home Screen installation, first online launch, airplane
mode reopen, image picking, keyboard editing, speech, backup export/import,
and an upgrade with an existing library. Automated Chromium/WebKit mobile
emulation complements these checks; it does not replace them.

## Official references (checked December 6, 2026)

- [Google: use web apps on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)
- [GitHub: configure Pages publishing](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Android: alternative distribution](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
- [Android: developer verification](https://developer.android.com/developer-verification)
- [Apple: opening Mac apps downloaded outside the App Store](https://support.apple.com/en-us/102445)
