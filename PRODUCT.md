# freezlit

## Platform
Windows desktop window, native macOS shell, and installable mobile web frontend for iPhone and Android.

## Stack
Shared vanilla HTML/CSS/JavaScript. Windows uses Python and pywebview; macOS uses AppKit/WKWebView; the standalone web build uses IndexedDB and a service worker.

## Users and purpose
Individuals making and studying local text/image decks. Combine scheduled recall with varied practice and tests. Share decks through exported files; no account required.

## Constraints
Local storage, desktop packaging, touch-friendly mobile UI, and offline study. Support either question direction. Exact parity with every Anki/Quizlet feature is not established. Feature evidence and limits live in FEATURES.md.

## Visual commitment
Quiet cream and green notebook interface, clear mode navigation and readable study cards. User requested basic and pleasant.

## Supported platform

Windows releases remain available through the GitHub Pages installer homepage. Mac native tests, universal build, release-app smoke tests, and ZIP/DMG packaging pass on the hosted macOS runner; downloads are workflow artifacts, with no new Mac GitHub Release published. The mobile web edition is published under the site's /app/ path; native iOS/Android packages and store listings are not implemented. JSON backups transfer data between devices; there is no automatic synchronization. Linux desktop packaging is not maintained.
