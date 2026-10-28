import CryptoKit
import Foundation

private struct Fixture: Decodable { let groups: [Group] }
private struct Group: Decodable { let id: String; let inputs: [String]; let operations: [String] }
private struct Digest: Encodable { let group: String; let operation: String; let count: Int; let sha256: String }

@main
private struct CoreParityRunner {
    static func main() throws {
        let fixture = try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
        var result: [Digest] = []
        for group in fixture.groups {
            for operation in group.operations {
                var digest = SHA256()
                for input in group.inputs {
                    let output: String
                    switch operation {
                    case "halfwidth": output = UnicodeTransformer.toHalfwidth(input)
                    case "fullwidth": output = UnicodeTransformer.toFullwidth(input)
                    case "hiragana": output = UnicodeTransformer.toHiragana(input)
                    case "katakana": output = UnicodeTransformer.toKatakana(input)
                    case "tag": output = UnicodeTransformer.toTagCharacters(input)
                    default: output = UnicodeTransformer.transform(input, style: TextStyle(rawValue: operation)!)
                    }
                    let bytes = Data(output.utf8)
                    var length = UInt32(bytes.count).littleEndian
                    withUnsafeBytes(of: &length) { digest.update(data: Data($0)) }
                    digest.update(data: bytes)
                }
                let hash = digest.finalize().map { String(format: "%02x", $0) }.joined()
                result.append(Digest(group: group.id, operation: operation, count: group.inputs.count, sha256: hash))
            }
        }
        FileHandle.standardOutput.write(try JSONEncoder().encode(result))
    }
}
