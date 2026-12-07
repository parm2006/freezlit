# freezlit

## Platform
Windows desktop window, native macOS shell, and an installed Android phone app reusing the study interface.

## Stack
Shared vanilla HTML/CSS/JavaScript. Windows uses Python and pywebview; macOS uses AppKit/WKWebView; Android uses Capacitor with native private-file storage, native export pickers, and system speech. The interface ships inside each app.

## Users and purpose
Individuals making and studying local text/image decks. Combine scheduled recall with varied practice and tests. Share decks through exported files; no account required.

## Constraints
Local storage, desktop packaging, touch-friendly mobile UI, and offline study. Support either question direction. Exact parity with every Anki/Quizlet feature is not established. Feature evidence and limits live in FEATURES.md.

## Visual commitment
Quiet cream and green notebook interface, clear mode navigation and readable study cards. User requested basic and pleasant.

## Supported platform

Windows releases remain available through the GitHub Pages installer homepage. Mac native tests, universal build, release-app smoke tests, and ZIP/DMG packaging pass on the hosted macOS runner; a verified Mac preview DMG/ZIP is published on GitHub Releases. Native Android offline tests pass. A locally signed Android preview APK is published. iOS support has been dropped. The previous browser edition remains at /app/ for library export, without being promoted as the mobile app. JSON backups transfer data between devices; there is no automatic synchronization. Supported platforms are Windows, macOS, and Android phones; iPhone/iPad and Linux are not supported.
