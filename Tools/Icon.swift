/**
 * @copyright Tomda (https://www.tomda.top)
 * @copyright UIED技术团队 (https://fsuied.com)
 * @author UIED技术团队
 * @createDate 2026-12-28
 */

import AppKit

/// 生成与产品标题一致的三色指针图标，无第三方资源。
func drawIcon(_ edge:Int) throws {
    let img = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:edge,pixelsHigh:edge,bitsPerSample:8,
        samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    let context=NSGraphicsContext(bitmapImageRep:img)!
    NSGraphicsContext.current=context
    let c=context.cgContext
    c.scaleBy(x:CGFloat(edge)/1024,y:CGFloat(edge)/1024)
    let panel=NSBezierPath(roundedRect:NSRect(x:78,y:78,width:868,height:868),xRadius:197,yRadius:197)
    NSGradient(starting:NSColor(srgbRed:0.08,green:0.08,blue:0.11,alpha:1),ending:NSColor(srgbRed:0.21,green:0.2,blue:0.28,alpha:1))!.draw(in:panel,angle:90)
    /// 按左上角尖端和长度绘制指针。
    func pointer(_ x:Double,_ y:Double,_ size:Double,_ color:NSColor) {
        c.setFillColor(color.cgColor);c.move(to:CGPoint(x:x,y:y))
        c.addLine(to:CGPoint(x:x+size,y:y-size*0.36));c.addLine(to:CGPoint(x:x+size*0.52,y:y-size*0.52))
        c.addLine(to:CGPoint(x:x+size*0.36,y:y-size));c.closePath();c.fillPath()
    }
    pointer(208,801,449,NSColor(srgbRed:0.68,green:0.58,blue:1,alpha:1))
    pointer(497,513,322,NSColor(srgbRed:0.4,green:0.87,blue:0.78,alpha:1))
    pointer(604,816,222,NSColor(srgbRed:1,green:0.56,blue:0.41,alpha:1))
    NSGraphicsContext.restoreGraphicsState()
    for multiplier in [1,2] {
        let pt=edge/multiplier
        if [16,32,128,256,512].contains(pt) {
            let name=".build/Flock.iconset/icon_\(pt)x\(pt)"+(multiplier==2 ? "@2x":"")+".png"
            try img.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:name))
        }
    }
}

for size in [16,32,64,128,256,512,1024] { try drawIcon(size) }
