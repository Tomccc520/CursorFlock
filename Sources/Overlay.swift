/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
import AppKit
import WebKit

/// 只有临时框选面板响应键盘和鼠标。展示期间不注册任何全局输入监听。
private final class PickingPanel: NSPanel {
    override var canBecomeKey: Bool { true }
}

/// 在单块显示器内用系统点坐标标记画布，不需要截取屏幕内容。
private final class RegionView: NSView {
    var minimumHeight: CGFloat = 96
    var picked: ((NSRect?) -> Void)?
    private var anchor: NSPoint?
    private var area = NSRect.zero

    override var acceptsFirstResponder: Bool { true }

    /// 即使目标软件在前台，也让第一次按下直接开始框选。
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    /// 十字指针仅在临时选区窗口内生效。
    override func resetCursorRects() { addCursorRect(bounds, cursor: .crosshair) }

    /// 在本地坐标中记录起点，兼容反向拖动和副显示器负坐标。
    override func mouseDown(with event: NSEvent) {
        anchor = convert(event.locationInWindow, from: nil)
        area = .zero
        needsDisplay = true
    }

    /// 禁止把选区延伸到其他显示器。
    override func mouseDragged(with event: NSEvent) {
        guard let a = anchor else { return }
        let b = convert(event.locationInWindow, from: nil)
        area = NSRect(x: min(a.x,b.x), y: min(a.y,b.y), width: abs(b.x-a.x),
                      height: abs(b.y-a.y)).intersection(bounds).integral
        needsDisplay = true
    }

    /// 排除误点，选好后转换到 AppKit 屏幕坐标。
    override func mouseUp(with event: NSEvent) {
        guard anchor != nil, let window else { return }
        mouseDragged(with: event)
        anchor = nil
        guard area.width >= 96, area.height >= minimumHeight else {
            area = .zero
            needsDisplay = true
            return
        }
        picked?(window.convertToScreen(convert(area, to: nil)))
    }

    /// 右键撤销本次选择。
    override func rightMouseDown(with event: NSEvent) { picked?(nil) }

    /// 仅在框选期间处理 Esc。
    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { picked?(nil) } else { super.keyDown(with: event) }
    }

    /// 选中范围保持透亮，松开后整个选区界面立即移除。
    override func draw(_ dirtyRect: NSRect) {
        let veil = NSBezierPath(rect: bounds)
        veil.windingRule = .evenOdd
        if !area.isEmpty { veil.appendRect(area) }
        NSColor.black.withAlphaComponent(0.29).setFill()
        veil.fill()
        if !area.isEmpty {
            NSColor.white.setStroke()
            let stroke = NSBezierPath(rect: area)
            stroke.lineWidth = 2
            stroke.stroke()
        }
        let hint = area.isEmpty ? "拖动画出展示范围   ·   Esc 或右键取消" :
            "\(Int(area.width)) × \(Int(area.height))  ·  松开开始展示"
        let line = NSAttributedString(string: hint, attributes: [
            .foregroundColor: NSColor.white, .font: NSFont.systemFont(ofSize: 14, weight: .medium)])
        let size = line.size()
        let rect = NSRect(x: bounds.midX-size.width/2, y: bounds.maxY-55,
                          width: size.width, height: size.height)
        NSColor.black.withAlphaComponent(0.85).setFill()
        NSBezierPath(roundedRect: rect.insetBy(dx: -16, dy: -9), xRadius: 10, yRadius: 10).fill()
        line.draw(in: rect)
    }
}

