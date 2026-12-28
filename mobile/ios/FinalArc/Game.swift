import UIKit
import WebKit
import UniformTypeIdentifiers

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: "Flight", sessionRole: session.role)
        configuration.delegateClass = FlightScene.self
        return configuration
    }
}

final class FlightScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private func mission(_ contexts: Set<UIOpenURLContext>) -> String? {
        let names = ["carrier","crosswind","storm","wave","drop","turn","scan","glide","energy","qualify","emergency","gear","engine","brakes","flaps","reserve","reject","tower"]
        for context in contexts {
            if let id = names.first(where: { context.url.absoluteString == "finalarcflight://mission/"+$0 }) {
                return id
            }
        }
        return nil
    }
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let active = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: active)
        let flight = FlightController()
        flight.initialMission = mission(options.urlContexts)
        window.rootViewController = flight
        self.window = window
        window.makeKeyAndVisible()
    }
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        if let id = mission(contexts) {
            (window?.rootViewController as? FlightController)?.showMission(id)
        }
    }
    func sceneWillResignActive(_ scene: UIScene) {
        (window?.rootViewController as? FlightController)?.pauseGame()
    }
}

// Serve only immutable, top-level packaged assets. No file URL permissions and no remote executable code.
final class FlightAssets: NSObject, WKURLSchemeHandler {
    static let home = URL(string:"finalarc://localhost/")!
    private let pending = NSLock()
    private var jobs = Set<ObjectIdentifier>()
    private let queue = DispatchQueue(label: "games.finalarc.files", qos: .userInitiated)
    private func finish(_ key: ObjectIdentifier) -> Bool {
        pending.lock()
        defer { pending.unlock() }
        return jobs.remove(key) != nil
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        _ = finish(ObjectIdentifier(task as AnyObject))
    }
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme=="finalarc", url.host=="localhost",
              task.request.httpMethod=="GET", let directory = Bundle.main.resourceURL else {
            task.didFailWithError(URLError(.unsupportedURL))
            return
        }
        let file = url.path == "/" || url.path.isEmpty ? "index.html" : String(url.path.dropFirst())
        guard file.range(of: #"^[A-Za-z0-9_-][A-Za-z0-9_.-]*$"#, options:.regularExpression) != nil else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let local = directory.appendingPathComponent("FlightAssets").appendingPathComponent(file)
        let id = ObjectIdentifier(task as AnyObject)
        pending.lock()
        jobs.insert(id)
        pending.unlock()
        queue.async { [self] in
            let data = try? Data(contentsOf: local, options: .mappedIfSafe)
            DispatchQueue.main.async { [self] in
                guard finish(id) else { return }
                guard let bytes = data else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
                let ext = local.pathExtension.lowercased()
                let known = ["js":"application/javascript","woff2":"font/woff2","webp":"image/webp",
                             "json":"application/json","css":"text/css","html":"text/html","txt":"text/plain"]
                let type = known[ext] ?? UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
                let headers = [
                    "Content-Type":type,
                    "Content-Length":String(bytes.count),
                    "Access-Control-Allow-Origin":"*",
                    "Referrer-Policy":"no-referrer",
                    "X-Content-Type-Options":"nosniff",
                    "Content-Security-Policy":"frame-src 'none'; object-src 'none'; base-uri 'none'; script-src 'self' finalarc: 'unsafe-inline' blob:; connect-src 'self' finalarc: blob: data: https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev https://api.open-meteo.com"
                ]
                guard let response = HTTPURLResponse(url:url,statusCode:200,httpVersion:"HTTP/1.1",headerFields:headers) else {
                    task.didFailWithError(URLError(.badServerResponse)); return
                }
                task.didReceive(response)
                task.didReceive(bytes)
                task.didFinish()
            }
        }
    }
}

// WKUserContentController retains the receiver. Forward weakly to avoid retaining the screen.
final class FlightBridge: NSObject, WKScriptMessageHandler {
    weak var owner: FlightController?
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme=="finalarc",
              message.frameInfo.request.url?.host=="localhost", let body = message.body as? String,
              body.utf8.count<=7_000_000, let bytes=body.data(using:.utf8),
              let values = try? JSONDecoder().decode([String:String].self, from:bytes),
              let type=values["type"], let value=values["value"] else {return}
        owner?.receive(type, value)
    }
}

