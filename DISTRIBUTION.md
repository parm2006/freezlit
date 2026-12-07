# Distribution

The first mobile release should be the installable web app (PWA). One HTTPS
link works for iPhone, Android, and desktop browsers. The frontend, study
engine, and backup format are shared with the desktop editions. No account,
Python service, or App Store listing is required for this edition.

## Publish the installer page and mobile web app

1. Commit and push these changes to the repository's default branch.
2. In the repository's **Settings → Pages → Build and deployment**, select
   **GitHub Actions** as the source.
3. Run **Actions → Publish Freezlit website → Run workflow** from that branch.
   It checks the installer page and the app in Chromium and WebKit before deploying.
4. Share the deployment URL returned by the workflow. For this repository,
   the homepage is [parm2006.github.io/freezlit](https://parm2006.github.io/freezlit/),
   with the web app at [parm2006.github.io/freezlit/app/](https://parm2006.github.io/freezlit/app/).
   Both were published and verified on December 6, 2026.

The homepage's **Download for Windows** button uses GitHub's stable latest
asset URL: `https://github.com/parm2006/freezlit/releases/latest/download/FreezlitSetup.exe`.
Keep the `FreezlitSetup.exe` asset name when publishing releases, as the
Windows packaging workflow already does. Draft releases are not downloads
for the public; publish the tested release to make it available.

The workflow is manual so a source push does not silently publish a new
mobile version. Later releases use the same workflow and URL. A custom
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

## Install on a phone

- **iPhone:** open the published link in Safari, tap Share, then **Add to Home
  Screen**. Keep **Open as Web App** enabled when shown. Launch the Home
  Screen app online once before importing your library.
- **Android:** open the link in Chrome and use **Install app** or **Add to
  Home screen** in the menu. Freezlit's Settings also provides an install
  button when Chrome offers the native prompt.
- **Offline:** open Settings and wait for **Ready for offline study** before
  switching to airplane mode. Images, cards, drafts, and progress save to
  IndexedDB. System speech voices may still need internet access.

Install and then import your JSON backup into the installed app. Browser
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

## Native distribution choices

| Route | iPhone | Android | Recommendation |
| --- | --- | --- | --- |
| HTTPS / GitHub Pages PWA | Add to Home Screen | Install from browser | Ship first; implemented in this checkout. |
| GitHub Release download | An IPA download alone is not a general public install route. Signing and Apple's eligible distribution channels still apply. | A release-signed APK can be downloaded and installed with unknown-app permission; signing keys and updates must be managed. | Optional later Android package; not built here. |
| TestFlight | Apple beta distribution, paid developer membership, beta review for external testing; builds expire after 90 days. | Not applicable. | Useful for testing a future native iOS package, not permanent distribution. |
| App Store / Google Play | Native package, Apple signing, developer account, review, listing/privacy information. | Native package, Play developer account, signing, testing/review and listing requirements. | Consider after the PWA has real-device feedback. |

The Apple Developer Program is currently USD 99/year (regional pricing and
eligible waivers apply). Regional alternative iOS marketplaces and web
distribution have their own eligibility and notarization rules; hosting an
IPA on GitHub does not bypass those rules. Android also has evolving
developer-verification requirements for distribution outside Google Play.
Check the linked official rules before starting a native release.

If store distribution becomes necessary, a thin native shell around the
existing offline web bundle can reuse the study UI. That still requires
iOS/Android projects, durable device storage, native file export/import,
signing, real-device tests, and store review. The current Mac AppKit shell
does not run on iOS. Store acceptance cannot be assumed for a web wrapper.

## Mac downloads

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
checks remain separate from that result. On real iPhone and Android
hardware, verify Home Screen installation, first online launch, airplane
mode reopen, image picking, keyboard editing, speech, backup export/import,
and an upgrade with an existing library. Automated Chromium/WebKit mobile
emulation complements these checks; it does not replace them.

## Official references (checked December 6, 2026)

- [Apple: install a website on the Home Screen](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios)
- [Google: use web apps on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid)
- [GitHub: configure Pages publishing](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Android: alternative distribution](https://developer.android.com/distribute/marketing-tools/alternative-distribution)
- [Android: developer verification](https://developer.android.com/developer-verification)
- [Apple: program enrollment and fees](https://developer.apple.com/help/account/membership/program-enrollment/)
- [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Apple: web distribution in the EU](https://developer.apple.com/support/web-distribution-eu/)