/// 将原播放器视图暂时移至一个透明面板，沿用同一份任务、进度和渲染时钟。
final class CanvasOverlay: NSObject {
    private let main: NSWindow
    private let web: WKWebView
    private var status: NSStatusItem?
    private var prompt: NSPanel?
    private var pickers: [NSPanel] = []
    private var output: NSPanel?
    private var exitPanel: NSPanel?
    private var target: NSRunningApplication?
    private var material = false
    private var ready = false
    private var automaticRect: NSRect?
    private var manual = false
    private var videoVisible = false
    var photoshop = false
    var following = false
    var illustrator = false
    var videoEditor = false
    var followReady: Bool { ready && output?.isVisible == true && target?.bundleIdentifier == "com.adobe.illustrator" && NSWorkspace.shared.frontmostApplication?.processIdentifier == target?.processIdentifier }
    var onFinish: (() -> Void)?
    /// 只允许在已框选的同一个 Photoshop 前台进程里继续添加图层。
    var canAdvance: Bool {
        ready && output?.isVisible == true && target?.bundleIdentifier == "com.adobe.Photoshop" &&
        NSWorkspace.shared.frontmostApplication?.processIdentifier == target?.processIdentifier
    }
    var active: Bool { status != nil }

    /// 复用同一 WebKit 实例，切换时不重新加载用户的文件。
    init(main: NSWindow, web: WKWebView) {
        self.main = main
        self.web = web
    }

