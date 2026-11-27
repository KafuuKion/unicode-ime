import Foundation
import PDFKit

guard CommandLine.arguments.count == 2,
      let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])),
      document.pageCount == 531 else {
    fatalError("Expected the 531-page Korean curriculum editing reference, Volume II")
}

for pageIndex in 49 ... 61 {
    guard let text = document.page(at: pageIndex)?.string else {
        fatalError("Could not extract PDF page \(pageIndex + 1)")
    }
    print("### \(pageIndex + 1)")
    print(text)
}
