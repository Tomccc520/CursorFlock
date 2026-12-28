/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */
import AppKit

/// 使用本机 Photoshop 的脚本接口。一次只执行一个已打包的操作，不模拟系统输入。
final class PhotoshopSession {
    typealias Frame = (label: String, region: String, rect: NSRect?)
    let count: Int
    let following: Bool
    var receive: ((Result<Frame,Error>) -> Void)?
    private let path: String
    private var token = ""
    private var busy = false
    private var done = false

    /// 保存显式选择的源路径，空路径表示 Photoshop 当前活动文档。
    init(path: String, count: Int, following: Bool = false) {
        self.following = following
        if following { token = "watch:0" }
        self.path = path
        self.count = min(64,max(1,count))
    }

    /// 等待 Photoshop 返回下一层的实际位置，避免阻塞桌面应用的渲染和关闭。
    func advance() {
        guard !busy, !done else { return }
        busy = true
        let key = token, input = path
        DispatchQueue.global(qos:.userInitiated).async { [weak self] in
            let response = Self.run(input, key)
            DispatchQueue.main.async { [weak self] in self?.deliver(response) }
        }
    }

    /// 参数与 JSX 脚本始终分离，避免路径和图层名称被当作代码。
    private static func run(_ input: String, _ key: String) -> String {
        guard let bridge = Bundle.main.path(forResource:"Photoshop", ofType:"applescript"),
              let jsx = Bundle.main.path(forResource:"Photoshop", ofType:"jsx") else { return "error|缺少 PS 通信脚本" }
        let process = Process(), output = Pipe()
        process.executableURL = URL(fileURLWithPath:"/usr/bin/osascript")
        process.arguments = [bridge, jsx, input, key]
        process.standardOutput = output
        process.standardError = output
        do { try process.run() } catch { return "error|无法启动 Photoshop 脚本" }
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { return "error|PS 通信失败，请检查 Photoshop 和系统的自动化权限" }
        return String(decoding:data, as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
    }

    /// 仅保留宿主产生的文档校验信息。最后一层收到确认后不再调用 PS。
    private func deliver(_ value: String) {
        busy = false
        if following && value == "wait" { receive?(.success(("", "", nil))); return }
        if !following && value == "done" { done = true; receive?(.success(("", "", nil))); return }
        let fields = value.components(separatedBy:"|")
        guard fields.count == 4, fields[0].range(of:following ? "^[0-9]+$" : "^[0-9]+(,[0-9]+){5}$",options:.regularExpression) != nil else {
            done = true
            let message = value.hasPrefix("error|") ? String(value.dropFirst(6)) : "Photoshop 没有返回图层信息"
            receive?(.failure(NSError(domain:"CursorFlock",code:1,userInfo:[NSLocalizedDescriptionKey:message])))
            return
        }
        token = following ? "watch:" + fields[0] : fields[0]
        // PS 使用左上角原点，AppKit 使用主屏左下角原点。
        let v = fields[3].split(separator:",").compactMap { Double($0) }
        var rect: NSRect?
        if v.count == 4, v.allSatisfy({ $0.isFinite }), let main = NSScreen.screens.first {
            let candidate = NSRect(x:v[0], y:main.frame.maxY-v[1]-v[3], width:v[2], height:v[3])
            if NSScreen.screens.contains(where:{ $0.frame.contains(candidate) }) { rect = candidate }
        }
        receive?(.success((fields[1].removingPercentEncoding ?? "图层", fields[2], rect)))
    }
}
