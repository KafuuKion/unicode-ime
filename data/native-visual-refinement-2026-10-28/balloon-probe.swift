import Foundation
import SwiftUI

@main
struct BalloonGeometryProbe {
    static func rect(_ value: CGRect) -> [Double] { [Double(value.minX), Double(value.minY), Double(value.width), Double(value.height)] }
    static func point(_ value: CGPoint) -> [Double] { [Double(value.x), Double(value.y)] }
    static func close(_ actual: CGFloat, _ expected: CGFloat) { precondition(abs(actual - expected) < 0.000_001) }

    @MainActor
    static func main() throws {
        let layout = SnowBalloon.CardLayout()
        let fit = CGFloat(74) / 1400
        close(layout.side, 74)
        close(layout.svgFrame.width, 1000 * fit)
        close(layout.svgFrame.height, 1400 * fit)
        close(layout.figureCenter.x - layout.drawingOutset, (74 - 1000 * fit) / 2 + 500 * fit)
        close(layout.figureCenter.y - layout.drawingOutset, 500 * fit)
        close(layout.rotationOrigin.x - layout.drawingOutset, 74 * 0.5)
        close(layout.rotationOrigin.y - layout.drawingOutset, 74 * 0.35714)
        var shapes = HostSnowArtwork.publicBalloons
        var localLoaded = false
        if CommandLine.arguments.count > 1 {
            let url = URL(fileURLWithPath: CommandLine.arguments[1])
            if FileManager.default.fileExists(atPath: url.path) {
                let object = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
                let values = (object["shapes"] as! [[String: Any]]).map { value -> [String: Any] in var result = value; result["evenodd"] = true; return result }
                let data = try JSONSerialization.data(withJSONObject: values)
                shapes += try JSONDecoder().decode([HostSnowArtwork.Balloon].self, from: data)
                localLoaded = true
            }
        }
        let canvas = CGRect(x: 0, y: 0, width: layout.canvasSide, height: layout.canvasSide)
        let legacyCanvas = CGRect(x: 0, y: 0, width: 74, height: 74)
        var cases = 0, summaries: [[String: Any]] = [], legacyClipped: [String] = []
        for art in shapes {
            let oldScale = CGFloat(74) * 0.88 / 300
            let oldTransform = CGAffineTransform(a: oldScale, b: 0, c: 0, d: oldScale, tx: 37 - art.cx * oldScale, ty: 37 - art.cy * oldScale)
            let oldBounds = SnowBalloon.paintBounds(for: art).applying(oldTransform)
            if !legacyCanvas.contains(oldBounds) { legacyClipped.append(art.id) }
            var minMargin = CGFloat.greatestFiniteMagnitude
            var samples: [[String: Any]] = []
            for halfDegree in -40...40 {
                let angle = Double(halfDegree) / 2
                let bounds = SnowBalloon.cardPaintBounds(for: art, angle: angle, layout: layout)
                let rotatedSVG = layout.rotatedSVGFrame(angle)
                precondition(canvas.contains(bounds), "Paint clipped: \(art.id) at \(angle): \(bounds)")
                precondition(canvas.contains(rotatedSVG), "SVG viewport clipped at \(angle): \(rotatedSVG)")
                minMargin = min(minMargin, bounds.minX, bounds.minY, canvas.maxX - bounds.maxX, canvas.maxY - bounds.maxY)
                if halfDegree == -40 || halfDegree == 0 || halfDegree == 40 { samples.append(["angle": angle, "paintBounds": rect(bounds), "svgViewportBounds": rect(rotatedSVG)]) }
                cases += 1
            }
            summaries.append(["shape": art.id, "frontScale": Double(fit * art.scale), "legacyPaintBounds": rect(oldBounds), "minimumCanvasMargin": Double(minMargin), "samples": samples])
        }
        precondition(legacyClipped.contains("bunny"), "Regression probe must reproduce the old bunny-ear crop")
        let report: [String: Any] = [
            "layoutSide": Double(layout.side), "canvasSide": Double(layout.canvasSide), "drawingOutset": Double(layout.drawingOutset),
            "svgIntrinsicSize": [1000, 1400], "svgContainedFrame": rect(layout.svgFrame), "figureCenter": point(layout.figureCenter), "rotationOrigin": point(layout.rotationOrigin),
            "angleRange": [-20, 20], "angleStep": 0.5, "shapeCount": shapes.count, "caseCount": cases, "localSweetShapesIncluded": localLoaded,
            "legacyClippedShapes": legacyClipped, "allPaintAndRotatedSVGViewportsInsideCanvas": true, "shapes": summaries,
            "limits": ["Geometry and stroke bounds; actual App window acceptance is separate", "Does not claim that a parent scroll container cannot clip an overlay"]
        ]
        let data = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys])
        print(String(decoding: data, as: UTF8.self))
    }
}
