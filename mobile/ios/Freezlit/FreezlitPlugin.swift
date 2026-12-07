import Capacitor
import AVFoundation
import UniformTypeIdentifiers
import UIKit

@objc(FreezlitPlugin)
public final class FreezlitPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "FreezlitPlugin"
    public let jsName = "Freezlit"
    public let pluginMethods: [CAPPluginMethod] = ["loadLibrary", "saveLibrary", "exportLibrary", "speak", "cancelSpeech"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    private let queue = DispatchQueue(label: "freezlit.mobile-storage")
    private let speech = AVSpeechSynthesizer()
    private var exportCall: CAPPluginCall?

    private func trusted(_ call: CAPPluginCall) -> Bool {
        guard let url = bridge?.webView?.url, url.scheme == "capacitor", url.host == "localhost" else {
            call.reject("Only the bundled app can use its local files."); return false
        }
        return true
    }

    private func store() throws -> LibraryStore { try LibraryStore(directory: LibraryStore.applicationDirectory()) }

    @objc func loadLibrary(_ call: CAPPluginCall) {
        guard trusted(call) else { return }
        queue.async {
            do {
                let snapshot = try self.store().loadSnapshot()
                call.resolve(["library": snapshot.library.map { $0 as Any } ?? NSNull(), "revision": snapshot.revision])
            } catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func saveLibrary(_ call: CAPPluginCall) {
        guard trusted(call) else { return }
        guard let library = call.getObject("library"), let expectedRevision = call.getString("expectedRevision") else { call.reject("A library and revision are required."); return }
        queue.async {
            do { let revision = try self.store().save(library, expectedRevision: expectedRevision); call.resolve(["ok": true, "revision": revision]) }
            catch LibraryError.conflict { call.resolve(["ok": false, "code": "conflict"]) }
            catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func exportLibrary(_ call: CAPPluginCall) {
        guard trusted(call) else { return }
        guard exportCall == nil, let controller = bridge?.viewController, controller.presentedViewController == nil else { call.reject("Close the current file picker first."); return }
        guard let library = call.getObject("library") else { call.reject("A library is required."); return }
        exportCall = call
        queue.async {
            do {
                let store = try self.store(), data = try store.encode(library, enforceLimit: false)
                let directory = FileManager.default.temporaryDirectory.appendingPathComponent("FreezlitExports", isDirectory: true)
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                let rawName = call.getString("name") ?? "freezlit-library.json"
                var name = String((rawName as NSString).lastPathComponent.prefix(180))
                if !name.hasSuffix(".json") { name += ".json" }
                let url = directory.appendingPathComponent(name)
                try store.writePrivate(data, to: url)
                DispatchQueue.main.async {
                    let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
                    picker.delegate = self
                    controller.present(picker, animated: true)
                }
            } catch {
                DispatchQueue.main.async { self.exportCall = nil; call.reject(error.localizedDescription) }
            }
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        exportCall?.resolve(["ok": true]); exportCall = nil
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        exportCall?.resolve(["cancelled": true]); exportCall = nil
    }

    @objc func speak(_ call: CAPPluginCall) {
        guard trusted(call) else { return }
        guard let text = call.getString("text"), text.count <= 50000 else { call.reject("Speech needs text shorter than 50,000 characters."); return }
        DispatchQueue.main.async {
            self.speech.stopSpeaking(at: .immediate)
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = AVSpeechSynthesisVoice(language: call.getString("language") ?? "en-US")
            utterance.rate = .init(0.45)
            self.speech.speak(utterance); call.resolve()
        }
    }

    @objc func cancelSpeech(_ call: CAPPluginCall) {
        guard trusted(call) else { return }
        DispatchQueue.main.async { self.speech.stopSpeaking(at: .immediate); call.resolve() }
    }
}
