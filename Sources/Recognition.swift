/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

import Foundation
import Vision

/// 通过系统 Vision 执行真实检测，所有坐标转成图片左上角为原点。
enum Recognition {
    /// 将框限制在画布范围内，避免识别模型在边缘的浮点误差。
    static func agent(_ box: CGRect, _ id: String, _ label: String) -> [String:Any]? {
        let r = box.intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        guard !r.isEmpty else { return nil }
        return ["id": id, "label": label, "x": r.minX, "y": 1-r.maxY,
                "box": [r.minX,1-r.maxY,r.width,r.height]]
    }

    /// 按检测器实际返回的时刻发送阶段，不使用定时器伪造进度。
    static func run(_ image: String, emit: @escaping (String, Bool) -> Void) {
        let start = ProcessInfo.processInfo.systemUptime
        /// 记录单调时钟，防止系统时间调整造成负时长。
        func send(_ event: [String:Any]) {
            var payload = event
            payload["t"] = Int((ProcessInfo.processInfo.systemUptime-start)*1000)
            guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.withoutEscapingSlashes]),
                  let line = String(data: data, encoding: .utf8) else { return }
            emit(line+"\n", event["type"] as? String == "start")
        }
        guard image.hasPrefix("data:image/jpeg;base64,"), let data = Data(base64Encoded: String(image.dropFirst(23))) else {
            return
        }
        send(["type":"start","title":"本机 AI 识别","steps":["检测视觉焦点","定位文字区域","汇总选区"],
              "message":"正在调用 Apple Vision 检测视觉焦点","image":image,"progress":0])
        do {
            let handler = VNImageRequestHandler(data: data, options: [:])
            let request = VNGenerateAttentionBasedSaliencyImageRequest()
            try handler.perform([request])
            var agents = [[String:Any]]()
            if let rect = request.results?.first?.salientObjects?.first?.boundingBox, let a = agent(rect,"focus","视觉焦点") {
                agents.append(a)
            }
            send(["type":"progress","step":1,"message":"正在定位图片中的文字区域","agents":agents,"progress":50])
            let ocr = VNDetectTextRectanglesRequest()
            ocr.reportCharacterBoxes = false
            try handler.perform([ocr])
            let items = (ocr.results ?? []).sorted { $0.boundingBox.height > $1.boundingBox.height }
            for (i,item) in items.prefix(64-agents.count).enumerated() {
                if let a = agent(item.boundingBox,"text\(i)","文字 \(i+1)") { agents.append(a) }
            }
            send(["type":"progress","step":2,"message":"汇总检测到的文字与焦点区域","agents":agents])
            send(["type":"done","message":"检测到 \(items.count) 个文字区域，展示 \(agents.count) 个选区。"])
        } catch {
            send(["type":"error","message":"系统识别未完成 · \(error.localizedDescription)"])
        }
    }
}
