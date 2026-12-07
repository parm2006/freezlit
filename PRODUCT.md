# freezlit

## Platform
Windows desktop window, native macOS shell, and installed Android/iPhone apps reusing the study interface.

## Stack
Shared vanilla HTML/CSS/JavaScript. Windows uses Python and pywebview; macOS uses AppKit/WKWebView; Android and iOS use Capacitor with native private-file storage, native export pickers, and system speech. The interface ships inside each app.

## Users and purpose
Individuals making and studying local text/image decks. Combine scheduled recall with varied practice and tests. Share decks through exported files; no account required.

## Constraints
Local storage, desktop packaging, touch-friendly mobile UI, and offline study. Support either question direction. Exact parity with every Anki/Quizlet feature is not established. Feature evidence and limits live in FEATURES.md.

## Visual commitment
Quiet cream and green notebook interface, clear mode navigation and readable study cards. User requested basic and pleasant.

## Supported platform

Windows releases remain available through the GitHub Pages installer homepage. Mac native tests, universal build, release-app smoke tests, and ZIP/DMG packaging pass on the hosted macOS runner; downloads are workflow artifacts. Native Android offline tests and nine iOS native/simulator tests pass. A locally signed Android preview APK is published; iPhone public distribution still needs Apple signing and an appropriate distribution channel. The previous browser edition remains at /app/ for library export, without being promoted as the mobile app. JSON backups transfer data between devices; there is no automatic synchronization. Linux desktop packaging is not maintained.
