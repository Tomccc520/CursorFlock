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
    let illustrator: Bool
    private let team: Bool
    var bundleID: String { illustrator ? "com.adobe.illustrator" : "com.adobe.Photoshop" }
    var receive: ((Result<Frame,Error>) -> Void)?
    private let path: String
    private var token = ""
    /// 预览由网页完成逐层校验，原生端只允许一次准备请求。
    var playbackMode = ""
    private(set) var preview: String?
    private var busy = false
    private var done = false

    /// 保存显式选择的源路径，空路径表示目标软件的当前活动文档。
    init(path: String, count: Int, following: Bool = false, illustrator: Bool = false, team: Bool = false) {
        self.illustrator = illustrator
        self.team = team
        self.following = following
        if following { token = "watch:0" }
        self.path = path
        self.count = min(64,max(1,count))
    }

    /// 等待 Photoshop 返回下一层的实际位置，避免阻塞桌面应用的渲染和关闭。
    func advance() {
        guard !busy, !done else { return }
        busy = true
        let key = token, input = path, name = illustrator ? (following ? "Illustrator" : "IllustratorReplay") : "Photoshop", team = self.team
        let mode = !team ? "precise" : (!following && !key.isEmpty && ["prepare","player"].contains(playbackMode) ? playbackMode : "team")
        DispatchQueue.global(qos:.userInitiated).async { [weak self] in
            let response = Self.run(input, key, name, mode)
            let data = team && key.isEmpty ? Self.previewData(response,input) : nil
            DispatchQueue.main.async { [weak self] in
                self?.preview = data
                self?.deliver(response)
            }
        }
    }

    /// 在后台读取 PS 确认已保存的当前原件。仅在本地内存中用于演示，失败不影响原生回放。
    private static func previewData(_ response:String,_ input:String) -> String? {
        let parts=response.components(separatedBy:"|")
        guard parts.count==5, let path=parts.last?.removingPercentEncoding, path.hasPrefix("/") else {return nil}
        let url=URL(fileURLWithPath:path).standardizedFileURL
        guard url.pathExtension.lowercased()=="psd",
              input.isEmpty || URL(fileURLWithPath:input).standardizedFileURL==url,
              let attr=try? url.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey,.volumeIsLocalKey]),
              attr.isRegularFile==true, attr.isSymbolicLink==false, attr.volumeIsLocal==true,
              let bytes=attr.fileSize,bytes<=32*1024*1024,
              let data=try? Data(contentsOf:url),data.count==bytes,data.starts(with:[56,66,80,83])
        else {return nil}
        return data.base64EncodedString()
    }

    /// 参数与 JSX 脚本始终分离，避免路径和图层名称被当作代码。
    private static func run(_ input: String, _ key: String, _ name: String, _ mode: String) -> String {
        guard let bridge = Bundle.main.path(forResource:name == "IllustratorReplay" ? "Illustrator" : name, ofType:"applescript"),
              let jsx = Bundle.main.path(forResource:name, ofType:"jsx") else { return "error|缺少设计软件通信脚本" }
        let process = Process(), output = Pipe()
        process.executableURL = URL(fileURLWithPath:"/usr/bin/osascript")
        process.arguments = [bridge, jsx, input, key, mode]
        process.standardOutput = output
        process.standardError = output
        do { try process.run() } catch { return "error|无法启动设计软件脚本" }
        let data = output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { return "error|通信失败，请检查设计软件和系统自动化权限" }
        return String(decoding:data, as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
    }

    /// 仅保留宿主产生的文档校验信息。最后一层收到确认后不再调用 PS。
    private func deliver(_ value: String) {
        busy = false
        if following && value == "wait" { receive?(.success(("", "", nil))); return }
        if !following && value == "done" { done = true; receive?(.success(("", "", nil))); return }
        let fields = value.components(separatedBy:"|")
        guard fields.count == 4 || (team && !following && !illustrator && token.isEmpty && fields.count == 5), fields[0].range(of:following ? "^[0-9]+$" : illustrator ? "^[0-9]+(,[0-9]+){3,514}$" : "^[0-9]+(,[0-9]+){5,2564}$",options:.regularExpression) != nil else {
            done = true
            let message = value.hasPrefix("error|") ? String(value.dropFirst(6)) : "设计软件没有返回有效的定位信息"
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