final class FlightController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var browser: WKWebView!
    var initialMission: String?
    // The scene may receive a second link while the HTML module graph is
    // still loading. Deliver the most recent one after WebKit finishes.
    private var pendingMission: String?
    private var pageReady = false
    func showMission(_ id: String) {
        guard pageReady, let web = browser else {
            pendingMission = id
            return
        }
        // Pass the identifier as data. A false result means the game
        // deliberately rejected the link, e.g. to protect an active flight.
        deliverAfterLoad(id, in: web)
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        pageReady = false
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        if let id = pendingMission {
            pendingMission = nil
            deliverAfterLoad(id, in: webView)
        }
    }
    private func deliverAfterLoad(_ id: String, in web: WKWebView) {
        web.callAsyncJavaScript("return window.arcMission ? window.arcMission(code) : false",
                                arguments: ["code": id], in: nil, in: .page, completionHandler: nil)
    }
    private func loadingFailed(_ error: Error) {
        guard (error as? URLError)?.code != .cancelled, presentedViewController == nil else { return }
        let alert = UIAlertController(title: "Unable to load Final Arc",
                                      message: "Retry the installed game. No internet connection is required.",
                                      preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
            self?.browser.load(URLRequest(url: FlightAssets.home))
        })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        loadingFailed(error)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loadingFailed(error)
    }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(FlightAssets(),forURLScheme:"finalarc")
        let messages=FlightBridge()
        messages.owner=self
        config.userContentController.add(messages,name:"finalarc")
        #if FLIGHT_SMOKE && targetEnvironment(simulator)
        installSmokeProbe(config)
        #endif
        let web = WKWebView(frame:.zero, configuration:config)
        browser=web
        web.navigationDelegate=self
        web.uiDelegate=self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces=false
        web.isOpaque=false
        web.allowsLinkPreview=false
        view.backgroundColor=UIColor(red:9/255.0,green:21/255.0,blue:35/255.0,alpha:1)
        view.addSubview(web)
        web.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo:view.topAnchor),
            web.bottomAnchor.constraint(equalTo:view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo:view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo:view.trailingAnchor)
        ])
        var target = URLComponents(url:FlightAssets.home,resolvingAgainstBaseURL:false)
        target?.fragment = initialMission
        web.load(URLRequest(url:target?.url ?? FlightAssets.home))
    }
    func pauseGame() {
        browser?.evaluateJavaScript("window.dispatchEvent(new Event('blur'))",completionHandler:nil)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url:FlightAssets.home))
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        guard let target=action.request.url,action.targetFrame?.isMainFrame==true else {
            decisionHandler(.cancel)
            return
        }
        if target.scheme=="finalarc" && target.host=="localhost" {decisionHandler(.allow);return}
        if action.navigationType == .linkActivated { outside(target) }
        decisionHandler(.cancel)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message:String,
                 initiatedByFrame frame:WKFrameInfo, completionHandler:@escaping ()->Void) {
        notice(message,completion:completionHandler)
    }
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,
                 initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (Bool)->Void) {
        guard presentedViewController == nil else {completionHandler(false);return}
        let alert = UIAlertController(title:"Final Arc",message:message,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:"Cancel",style:.cancel){_ in completionHandler(false)})
        alert.addAction(UIAlertAction(title:"Continue",style:.default){_ in completionHandler(true)})
        present(alert,animated:true)
    }
    private func notice(_ text:String,completion:@escaping ()->Void = {}) {
        guard presentedViewController == nil else {completion();return}
        let alert = UIAlertController(title:"Final Arc",message:text,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:"OK",style:.default){_ in completion()})
        present(alert,animated:true)
    }
    private func outside(_ url:URL) {
        if url.scheme=="https" || url.scheme=="mailto" { UIApplication.shared.open(url) }
    }
    private func share(_ item:Any, temporary:URL?=nil) {
        let sheet=UIActivityViewController(activityItems:[item],applicationActivities:nil)
        sheet.popoverPresentationController?.sourceView=view
        sheet.popoverPresentationController?.sourceRect=CGRect(x:view.bounds.midX,y:view.bounds.midY,width:1,height:1)
        sheet.completionWithItemsHandler = { _,_,_,_ in
            if let file=temporary { try? FileManager.default.removeItem(at:file) }
        }
        present(sheet,animated:true)
    }
    func receive(_ type:String,_ value:String) {
        guard presentedViewController==nil else {return}
        #if FLIGHT_SMOKE && targetEnvironment(simulator)
        if type == "smoke" {
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("arc-smoke.json")
            try? Data(value.utf8).write(to: file, options: .atomic)
            return
        }
        #endif
        switch type {
        case "haptic":
            if value=="warning" { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
            else { UIImpactFeedbackGenerator(style:value=="crash" ? .heavy : .medium).impactOccurred() }
        case "text": share(String(value.prefix(4096)))
        case "external": if let url=URL(string:value) {outside(url)}
        case "card","log":
            let card=type=="card"
            guard let bytes=card ? Data(base64Encoded:value) : value.data(using:.utf8) else { return }
            if card && !bytes.starts(with:[137,80,78,71,13,10,26,10]) {return}
            let path=FileManager.default.temporaryDirectory
                .appendingPathComponent("FinalArc-"+UUID().uuidString)
                .appendingPathExtension(card ? "png":"json")
            do {
                try bytes.write(to:path,options:.atomic)
                share(path,temporary:path)
            } catch {notice("Could not prepare the file for sharing.")}
        default: return
        }
    }
}

