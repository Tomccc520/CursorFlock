/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

import AppKit
import WebKit
import UniformTypeIdentifiers

/// 本机外壳只读取用户选择的任务，不接管真实鼠标和键盘。
final class Desktop: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var page: WKWebView!
    private var overlay: CanvasOverlay!
    private let startOverlay = CommandLine.arguments.contains("--overlay")
    private var pending: URL?
    private var ready = false
    private var timer: Timer?
    private var handle: FileHandle?
    private var tail = Data()
    private var generation = 0
    private let maxBytes: UInt64 = 32*1024*1024
    private let logTypes = ["jsonl","ndjson","flock"]
    private let mime = ["png":"png","jpeg":"jpeg","jpg":"jpeg","webp":"webp","gif":"gif"]
    private let home = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web")!

    /// 建立本地窗口和仅供主页面调用的消息通道。
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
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
        page = WKWebView(frame: .zero, configuration: config)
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
        panel.allowedContentTypes = [.png,.jpeg,.webP,.gif]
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
        overlay.finish()
        call("window.Flock.fail(message)",["message":message])
    }

    /// 弹出原生打开面板。
    @objc private func openAny() {
        overlay.finish()
        let panel=NSOpenPanel()
        panel.allowedContentTypes=(logTypes+Array(mime.keys)).compactMap{UTType(filenameExtension:$0)}
        panel.beginSheetModal(for:window) { [weak self] result in
            if result == .OK, let url=panel.url { self?.open(url) }
        }
    }

    /// 清理旧会话、半行缓冲区以及可能迟到的识别回调。
    private func stop() {
        generation+=1
        timer?.invalidate();timer=nil
        try? handle?.close();handle=nil;tail.removeAll()
    }

    /// 只打开本地普通文件，数据和预览均设大小上限。
    private func open(_ url:URL, runVision:Bool=false, showWindow:Bool=true) {
        guard url.isFileURL else { return }
        if showWindow { overlay.finish(); window.makeKeyAndOrderFront(nil) }
        do {
            let attr=try url.resourceValues(forKeys:[.isRegularFileKey,.fileSizeKey])
            guard attr.isRegularFile==true, let bytes=attr.fileSize,bytes<=maxBytes else {report("请选择 32 MB 内的普通文件");return}
            let ext=url.pathExtension.lowercased()
            if let type=mime[ext] {
                let data=try Data(contentsOf:url)
                call("window.Flock.openImage(data,name,runVision)",["data":"data:image/\(type);base64,"+data.base64EncodedString(),"name":url.lastPathComponent,"runVision":runVision])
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
            receive(text,first,first)
            if let last=text.split(separator:"\n").last,let data=last.data(using:.utf8),
               let obj=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
               let type=obj["type"] as? String,["done","error"].contains(type) {stop()}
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

    /// 仅向默认浏览器交付内置项目地址，保持本地播放器与任务连接不变。
    private func openProjectLink(_ id: String) {
        let links = ["author": "https://www.tomda.top/", "repository": "https://github.com/Tomccc520/CursorFlock"]
        guard let address = links[id], let url = URL(string: address) else { return }
        if !NSWorkspace.shared.open(url) {
            call("notice(message)", ["message": "请在浏览器打开 " + address])
        }
    }

    /// 处理主页面发起的、类型受限的本地操作。
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.standardizedFileURL==home.standardizedFileURL,
              let payload=message.body as? [String:Any], let action=payload["action"] as? String else {return}
        switch action {
        case "ready":
            guard !ready else { return }
            ready=true
            if startOverlay { overlay.begin() }
            if let url=pending {pending=nil;open(url,showWindow:!startOverlay)}
            else if startOverlay, let index=CommandLine.arguments.firstIndex(of:"--record"),
                    index+1<CommandLine.arguments.count {
                open(URL(fileURLWithPath:CommandLine.arguments[index+1]),showWindow:false)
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
        case "projectLink":
            if let id = payload["id"] as? String { openProjectLink(id) }
        case "overlay": overlay.begin()
        case "open": openAny()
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
application.setActivationPolicy(.regular)
application.delegate=desktop
application.run()
