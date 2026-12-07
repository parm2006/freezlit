import UIKit
import Capacitor
import WebKit

final class StudyController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(FreezlitPlugin()) }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.backgroundColor = UIColor(red: 0.965, green: 0.961, blue: 0.937, alpha: 1)
        window.rootViewController = StudyController()
        window.makeKeyAndVisible(); self.window = window
        return true
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        guard let controller = window?.rootViewController as? StudyController, let webView = controller.webView else { return }
        var task = UIBackgroundTaskIdentifier.invalid
        task = application.beginBackgroundTask { if task != .invalid { application.endBackgroundTask(task); task = .invalid } }
        Task { @MainActor in
            _ = try? await webView.callAsyncJavaScript("return await window.freezlitFlushPendingWork?.();", arguments: [:], in: nil, contentWorld: .page)
            if task != .invalid { application.endBackgroundTask(task); task = .invalid }
        }
    }
}