    /// 组装无标题栏、不激活宿主的临时面板，兼容全屏工作区。
    private func panel(_ rect: NSRect, picking: Bool = false) -> NSPanel {
        let type: NSPanel.Type = picking ? PickingPanel.self : NSPanel.self
        let p = type.init(contentRect: rect, styleMask: [.borderless, .nonactivatingPanel],
                          backing: .buffered, defer: false)
        p.isReleasedWhenClosed = false
        p.hidesOnDeactivate = false
        p.isOpaque = false
        p.backgroundColor = .clear
        p.hasShadow = false
        p.level = .floating
        p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .transient]
        return p
    }

    /// 根据 PS 返回的画布位置调整透明窗口。用户手动校准后以手选区域为准。
    func alignPhotoshop(_ rect: NSRect) {
        guard !manual, automaticRect != rect else { return }
        automaticRect = rect
        guard let output else { return }
        output.setFrame(rect, display: true)
        exitPanel?.orderOut(nil)
        installExitButton(rect)
        refresh()
    }

    /// 隐藏主窗口，提供菜单栏退出入口，不为悬浮模式申请系统权限。
    @objc func begin() {
        guard !active else { return }
        if main.styleMask.contains(.fullScreen) {
            NotificationCenter.default.addObserver(self, selector: #selector(begin),
                name: NSWindow.didExitFullScreenNotification, object: main)
            main.toggleFullScreen(nil)
            return
        }
        NotificationCenter.default.removeObserver(self)
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status = item
        item.button?.image = NSImage(systemSymbolName: "cursorarrow.rays", accessibilityDescription: "CursorFlock")
        item.button?.toolTip = "CursorFlock · 返回播放器或重新框选"
        let menu = NSMenu()
        if !following || illustrator { menu.addItem(withTitle: "重新选择画布…", action: #selector(choose), keyEquivalent: "").target = self }
        menu.addItem(withTitle: "返回播放器", action: #selector(finish), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "退出 CursorFlock", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "").target = NSApp
        item.menu = menu
        let center = NSWorkspace.shared.notificationCenter
        center.addObserver(self, selector: #selector(refresh), name: NSWorkspace.didActivateApplicationNotification, object: nil)
        center.addObserver(self, selector: #selector(refresh), name: NSWorkspace.didTerminateApplicationNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(choose),
            name: NSApplication.didChangeScreenParametersNotification, object: nil)
        main.orderOut(nil)
        if NSApp.isActive { NSApp.deactivate() }
        let apps = NSRunningApplication.runningApplications(withBundleIdentifier:"com.adobe.Photoshop")
        if photoshop, let rect = automaticRect, let app = apps.first(where:{ $0.isActive }) ?? apps.first {
            target = app
            material = false
            present(rect)
        } else if following && !illustrator { finish() } else { choose() }
    }

    /// 移除选区与展示面板，防止旧回调再次把上一幅画面显示到桌面。
    private func clearPanels() {
        ready = false
        videoVisible = false
        target = nil
        prompt?.orderOut(nil)
        prompt = nil
        for p in pickers { p.orderOut(nil) }
        pickers.removeAll()
        exitPanel?.orderOut(nil)
        exitPanel = nil
        output?.orderOut(nil)
        output?.contentView = nil
        output = nil
    }

    /// 让用户先切换到目标软件。面板只在设置时出现，展示时没有任何工具条。
    @objc private func choose() {
        if following && !illustrator { finish(); return }
        guard active, let frame = NSScreen.main?.visibleFrame else { return }
        clearPanels()
        let p = panel(NSRect(x: frame.midX-246, y: frame.maxY-114, width: 492, height: 96))
        prompt = p
        p.appearance = NSAppearance(named: .darkAqua)
        p.hasShadow = true
        p.isMovableByWindowBackground = true
        let bg = NSVisualEffectView(frame: NSRect(origin: .zero, size: p.frame.size))
        bg.material = .hudWindow
        bg.state = .active
        bg.wantsLayer = true
        bg.layer?.cornerRadius = 14
        bg.layer?.masksToBounds = true
        let caption = NSTextField(labelWithString: videoEditor ? "切到剪映或 CapCut，框选完整时间轴上的轨道" : illustrator ? "切到 Illustrator，框选整个绘图区，包含画板外灰色区域" : photoshop ? "Photoshop 联动 · 框选空白演示画布后将逐层搭建" : "先切到目标软件，再选展示方式并拖出画布范围")
        caption.font = .systemFont(ofSize: 14, weight: .medium)
        let note = NSTextField(labelWithString: videoEditor ? "从 0 秒到最后片段末尾，不含标尺和轨道名。点 × 退出。" : illustrator ? "排除工具栏、标尺、滚动条和面板。移动窗口后请重新框选。" : photoshop ? "请保持画布位置与缩放，点 × 停止。原稿不会被保存或覆盖" : "展示时鼠标可穿透，点菜单栏光标图标返回")
        note.textColor = .secondaryLabelColor
        note.font = .systemFont(ofSize: 12)
        let pointers = NSButton(title: videoEditor ? "框选时间轴" : illustrator ? "框选 AI 工作区" : photoshop ? "框选 PS 画布" : "仅鼠标群", target: self, action: #selector(pick(_:)))
        let both = NSButton(title: "鼠标和素材", target: self, action: #selector(pick(_:)))
        both.tag = 1
        let cancel = NSButton(title: "取消", target: self, action: #selector(finish))
        let quit = NSButton(title: "关闭软件", target: NSApp, action: #selector(NSApplication.terminate(_:)))
        let actions = NSStackView(views: (photoshop || illustrator || videoEditor) ? [pointers, cancel, quit] : [pointers, both, cancel, quit])
        actions.spacing = 10
        let stack = NSStackView(views: [caption, note, actions])
        stack.orientation = .vertical
        stack.spacing = 5
        stack.translatesAutoresizingMaskIntoConstraints = false
        bg.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: bg.centerXAnchor),
                                     stack.centerYAnchor.constraint(equalTo: bg.centerYAnchor)])
        p.contentView = bg
        p.orderFrontRegardless()
    }

    /// 只绑定用户框选时的前台进程，不遍历窗口，也不读取文档、屏幕或图层数据。
    @objc private func pick(_ button: NSButton) {
        guard let app = NSWorkspace.shared.frontmostApplication,
              app.processIdentifier != ProcessInfo.processInfo.processIdentifier else { NSSound.beep(); return }
        if photoshop && app.bundleIdentifier != "com.adobe.Photoshop" { NSSound.beep(); return }
        if illustrator && app.bundleIdentifier != "com.adobe.illustrator" { NSSound.beep(); return }
        if videoEditor && !["com.lemon.lvpro","com.lemon.lvoverseas"].contains(app.bundleIdentifier ?? "") {
            NSSound.beep();return
        }
        manual = photoshop
        material = !photoshop && button.tag == 1
        target = app
        prompt?.orderOut(nil)
        prompt = nil
        for screen in NSScreen.screens {
            let p = panel(screen.visibleFrame, picking: true)
            let region = RegionView(frame: NSRect(origin: .zero, size: p.frame.size))
            if videoEditor { region.minimumHeight = 24 }
            region.picked = { [weak self] rect in
                if let rect { self?.present(rect) } else { self?.finish() }
            }
            p.contentView = region
            pickers.append(p)
            p.orderFrontRegardless()
            p.makeFirstResponder(region)
        }
        pickers.first?.makeKey()
    }

    /// 关闭键独立于穿透画布，优先放在选区上方，点击后恢复播放器。
    private func installExitButton(_ rect: NSRect) {
        let bounds = NSScreen.screens.first { $0.frame.contains(NSPoint(x: rect.midX, y: rect.midY)) }?.visibleFrame ?? rect
        let y = rect.maxY + 34 <= bounds.maxY ? rect.maxY + 3 : min(rect.maxY, bounds.maxY) - 32
        let box = NSRect(x: min(rect.maxX, bounds.maxX) - 34, y: y, width: 30, height: 30)
        let button = NSButton(title: "×", target: self, action: #selector(finish))
        button.font = .systemFont(ofSize: 19, weight: .medium)
        button.bezelStyle = .circular
        button.toolTip = "关闭悬浮，返回播放器"
        button.setAccessibilityLabel("关闭悬浮")
        let p = panel(box)
        p.appearance = NSAppearance(named: .darkAqua)
        p.contentView = button
        exitPanel = p
    }

    /// 播放面板完全穿透。等待网页切换为纯画布后再显示，避免闪过播放器界面。
    private func present(_ rect: NSRect) {
        for p in pickers { p.orderOut(nil) }
        pickers.removeAll()
        let p = panel(rect)
        p.ignoresMouseEvents = true
        output = p
        installExitButton(rect)
        main.contentView = nil
        p.contentView = web
        web.callAsyncJavaScript("window.Flock.overlay(style)", arguments: ["style":videoEditor ? "cut" : material ? "material" : "pointers"],
                               in: nil, in: .page) { [weak self, weak p] result in
            guard let self, let p, self.output === p else { return }
            guard case .success = result else { self.finish(); return }
            self.ready = true
            self.videoVisible = true
            self.refresh()
        }
    }

    /// 失焦即隐藏，切回同一应用才恢复。目标退出时回到播放器。
    @objc private func refresh() {
        guard let target else { return }
        if target.isTerminated { finish(); return }
        let matches = NSWorkspace.shared.frontmostApplication?.processIdentifier == target.processIdentifier
        if videoEditor && ready && matches != videoVisible {
            videoVisible = matches
            web.callAsyncJavaScript("cutPanel.focus(visible)", arguments:["visible":matches],in:nil,in:.page,completionHandler:nil)
        }
        if !matches {
            output?.orderOut(nil)
            exitPanel?.orderOut(nil)
            if !pickers.isEmpty { choose() }
        } else if ready {
            if output?.isVisible == false { output?.orderFrontRegardless() }
            if exitPanel?.isVisible == false { exitPanel?.orderFrontRegardless() }
        }
    }

    /// 还原原窗口与渲染布局，解绑应用切换通知和菜单栏图标。
    @objc func finish() {
        guard let item = status else { return }
        NSWorkspace.shared.notificationCenter.removeObserver(self)
        NotificationCenter.default.removeObserver(self)
        NSStatusBar.system.removeStatusItem(item)
        status = nil
        photoshop = false
        following = false
        illustrator = false
        videoEditor = false
        automaticRect = nil
        manual = false
        onFinish?()
        clearPanels()
        main.contentView = web
        web.evaluateJavaScript("window.Flock.overlay('')")
        main.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }
}