#if FLIGHT_SMOKE && targetEnvironment(simulator)
// The smoke probe exists only in a specially compiled simulator build.
// No external scripts or command files are read by this probe.
extension FlightController {
    private func installSmokeProbe(_ config: WKWebViewConfiguration) {
        let script = #"""
        (() => {
          const output = data => window.webkit.messageHandlers.finalarc.postMessage(
            JSON.stringify({type:'smoke',value:JSON.stringify(data)}))
          const errors = [], history = []
          const report = message => errors.push(String(message).slice(0, 200))
          window.addEventListener('error', e => report(e.message))
          window.addEventListener('unhandledrejection', e => report(e.reason))
          try {
            const localFetch = window.fetch.bind(window)
            window.fetch = (resource,init)=>{
              const u = new URL(resource instanceof Request ? resource.url : resource, location.href)
              if (u.protocol === 'https:' || u.protocol === 'http:' || /^\/api(?:\/|$)/.test(u.pathname)) {
                return Promise.reject(new TypeError('Offline simulator test'))
              }
              return localFetch(resource,init)
            }
            Object.defineProperty(navigator,'onLine',{get:()=>false})
            localStorage.setItem('shareFlights13','false')
            const stored = localStorage.getItem('arc-smoke-marker')
            const marker = stored || String(Date.now())
            localStorage.setItem('arc-smoke-marker', marker)
            const q = s => document.querySelector(s)
            const visible = s => !!q(s)?.getClientRects().length
            let last='', step=0, ticks=0
            const actions = [
              ['#startMission', () => q('h2')?.innerText.trim() === 'Black squall'],
              ['#pause', () => Number(q('#airKt')?.innerText)>0],
              ['#resume', () => visible('#pauseMenu')],
              ['#pause', () => !visible('#pauseMenu')],
              ['#quit', () => visible('#pauseMenu')]
            ]
            setInterval(()=>{
              const heading = q('h2')?.innerText.trim()
              const payload = JSON.stringify({heading,home:visible('#play'),errors,marker,history,
                ready:typeof window.arcBrief==='function', version:q('.brand')?.innerText,
                kt:Number(q('#airKt')?.innerText)||0})
              if(payload!==last){output(JSON.parse(payload));last=payload}
              if(!window.arcSmokeFlight || errors.length || step>=actions.length) return
              const [selector, ready] = actions[step]
              if(!visible(selector) || !ready()) {ticks=0;return}
              if(++ticks<4) return
              ticks=0
              history.push(selector)
              step++
              q(selector).click()
            },250)
          } catch (error) {report(error);output({errors})}
        })()
        """#
        let start = ProcessInfo.processInfo.arguments.contains("-ArcSmokeFlight")
        let prefix = start ? "window.arcSmokeFlight=true;\n" : ""
        config.userContentController.addUserScript(WKUserScript(
            source: prefix + script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}
#endif
