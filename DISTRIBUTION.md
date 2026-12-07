# Distribution

The mobile distribution plan is installed Android and iPhone apps. The
existing study interface is bundled inside each native app, with libraries
in app-owned private files. GitHub Pages is the download/instructions page;
it does not host the installed app's UI or library. See
[mobile/README.md](mobile/README.md) for the projects, storage, and build commands.

Android uses a signed APK. Release signing is local: the private key and
password are not uploaded to GitHub. iPhone public distribution still needs
Apple signing and TestFlight/App Store setup. Native build verification and
public release availability are separate milestones.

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

## Native distribution choices

| Route | iPhone | Android | Recommendation |
| --- | --- | --- | --- |
| HTTPS / GitHub Pages PWA | Legacy browser edition | Legacy browser edition | Retained for existing backups; not the mobile-app distribution plan. |
| GitHub Release download | An IPA download alone is not a general public install route. Signing and Apple's eligible distribution channels still apply. | A release-signed APK can be downloaded and installed with unknown-app permission; signing keys and updates must be managed. | Current Android plan; native project and local signing are implemented. |
| TestFlight | Apple beta distribution, paid developer membership, beta review for external testing; builds expire after 90 days. | Not applicable. | Useful for testing a future native iOS package, not permanent distribution. |
| App Store / Google Play | Native package, Apple signing, developer account, review, listing/privacy information. | Native package, Play developer account, signing, testing/review and listing requirements. | Store publication is separate from the native build and requires account setup. |

The Apple Developer Program is currently USD 99/year (regional pricing and
eligible waivers apply). Regional alternative iOS marketplaces and web
distribution have their own eligibility and notarization rules; hosting an
IPA on GitHub does not bypass those rules. Android also has evolving
developer-verification requirements for distribution outside Google Play.
Check the linked official rules before starting a native release.

The Android and iOS shells now reuse the study UI with native file storage,
export pickers, and speech. The interface ships in the binary. Signing,
real-device checks, and store review remain separate requirements. The Mac
AppKit shell does not run on iOS; iOS has its own UIKit/Capacitor project.
Store acceptance cannot be assumed from an emulator/simulator build.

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
