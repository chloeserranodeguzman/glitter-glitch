// The Mac app: one window that shows this repository's page.
// The page comes from a small server that only this Mac can reach, so everything a normal
// browser allows (saved data, microphone, video) works here too.
// The settings are in Info.plist, written by the Update file in the folder above.

import AVFoundation
import Cocoa
import Network
import WebKit

func setting(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }
let appName = setting("CFBundleName")
let port = UInt16(setting("AppPort")) ?? 0
let home = URL(string: "http://127.0.0.1:\(port)/")!

func stop(_ why: String) -> Never {
    if checkFile != nil { print("CHECK failed: \(why)"); exit(1) }
    let alert = NSAlert()
    alert.messageText = "\(appName) could not start"
    alert.informativeText = why
    alert.runModal()
    exit(1)
}

/// `--check picture.png` opens the page, saves a picture of it, says what works and quits.
let checkFile: String? = CommandLine.arguments.firstIndex(of: "--check").flatMap {
    CommandLine.arguments.indices.contains($0 + 1) ? CommandLine.arguments[$0 + 1] : nil
}

// MARK: - Files, for apps that are only a page

final class FileServer {
    private let root: URL
    private let listener: NWListener
    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "json": "application/json", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp",
        "gif": "image/gif", "mp4": "video/mp4", "mp3": "audio/mpeg", "pdf": "application/pdf", "ttf": "font/ttf", "woff2": "font/woff2",
    ]

    init(root: URL, ready: @escaping () -> Void, failed: @escaping () -> Void) throws {
        self.root = root.resolvingSymlinksInPath()
        let options = NWParameters.tcp
        options.allowLocalEndpointReuse = true
        options.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!)
        listener = try NWListener(using: options)
        listener.stateUpdateHandler = { state in
            switch state {
            case .ready: ready()
            case .failed, .waiting: failed()
            default: break
            }
        }
        listener.newConnectionHandler = { [weak self] connection in
            connection.start(queue: .global())
            self?.read(connection, Data())
        }
        listener.start(queue: .main)
    }

    private func read(_ connection: NWConnection, _ soFar: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, done, error in
            let all = soFar + (data ?? Data())
            if let end = all.range(of: Data("\r\n\r\n".utf8)) {
                self.answer(connection, String(decoding: all[..<end.lowerBound], as: UTF8.self))
            } else if error != nil || done || all.count > 100_000 {
                connection.cancel()
            } else {
                self.read(connection, all)
            }
        }
    }

    private func answer(_ connection: NWConnection, _ request: String) {
        let lines = request.components(separatedBy: "\r\n")
        let first = lines[0].split(separator: " ")
        func send(_ status: String, _ headers: [String], _ body: Data) {
            let head = (["HTTP/1.1 \(status)", "Content-Length: \(body.count)", "Connection: close", "Cache-Control: no-cache",
                         "X-Content-Type-Options: nosniff"] + headers).joined(separator: "\r\n") + "\r\n\r\n"
            let content = Data(head.utf8) + (first.first == "HEAD" ? Data() : body)
            connection.send(content: content, completion: .contentProcessed { _ in connection.cancel() })
        }
        guard first.count >= 2, first[0] == "GET" || first[0] == "HEAD",
              let path = first[1].split(separator: "?", omittingEmptySubsequences: false).first.flatMap({ String($0).removingPercentEncoding })
        else { return send("400 Bad Request", [], Data()) }

        var file = root.appendingPathComponent(path).standardizedFileURL.resolvingSymlinksInPath()
        if path.hasSuffix("/") { file.appendPathComponent("index.html") }
        guard file.path.hasPrefix(root.path + "/"), let body = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            return send("404 Not Found", [], Data("Not found".utf8))
        }
        let type = "Content-Type: " + (Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream")

        // Video only plays if it can be asked for in parts.
        if let range = lines.first(where: { $0.lowercased().hasPrefix("range: bytes=") }) {
            let ends = range.dropFirst("range: bytes=".count).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false).map { Int($0) }
            let from = ends.first.flatMap { $0 } ?? max(0, body.count - (ends.last.flatMap { $0 } ?? 0))
            let to = ends.first.flatMap { $0 } == nil ? body.count - 1 : min(ends.last.flatMap { $0 } ?? body.count - 1, body.count - 1)
            guard ends.count == 2, from >= 0, from <= to else { return send("416 Range Not Satisfiable", ["Content-Range: bytes */\(body.count)"], Data()) }
            return send("206 Partial Content", [type, "Accept-Ranges: bytes", "Content-Range: bytes \(from)-\(to)/\(body.count)"], body.subdata(in: from..<to + 1))
        }
        send("200 OK", [type, "Accept-Ranges: bytes"], body)
    }
}

