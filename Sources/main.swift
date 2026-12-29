/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

import AppKit
import WebKit
import UniformTypeIdentifiers

/// 只接收 Finder 交付的本地 PSD、AI 和时间轴文件，网页无法伪造路径或读取选中的文件名。
private final class PlayerWebView: WKWebView {
    var receiveArtwork: ((URL) -> Void)?
    /// 其他格式仍交给原有浏览器文件导入逻辑。
    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        if let url = (sender.draggingPasteboard.readObjects(forClasses:[NSURL.self],options:[.urlReadingFileURLsOnly:true]) as? [URL])?.first,
           ["ai","psd","json","dxf","pptx"].contains(url.pathExtension.lowercased()), let receiveArtwork {
            evaluateJavaScript("document.getElementById('drop').hidden=true")
            receiveArtwork(url)
            return true
        }
        return super.performDragOperation(sender)
    }
}

/// 本机外壳只读取用户选择的任务，不接管真实鼠标和键盘。
final class Desktop: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var page: WKWebView!
    private var overlay: CanvasOverlay!
    private let liveLaunch = CommandLine.arguments.contains("--ps-live") || CommandLine.arguments.contains("--ai-live")
    private let teamLaunch = !CommandLine.arguments.contains("--precise")
    private let startOverlay = CommandLine.arguments.contains("--ai-live") || CommandLine.arguments.contains("--ps-live") || CommandLine.arguments.contains("--overlay") || CommandLine.arguments.contains("--photoshop") || CommandLine.arguments.contains("--illustrator")
    private var psSession: PhotoshopSession?
    private var pending: URL?
    private var ready = false
    private var timer: Timer?
    private var handle: FileHandle?
    private var tail = Data()
    private var generation = 0
    private let maxBytes: UInt64 = 32*1024*1024
    private let logTypes = ["jsonl","ndjson","flock"]
    private let mime = ["png":"png","jpeg":"jpeg","jpg":"jpeg","webp":"webp","gif":"gif","psd":"vnd.adobe.photoshop"]
    private let home = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web")!

    /// 建立本地窗口和仅供主页面调用的消息通道。
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        if CommandLine.arguments.contains("--player") {
            config.userContentController.addUserScript(WKUserScript(source:"window.flockPlayerOnly=true",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        if !teamLaunch {
            config.userContentController.addUserScript(WKUserScript(source:"window.flockPrecise=true",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        } else if CommandLine.arguments.contains("--collaboration") {
            config.userContentController.addUserScript(WKUserScript(source:"window.flockCollaboration=true",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        // 本机只记忆显示偏好，不持久化网页数据和图片。
        if UserDefaults.standard.object(forKey: "adaptivePlayback") as? Bool == false {
            config.userContentController.addUserScript(WKUserScript(
                source: "window.flockAdaptive=false", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let size = UserDefaults.standard.integer(forKey: "pointerSize")
        if (50...150).contains(size) {
            config.userContentController.addUserScript(WKUserScript(
                source: "window.flockPointerSize=\(size)", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        config.userContentController.add(self, name: "flock")
        let browser = PlayerWebView(frame: .zero, configuration: config)
        browser.receiveArtwork = { [weak self] url in
            guard let self, !self.overlay.active else { return }
            self.open(url)
        }
        page = browser
        page.uiDelegate = self
        page.navigationDelegate = self
        page.underPageBackgroundColor = .clear
        page.setValue(false, forKey: "drawsBackground")
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:1210,height:820),
                          styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        window.title = "CursorFlock"
        window.appearance = NSAppearance(named:.darkAqua)
        window.backgroundColor = NSColor(srgbRed:0.08,green:0.085,blue:0.1,alpha:1)
        window.contentMinSize = NSSize(width:800,height:600)
        window.contentView = page
        window.isReleasedWhenClosed = false
        if let r = NSScreen.main?.visibleFrame {
            window.setContentSize(NSSize(width:min(1210,r.width-42),height:min(820,r.height-65)))
        }
        window.center()
        overlay = CanvasOverlay(main: window, web: page)
        overlay.onFinish = { [weak self] in
            guard let self else { return }
            if self.psSession?.following == true { self.cancelWatch() }
            else { self.psSession = nil }
        }
        buildMenu()
        if !startOverlay {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
        }
        page.loadFileURL(home,allowingReadAccessTo:home.deletingLastPathComponent())
    }

    /// 提供原生退出、粘贴、打开任务和全屏快捷键。
    private func buildMenu() {
        let bar = NSMenu()
        let main = NSMenu(title:"CursorFlock")
        main.addItem(withTitle:"关于 CursorFlock",action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        main.addItem(.separator())
        main.addItem(withTitle:"隐藏 CursorFlock",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        main.addItem(withTitle:"退出 CursorFlock",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let file = NSMenu(title:"文件")
        file.addItem(withTitle:"打开图片或任务…",action:#selector(openAny),keyEquivalent:"o").target=self
        file.addItem(withTitle:"关闭",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        let edit = NSMenu(title:"编辑")
        edit.addItem(withTitle:"复制",action:#selector(NSText.copy(_:)),keyEquivalent:"c")
        edit.addItem(withTitle:"粘贴",action:#selector(NSText.paste(_:)),keyEquivalent:"v")
        edit.addItem(withTitle:"全选",action:#selector(NSText.selectAll(_:)),keyEquivalent:"a")
        let view = NSMenu(title:"显示")
        view.addItem(withTitle:"悬浮展示…",action:#selector(CanvasOverlay.begin),keyEquivalent:"").target=overlay
        view.addItem(withTitle:"切换全屏",action:#selector(NSWindow.toggleFullScreen(_:)),keyEquivalent:"f").keyEquivalentModifierMask=[.control,.command]
        for menu in [main,file,edit,view] { let item = NSMenuItem(); bar.addItem(item);item.submenu=menu }
        NSApp.mainMenu=bar
    }

    /// 点按程序坞图标也能退出悬浮展示。
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if overlay?.active == true { overlay.finish(); return false }
        return true
    }

    /// 外部命令可显式打开本应用并传入本地记录路径。
    func application(_ application: NSApplication, open urls: [URL]) {
        guard let url=urls.first, url.isFileURL else { return }
        if ready { open(url) } else { pending=url }
    }

    /// 关闭窗口即释放任务文件，外部生成脚本继续运行。
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { overlay?.active != true }

    /// 禁止渲染器导航至外部网站，避免向非本地页面暴露宿主桥。
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url?.standardizedFileURL == home.standardizedFileURL ? .allow : .cancel)
    }

    /// 实现 HTML 选择图片时的原生文件面板。
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = (Array(mime.keys)+["json","dxf","pptx"]).compactMap{UTType(filenameExtension:$0)}
        panel.beginSheetModal(for:window) { status in completionHandler(status == .OK ? panel.urls : nil) }
    }

    /// 通过数据参数传值，任务中的文本不会被拼入脚本。
    private func call(_ code:String,_ args:[String:Any]) {
        page.callAsyncJavaScript(code,arguments:args,in:nil,in:.page) { result in
            if case .failure(let error)=result { NSLog("CursorFlock: %@",error.localizedDescription) }
        }
    }

    /// 将异常反馈到播放器，并停止当前文件读操作。
    private func report(_ message:String) {
        stop()
        if liveLaunch { psSession = nil; NSApp.terminate(nil); return }
        overlay.finish()
        call("window.Flock.fail(message)",["message":message])
    }

    /// 弹出原生打开面板。
    @objc private func openAny() { pickFile(count:0) }

    /// 使用用户选择的数量启动 Adobe 协作展示，普通任务沿用原生文件选择器。
    private func pickFile(count:Int) {
        overlay.finish()
        let panel=NSOpenPanel()
        panel.allowedContentTypes=(logTypes+Array(mime.keys)+["ai","json","dxf","pptx"]).compactMap{UTType(filenameExtension:$0)}
        panel.beginSheetModal(for:window) { [weak self] result in
            if result == .OK, let url=panel.url { self?.open(url,count:count) }
        }
    }

    /// 清理旧会话、半行缓冲区以及可能迟到的识别回调。
    private func stop() {
        generation+=1
        timer?.invalidate();timer=nil
        try? handle?.close();handle=nil;tail.removeAll()
    }

    /// 只打开本地普通文件，数据和预览均设大小上限。
    private func open(_ url:URL, runVision:Bool=false, showWindow:Bool=true, count:Int=0) {
        guard url.isFileURL else { return }
        if showWindow { overlay.finish(); window.makeKeyAndOrderFront(nil) }
        do {
            let attr=try url.resourceValues(forKeys:[.isRegularFileKey,.fileSizeKey])
            guard attr.isRegularFile==true, let bytes=attr.fileSize,bytes<=maxBytes else {report("请选择 32 MB 内的普通文件");return}
            let ext=url.pathExtension.lowercased()
            // 只在播放器解析本地文本图纸，不向 CAD 软件发送编辑指令。
            if ext=="dxf", showWindow {
                guard bytes<=8*1024*1024 else { report("DXF 图纸不能超过 8 MB");return }
                let text=try String(contentsOf:url,encoding:.utf8)
                stop()
                call("openDxf(text,name,count)",["text":text,"name":url.lastPathComponent,"count":count])
                return
            }
            // PPTX 原始字节与 Figma 对象清单均交给离线播放器，不启动外部应用。
            if showWindow && (ext=="pptx" || url.lastPathComponent.lowercased().hasSuffix(".flockfig.json")) {
                let data=try Data(contentsOf:url)
                let text=ext=="pptx" ? data.base64EncodedString() : String(decoding:data,as:UTF8.self)
                stop()
                call("openDesign(text,name,count)",["text":text,"name":url.lastPathComponent,"count":count])
                return
            }
            if ext=="json", showWindow {
                guard bytes<=16*1024*1024 else { report("时间轴文件不能超过 16 MB");return }
                let text=String(decoding:try Data(contentsOf:url),as:UTF8.self)
                stop()
                call("cutPanel.open(text,name,count)",["text":text,"name":url.lastPathComponent,"count":count])
                return
            }
            if ext=="ai", showWindow {
                stop()
                photoshop(url.path,count:count>0 ? count : 48,team:true,illustrator:true)
                return
            }
            if ext=="psd", showWindow, !CommandLine.arguments.contains("--player") {
                stop()
                photoshop(url.path,count:count>0 ? count : 48,team:true)
                return
            }
            if let type=mime[ext] {
                let data=try Data(contentsOf:url)
                call("return await window.Flock.openImage(data,name,runVision,count)",["count":count,"data":"data:image/\(type);base64,"+data.base64EncodedString(),"name":url.lastPathComponent,"runVision":runVision])
                return
            }
            guard logTypes.contains(ext) else { report("请选择 JSONL 记录或图片");return }
            stop()
            handle=try FileHandle(forReadingFrom:url)
            timer=Timer.scheduledTimer(withTimeInterval:0.20,repeats:true) { [weak self] _ in self?.poll(first:false) }
            poll(first:true)
        } catch { report(error.localizedDescription) }
    }

    /// 在字节层面拼接半行，兼容中文字符恰好分两次写入的情况。
    private func poll(first:Bool) {
        guard let handle else {return}
        do {
            let pos=try handle.offset()
            let size=try handle.seekToEnd()
            guard size>=pos,size<=maxBytes else {report("记录过大或已截断，请重新打开");return}
            try handle.seek(toOffset:pos)
            if size>pos,let bytes=try handle.read(upToCount:Int(size-pos)){tail.append(bytes)}
            if size==pos && !first {return}
            var count=tail.lastIndex(of:10).map{tail.distance(from:tail.startIndex,to:$0)+1} ?? 0
            if count<tail.count, let record = try? JSONSerialization.jsonObject(with:tail.dropFirst(count)) as? [String:Any],
               let type=record["type"] as? String,["done","error"].contains(type) {count=tail.count}
            if count==0 && !first {return}
            guard let text=String(data:tail.prefix(count),encoding:.utf8) else {report("记录需要 UTF-8 编码");return}
            tail.removeFirst(count)
            if !liveLaunch { receive(text,first,first) }
            if let last=text.split(separator:"\n").last,let data=last.data(using:.utf8),
               let obj=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
               let type=obj["type"] as? String,["done","error"].contains(type) {
                stop()
                if liveLaunch {
                    psSession=nil
                    // 成功完成后仅给透明层留出退场时间，错误和用户关闭立即生效。
                    if type=="done" && teamLaunch && overlay.active {
                        call("window.Flock.psFrame('','',0)",[:])
                        DispatchQueue.main.asyncAfter(deadline:.now()+0.86) { NSApp.terminate(nil) }
                    } else { NSApp.terminate(nil) }
                }
            }
        } catch { report(error.localizedDescription) }
    }

    /// 只在首次打开已完成的任务时自动回放。
    private func receive(_ text:String,_ reset:Bool,_ replay:Bool=false) {
        call("window.Flock.receive(text,reset,replay)",["text":text,"reset":reset,"replay":replay])
    }

    /// 在用户明确选择保存位置后写入记录。
    private func save(_ text:String) {
        let panel=NSSavePanel()
        panel.nameFieldStringValue="CursorFlock.jsonl"
        panel.beginSheetModal(for:window) { [weak self] status in
            guard status == .OK,let url=panel.url else {return}
            do { try text.write(to:url,atomically:true,encoding:.utf8) }
            catch { self?.call("window.Flock.fail(message)",["message":error.localizedDescription]) }
        }
    }

    /// 读取固定仓库的公开正式版标签，不传递文档、任务内容或系统凭据。
    private func checkUpdate() {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForResource = 10
        let session = URLSession(configuration: config)
        let url = URL(string: "https://api.github.com/repos/Tomccc520/CursorFlock/releases/latest")!
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.setValue("CursorFlock", forHTTPHeaderField: "User-Agent")
        session.dataTask(with: request) { [weak self] data, response, _ in
            var tag = ""
            if let result = response as? HTTPURLResponse, result.statusCode == 200, result.url == url,
               let data, data.count <= 262144,
               let release = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               release["draft"] as? Bool == false, release["prerelease"] as? Bool == false,
               let value = release["tag_name"] as? String, value.count <= 32 { tag = value }
            let value = tag
            DispatchQueue.main.async {
                self?.call("window.Flock.updates.finish(tag)", ["tag":value])
            }
        }.resume()
        session.finishTasksAndInvalidate()
    }

    /// 仅向默认浏览器交付内置项目地址，保持本地播放器与任务连接不变。
    private func openProjectLink(_ id: String) {
        let links = ["author": "https://www.tomda.top/", "repository": "https://github.com/Tomccc520/CursorFlock",
                     "releases": "https://github.com/Tomccc520/CursorFlock/releases/latest"]
        guard let address = links[id], let url = URL(string: address) else { return }
        if !NSWorkspace.shared.open(url) {
            call("notice(message)", ["message": "请在浏览器打开 " + address])
        }
    }

    /// 中止独立跟随进程时不还原播放器，不打断 AI 或 Photoshop。
    private func cancelWatch() {
        guard psSession?.following == true else { return }
        psSession = nil
        if liveLaunch { stop(); NSApp.terminate(nil); return }
        call("window.Flock.psWaiting(false)",[:])
    }

    /// 仅在目标设计软件位于前台时读取一帧。上次调用返回后才排下一次，避免在 PS 忙时堆积请求。
    private func sample(_ session: PhotoshopSession, until deadline: Date) {
        guard psSession === session else { return }
        if !overlay.active && Date() > deadline {
            cancelWatch()
            if !liveLaunch { call("notice('未找到前台的 PS 文档，跟随已取消')",[:]) }
            return
        }
        if NSWorkspace.shared.frontmostApplication?.bundleIdentifier == session.bundleID &&
            (!session.illustrator || overlay.followReady) {
            session.advance()
        } else {
            DispatchQueue.main.asyncAfter(deadline:.now()+0.6) { [weak self] in self?.sample(session, until:deadline) }
        }
    }

    /// 只读会话绑定首个活动文档，切换文档期间清空指针，不向 PS 发送写操作。
    private func watchPhotoshop(count: Int, illustrator: Bool = false, team: Bool = false) {
        guard psSession == nil, !overlay.active else { return }
        let session = PhotoshopSession(path:"", count:count, following:true, illustrator:illustrator, team:team)
        psSession = session
        let deadline = Date().addingTimeInterval(90)
        if !liveLaunch { call("window.Flock.psWaiting(true)",[:]) }
        session.receive = { [weak self, weak session] result in
            guard let self, let session, self.psSession === session else { return }
            switch result {
            case .failure(let error):
                self.overlay.finish()
                self.cancelWatch()
                if !self.liveLaunch { self.call("notice(message)",["message":error.localizedDescription]) }
                return
            case .success(let frame):
                if NSWorkspace.shared.frontmostApplication?.bundleIdentifier == session.bundleID {
                    if session.illustrator {
                        self.call("window.Flock.psObserve(label,region,count,true)", ["label":frame.label,"region":frame.region,"count":session.count])
                    } else if let rect = frame.rect {
                        self.overlay.alignPhotoshop(rect)
                        self.call("window.Flock.psObserve(label,region,count)", ["label":frame.label,"region":frame.region,"count":session.count])
                        if !self.overlay.active {
                            self.overlay.following = true
                            self.overlay.photoshop = true
                            self.overlay.begin()
                        }
                    } else if self.overlay.active {
                        self.call("window.Flock.psObserve('','',count)", ["count":session.count])
                    }
                }
            }
            DispatchQueue.main.asyncAfter(deadline:.now()+0.55) { [weak self] in self?.sample(session, until:deadline) }
        }
        if illustrator {
            overlay.illustrator=true
            overlay.following=true
            call("window.Flock.psObserve('','',count)",["count":session.count])
            overlay.begin()
        }
        sample(session, until:deadline)
    }

    /// 在独立演示文档中回放，PS 自动定位，Illustrator 首次手动校准绘图区。
    private func photoshop(_ path: String, count: Int, team: Bool = false, illustrator: Bool = false) {
        guard psSession == nil, !overlay.active else { return }
        let session = PhotoshopSession(path: path, count: count, illustrator:illustrator, team:team || illustrator)
        psSession = session
        session.receive = { [weak self, weak session] result in
            guard let self, let session, self.psSession === session else { return }
            switch result {
            case .failure(let error):
                self.psSession = nil
                self.overlay.finish()
                self.window.makeKeyAndOrderFront(nil)
                NSApp.activate(ignoringOtherApps: true)
                self.call("notice(message)", ["message":error.localizedDescription])
            case .success(let frame):
                self.call("window.Flock.psFrame(label,region,count,preview,illustrator)", ["illustrator":session.illustrator,"label":frame.label,"region":frame.region,"count":session.count,"preview":session.preview ?? ""])
                if let rect = frame.rect { self.overlay.alignPhotoshop(rect) }
                if !self.overlay.active {
                    self.overlay.photoshop = !session.illustrator
                    self.overlay.illustrator = session.illustrator
                    self.overlay.begin()
                }
            }
        }
        session.advance()
    }

    /// 失焦暂停，避免切换到别的软件时继续写 PS 演示文档。
    private func advancePhotoshop(_ session: PhotoshopSession) {
        guard psSession === session, overlay.active else { return }
        if (session.illustrator ? overlay.followReady : overlay.canAdvance) { session.advance(); return }
        DispatchQueue.main.asyncAfter(deadline:.now()+0.25) { [weak self] in self?.advancePhotoshop(session) }
    }

    /// 处理主页面发起的、类型受限的本地操作。
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.standardizedFileURL==home.standardizedFileURL,
              let payload=message.body as? [String:Any], let action=payload["action"] as? String else {return}
        switch action {
        case "ready":
            guard !ready else { return }
            ready=true
            let normal = pending == nil && CommandLine.arguments.dropFirst().allSatisfy { $0.hasPrefix("-psn_") }
            call("window.Flock.updates.start(options)", ["options":[
                "version":Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "",
                "normal":normal, "cache":UserDefaults.standard.string(forKey:"updatePrefs") ?? ""
            ] as [String:Any]])
            if liveLaunch {
                let args = CommandLine.arguments
                guard let i = args.firstIndex(of:"--record"), i+1<args.count,
                      args[i+1].hasSuffix(".jsonl") else { NSApp.terminate(nil); return }
                open(URL(fileURLWithPath:args[i+1]),showWindow:false)
                let count = args.firstIndex(of:"--cursors").flatMap { $0+1<args.count ? Int(args[$0+1]) : nil }
                if handle != nil { watchPhotoshop(count:count ?? 48, illustrator:args.contains("--ai-live"), team:teamLaunch) }
                return
            }
            if CommandLine.arguments.contains("--photoshop") || CommandLine.arguments.contains("--illustrator") {
                let args = CommandLine.arguments
                let count = args.firstIndex(of:"--cursors").flatMap { $0+1<args.count ? Int(args[$0+1]) : nil }
                let path = args.firstIndex(of:"--record").flatMap { $0+1<args.count ? args[$0+1] : nil }
                photoshop(path ?? "", count:count ?? 48, team:teamLaunch, illustrator:args.contains("--illustrator"))
                return
            }
            if startOverlay { overlay.begin() }
            if let url=pending {pending=nil;open(url,showWindow:!startOverlay)}
            else if let index=CommandLine.arguments.firstIndex(of:"--record"),
                    index+1<CommandLine.arguments.count {
                let args=CommandLine.arguments
                let count=args.firstIndex(of:"--cursors").flatMap { $0+1<args.count ? Int(args[$0+1]) : nil }
                open(URL(fileURLWithPath:args[index+1]),showWindow:!startOverlay,count:count ?? 0)
            }
            else if CommandLine.arguments.contains("--long-demo") {
                // 本地长图入口只播放应用内置的五屏示例，不读取系统或其他应用内容。
                call("document.getElementById('longSample').click()",[:])
            }
            else if let flag=CommandLine.arguments.firstIndex(of:"--analyze"), flag+1 < CommandLine.arguments.count {
                // 路径由启动命令显式传入，复用界面的图片解码及本机识别逻辑。
                open(URL(fileURLWithPath:CommandLine.arguments[flag+1]),runVision:true)
            }
        case "adaptivePlayback":
            if let enabled = payload["value"] as? Bool {
                UserDefaults.standard.set(enabled, forKey: "adaptivePlayback")
            }
        case "pointerSize":
            if let size = payload["value"] as? Int, (50...150).contains(size), size % 5 == 0 {
                UserDefaults.standard.set(size, forKey: "pointerSize")
            }
        case "updatePrefs":
            if let data = payload["value"] as? String, data.utf8.count <= 256 {
                UserDefaults.standard.set(data, forKey:"updatePrefs")
            }
        case "checkUpdate": checkUpdate()
        case "projectLink":
            if let id = payload["id"] as? String { openProjectLink(id) }
        case "psWatch","aiWatch": watchPhotoshop(count:Int(payload["count"] as? String ?? "") ?? 48, illustrator:action=="aiWatch", team:payload["team"] as? String == "1")
        case "psCancel": cancelWatch()
        case "aiStart": photoshop("", count:Int(payload["count"] as? String ?? "") ?? 48, illustrator:true)
        case "psStart": photoshop("", count:Int(payload["count"] as? String ?? "") ?? 48, team:payload["team"] as? String == "1")
        case "psNext":
            if let session = psSession, !session.following {
                session.playbackMode = payload["mode"] as? String ?? ""
                advancePhotoshop(session)
            }
        case "restorePlayer": overlay.finish()
        case "quitPlayer": NSApp.terminate(nil)
        case "cutOverlay":
            guard psSession == nil, !overlay.active else {call("cutPanel.overlay(false)",[:]);return}
            overlay.videoEditor=true
            overlay.begin()
        case "overlay": overlay.begin()
        case "open": pickFile(count:Int(payload["count"] as? String ?? "") ?? 0)
        case "stop": stop()
        case "copy":
            if let text=payload["text"] as? String {NSPasteboard.general.clearContents();NSPasteboard.general.setString(text,forType:.string)}
        case "save":
            if let text=payload["text"] as? String, text.utf8.count<=maxBytes {save(text)}
        case "vision":
            guard let data=payload["image"] as? String, data.utf8.count<=12*1024*1024 else {return}
            stop()
            let token=generation
            DispatchQueue.global(qos:.userInitiated).async { [self] in
                Recognition.run(data) { text,reset in
                    DispatchQueue.main.async { [weak self] in
                        if self?.generation==token {self?.receive(text,reset)}
                    }
                }
            }
        default:break
        }
    }
}

let application=NSApplication.shared
let desktop=Desktop()
// 独立跟随进程不抢占 PS 的前台位置，也不创建额外的程序坞图标。
application.setActivationPolicy((CommandLine.arguments.contains("--ps-live") || CommandLine.arguments.contains("--ai-live")) ? .accessory : .regular)
application.delegate=desktop
application.run()
