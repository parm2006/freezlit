import XCTest
import UIKit
import WebKit
@testable import Freezlit

final class MobileBridgeTests: XCTestCase {
    @MainActor
    func testBundledAppAndNativePersistence() async throws {
        let delegate = try XCTUnwrap(UIApplication.shared.delegate as? AppDelegate)
        let controller = try XCTUnwrap(delegate.window?.rootViewController as? StudyController)
        let webView = try XCTUnwrap(controller.webView)
        func call(_ script: String) async throws -> Any {
            do { return try await webView.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page) ?? NSNull() }
            catch { throw NSError(domain: "FreezlitNativeTest", code: 1, userInfo: [NSLocalizedDescriptionKey: String(describing: (error as NSError).userInfo)]) }
        }
        func wait(_ condition: String) async throws {
            let deadline = Date().addingTimeInterval(30)
            while Date() < deadline {
                if (try? await call("return Boolean(\(condition));")) as? Bool == true { return }
                try await Task.sleep(nanoseconds: 100_000_000)
            }
            XCTFail("Native condition timed out: \(condition)")
        }
        try await wait("document.querySelector('.study-card')")
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "native-mobile-smoke", withExtension: "js"))
        let report = try await call(String(contentsOf: url, encoding: .utf8)) as? [String: Any]
        XCTAssertEqual(report?["passed"] as? Bool, true)
        let image: UIImage = try await withCheckedThrowingContinuation { continuation in
            webView.takeSnapshot(with: nil) { image, error in
                if let image { continuation.resume(returning: image) }
                else { continuation.resume(throwing: error ?? NSError(domain: "snapshot", code: 1)) }
            }
        }
        let attachment = XCTAttachment(image: image);attachment.name = "Installed iPhone app";attachment.lifetime = .keepAlways;add(attachment)
        webView.reload()
        try await wait("document.querySelector('h1')?.textContent==='Native phone proof' && document.querySelector('.study-card')")
    }
}