// MARK: - The window

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var files: FileServer?
    private var node: Process?
    private var shown = false

    func applicationDidFinishLaunching(_: Notification) {
        buildMenu()
        let options = WKWebViewConfiguration()
        options.mediaTypesRequiringUserActionForPlayback = []
        options.preferences.isElementFullscreenEnabled = true
        options.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15"
        web = WKWebView(frame: .zero, configuration: options)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 840),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = appName
        window.contentView = web
        window.minSize = NSSize(width: 420, height: 480)
        window.collectionBehavior = .fullScreenPrimary
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        startServer()
        if checkFile != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 60) { stop("The page did not open within a minute.") } }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_: NSApplication) -> Bool { true }
    func applicationWillTerminate(_: Notification) { node?.terminate() }

    private var busy: String {
        "Another program is using port \(port), which \(appName) needs to find your saved work. If \(appName) is already open or running in Terminal, quit it there and try again."
    }

    private func startServer() {
        let resources = Bundle.main.resourceURL!
        let app = resources.appendingPathComponent("app")
        guard setting("AppKind") == "node" else {
            do {
                files = try FileServer(root: app, ready: { [weak self] in self?.open() }, failed: { [weak self] in stop(self?.busy ?? "") })
            } catch { stop(busy) }
            return
        }
        // This app has its own server, which keeps its files in Application Support.
        let data = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent(appName)
        try? FileManager.default.createDirectory(at: data, withIntermediateDirectories: true)
        let process = Process()
        process.executableURL = resources.appendingPathComponent("node")
        process.arguments = [setting("AppScript")]
        process.currentDirectoryURL = app
        process.environment = ProcessInfo.processInfo.environment.merging(
            ["PORT": String(port), "HOST": "127.0.0.1", "DATA_DIR": data.path]) { _, new in new }
        process.terminationHandler = { [weak self] _ in DispatchQueue.main.async { stop(self?.busy ?? "") } }
        do { try process.run() } catch { stop(error.localizedDescription) }
        node = process
        waitForNode(tries: 100)
    }

    private func waitForNode(tries: Int) {
        URLSession.shared.dataTask(with: home) { [weak self] _, answer, _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                if answer != nil { self?.open() } else if tries > 0 { self?.waitForNode(tries: tries - 1) } else { stop("Its server did not answer.") }
            }
        }.resume()
    }

    private func open() {
        guard !shown else { return }
        shown = true
        web.load(URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    // MARK: What a browser would do

    private func isHome(_ url: URL?) -> Bool { url?.host == home.host && url?.port == home.port }

    func webView(_: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        if let scheme = url.scheme, !["http", "https", "about", "blob", "data"].contains(scheme) {
            if ["mailto", "tel", "spotify"].contains(scheme) { NSWorkspace.shared.open(url) }
            return decisionHandler(.cancel)
        }
        // Links to other sites open in the browser. Sign-in pages, which the page itself moves to, stay here so they can come back.
        if action.targetFrame?.isMainFrame == true, action.navigationType == .linkActivated, isHome(web.url), !isHome(url) {
            NSWorkspace.shared.open(url)
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    func webView(_: WKWebView, createWebViewWith _: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures _: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["http", "https", "mailto"].contains(url.scheme) { NSWorkspace.shared.open(url) }
        return nil
    }

    func webView(_: WKWebView, navigationAction _: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_: WKWebView, navigationResponse _: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_: WKDownload, decideDestinationUsing _: URLResponse, suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.beginSheetModal(for: window) { answer in
            if answer == .OK, let url = panel.url { try? FileManager.default.removeItem(at: url) } // the panel has already asked about replacing
            completionHandler(answer == .OK ? panel.url : nil)
        }
    }

    func webView(_: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame _: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame _: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // macOS still asks once whether the app may use the microphone.
        decisionHandler(origin.host == home.host && type == .microphone ? .grant : .prompt)
    }

    private func dialog(_ text: String, cancel: Bool, field: NSTextField? = nil, done: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = text
        alert.accessoryView = field
        alert.addButton(withTitle: "OK")
        if cancel { alert.addButton(withTitle: "Cancel") }
        alert.beginSheetModal(for: window) { done($0 == .alertFirstButtonReturn) }
    }

    func webView(_: WKWebView, runJavaScriptAlertPanelWithMessage text: String, initiatedByFrame _: WKFrameInfo, completionHandler: @escaping () -> Void) {
        dialog(text, cancel: false) { _ in completionHandler() }
    }

    func webView(_: WKWebView, runJavaScriptConfirmPanelWithMessage text: String, initiatedByFrame _: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        dialog(text, cancel: true, done: completionHandler)
    }

    func webView(_: WKWebView, runJavaScriptTextInputPanelWithPrompt text: String, defaultText: String?, initiatedByFrame _: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        field.stringValue = defaultText ?? ""
        dialog(text, cancel: true, field: field) { completionHandler($0 ? field.stringValue : nil) }
    }

    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        if checkFile != nil { stop(error.localizedDescription) }
        if code != NSURLErrorCancelled, code != 102 { dialog("The page could not be opened. \(error.localizedDescription)", cancel: false) { _ in } }
    }

    func webViewWebContentProcessDidTerminate(_: WKWebView) { web.reload() }

    // MARK: Checking

    func webView(_: WKWebView, didFinish _: WKNavigation!) {
        guard let file = checkFile else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [self] in
            let look = """
            let kept = false; try { localStorage.setItem('mac-check', '1'); kept = localStorage.getItem('mac-check') === '1'; localStorage.removeItem('mac-check') } catch {}
            const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc).map((i) => i.currentSrc)
            const video = document.querySelector('video')
            // Glitter Glitch: does the beat play, and does a song file? Each should reach a loud level within three seconds.
            const loudest = async (start) => {
              start(); let top = 0
              for (let i = 0; i < 30; i++) { await new Promise((d) => setTimeout(d, 100)); if (Sound.source !== 'none') top = Math.max(top, Sound.read(performance.now()).bass) }
              const was = Sound.source; Sound.stop(); return was + ' ' + top.toFixed(2)
            }
            const wave = () => { // four seconds of a low note, as a WAV file
              const n = 176400, v = new DataView(new ArrayBuffer(44 + n * 2)), word = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
              word(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
              v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, n * 2, true)
              for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i / 44100 * 6.283 * 80) * 20000, true)
              const files = new DataTransfer(); files.items.add(new File([v.buffer], 'test.wav', { type: 'audio/wav' }))
              const pick = document.querySelector('#song'); pick.files = files.files; pick.dispatchEvent(new Event('change'))
            }
            const beat = await loudest(() => document.querySelector('#beat').click()), song = await loudest(wave)
            return JSON.stringify({ title: document.title, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, address: location.href, words: document.body.innerText.length, saves: kept, hidden: document.hidden, beat, song,
              microphone: !!navigator.mediaDevices?.getUserMedia, webgl: !!document.createElement('canvas').getContext('webgl'), broken,
              video: video ? video.readyState : null })
            """
            // The picture comes first, so it shows what someone sees before they press anything
            web.takeSnapshot(with: nil) { image, _ in
                guard let tiff = image?.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]),
                      (try? png.write(to: URL(fileURLWithPath: file))) != nil else { stop("No picture could be taken.") }
                self.web.callAsyncJavaScript(look, arguments: [:], in: nil, in: .page) { result in
                    guard case let .success(value) = result else { stop("The page did not answer. \(result)") }
                    print("CHECK \(value)")
                    self.node?.terminationHandler = nil
                    NSApp.terminate(nil)
                }
            }
        }
    }

    // MARK: Menu

    @objc private func goHome() { web.load(URLRequest(url: home)) }
    @objc private func reload() { web.reload() }

    private func buildMenu() {
        let bar = NSMenu()
        func menu(_ title: String, _ items: [(String, Selector, String)?]) {
            let menu = NSMenu(title: title)
            for item in items {
                guard let (name, action, key) = item else { menu.addItem(.separator()); continue }
                menu.addItem(withTitle: name, action: action, keyEquivalent: key)
            }
            let holder = NSMenuItem()
            holder.submenu = menu
            bar.addItem(holder)
        }
        menu(appName, [("About \(appName)", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), nil,
                       ("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), nil, ("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q")])
        menu("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), nil, ("Cut", #selector(NSText.cut(_:)), "x"),
                      ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        menu("View", [("Reload", #selector(reload), "r"), ("Start Page", #selector(goHome), ""), nil,
                      ("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")])
        menu("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Close", #selector(NSWindow.performClose(_:)), "w")])
        bar.items[2].submenu?.items.last?.keyEquivalentModifierMask = [.command, .control]
        NSApp.mainMenu = bar
        NSApp.windowsMenu = bar.items[3].submenu
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
