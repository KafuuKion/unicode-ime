import Foundation
import UnicodeCore

enum KeyboardTransformation: Equatable, Sendable {
    case dakuten
    case handakuten
    case halfwidthKatakana
    case fullwidth
    case hiragana
    case katakana
    case han(from: HanRegion, to: HanRegion, regionalTerms: Bool)
    case tag
    case interleave(InterleaveCharacter, custom: String, InterleavePosition)
    case zalgo(count: Int, placement: ZalgoPlacement, skipWhitespace: Bool, seed: UInt64)
    case fixedOverlay(CombiningEffect)
    case percentEncode
    case percentDecode
    case fraction(FractionStyle)
    case idnEncode
    case idnDecode
    case brailleEncode
    case brailleDecode

    var title: String {
        switch self {
        case .dakuten: "Dakuten"
        case .handakuten: "Handakuten"
        case .halfwidthKatakana: "Halfwidth"
        case .fullwidth: "Fullwidth"
        case .hiragana: "Hiragana"
        case .katakana: "Katakana"
        case .han: "Convert Han Characters"
        case .tag: "Tag Characters"
        case .interleave: "Interleave"
        case .zalgo: "Zalgo"
        case .fixedOverlay: "Fixed Overlay"
        case .percentEncode: "URL Percent Encode"
        case .percentDecode: "URL Percent Decode"
        case .fraction(let style): style.title
        case .idnEncode: "IDN Encode"
        case .idnDecode: "IDN Decode"
        case .brailleEncode: "Braille Encode"
        case .brailleDecode: "Braille Decode"
        }
    }
}

enum KeyboardEscapeOperation: Equatable, Sendable {
    case encode(UnicodeEscapeFormat)
    case decode(UnicodeEscapeMode)

    var title: String {
        switch self {
        case .encode(let format): "Escape Encode · \(format.title)"
        case .decode(let mode): "Escape Decode · \(mode.title)"
        }
    }
}

enum KeyboardOperationDescriptor: Equatable, Sendable {
    case style(TextStyle)
    case transformation(KeyboardTransformation)
    case unicodeEscape(KeyboardEscapeOperation)

    var title: String {
        switch self {
        case .style(let style): style.title
        case .transformation(let transformation): transformation.title
        case .unicodeEscape(let operation): operation.title
        }
    }

    var localizedTitle: String {
        switch self {
        case .style(let style): KeyboardText.string(style.title)
        case .transformation(let transformation): KeyboardText.string(transformation.title)
        case .unicodeEscape(.encode(let format)): KeyboardText.format("Escape Encode · %@", KeyboardText.string(format.title))
        case .unicodeEscape(.decode(let mode)): KeyboardText.format("Escape Decode · %@", KeyboardText.string(mode.title))
        }
    }

    func perform(on input: String, dakutenCategories: Set<DakutenCategory>) -> KeyboardOperationResult {
        switch self {
        case .style(let style):
            return KeyboardOperationResult(output: UnicodeTransformer.transform(input, style: style))
        case .transformation(let operation):
            return operation.perform(on: input, dakutenCategories: dakutenCategories)
        case .unicodeEscape(let operation):
            switch operation {
            case .encode(let format):
                return KeyboardOperationResult(
                    output: UnicodeTransformer.encodeUnicodeEscapes(input, format: format)
                )
            case .decode(let mode):
                let result = UnicodeTransformer.decodeUnicodeEscapes(input, mode: mode)
                return KeyboardOperationResult(output: result.output, warningMessages: result.issues.map { KeyboardText.errorDescription($0) })
            }
        }
    }
}

struct KeyboardOperationResult {
    let output: String
    let errorMessage: String?
    let warningMessages: [String]

    init(output: String, errorMessage: String? = nil, warningMessages: [String] = []) {
        self.output = output
        self.errorMessage = errorMessage
        self.warningMessages = warningMessages
    }

    var succeeded: Bool { errorMessage == nil }
}

private extension KeyboardTransformation {
    func perform(on input: String, dakutenCategories: Set<DakutenCategory>) -> KeyboardOperationResult {
        switch self {
        case .dakuten:
            return KeyboardOperationResult(
                output: UnicodeTransformer.applyKanaCombiningMark(
                    input,
                    mark: .dakuten,
                    categories: dakutenCategories
                )
            )
        case .handakuten:
            return KeyboardOperationResult(
                output: UnicodeTransformer.applyKanaCombiningMark(
                    input,
                    mark: .handakuten,
                    categories: dakutenCategories
                )
            )
        case .halfwidthKatakana:
            return KeyboardOperationResult(output: UnicodeTransformer.toHalfwidth(input))
        case .fullwidth:
            return KeyboardOperationResult(output: UnicodeTransformer.toFullwidth(input))
        case .hiragana:
            return KeyboardOperationResult(output: UnicodeTransformer.toHiragana(input))
        case .katakana:
            return KeyboardOperationResult(output: UnicodeTransformer.toKatakana(input))
        case .han(let from, let to, let regionalTerms):
            return KeyboardOperationResult(output: HanConverter.convert(input, from: from, to: to, regionalTerms: regionalTerms))
        case .tag:
            return KeyboardOperationResult(output: UnicodeTransformer.toTagCharacters(input))
        case .interleave(let character, let custom, let position):
            return KeyboardOperationResult(
                output: UnicodeTransformer.interleave(
                    input,
                    character: character,
                    custom: custom,
                    position: position
                )
            )
        case .zalgo(let count, let placement, let skipWhitespace, let seed):
            return KeyboardOperationResult(
                output: UnicodeTransformer.applyZalgo(
                    input,
                    count: count,
                    placement: placement,
                    skipWhitespace: skipWhitespace,
                    seed: seed
                )
            )
        case .fixedOverlay(let effect):
            return KeyboardOperationResult(
                output: UnicodeTransformer.applyCombiningEffect(input, effect: effect)
            )
        case .percentEncode:
            return KeyboardOperationResult(output: UnicodeTransformer.encodePercent(input))
        case .percentDecode:
            do {
                return KeyboardOperationResult(output: try UnicodeTransformer.decodePercent(input))
            } catch {
                return KeyboardOperationResult(output: input, errorMessage: KeyboardText.errorDescription(error))
            }
        case .fraction(let style):
            return KeyboardOperationResult(
                output: UnicodeTransformer.transformFraction(input, style: style)
            )
        case .idnEncode:
            do {
                return KeyboardOperationResult(output: try UnicodeTransformer.encodeIDN(input))
            } catch {
                return KeyboardOperationResult(output: input, errorMessage: KeyboardText.errorDescription(error))
            }
        case .idnDecode:
            do {
                return KeyboardOperationResult(output: try UnicodeTransformer.decodeIDN(input))
            } catch {
                return KeyboardOperationResult(output: input, errorMessage: KeyboardText.errorDescription(error))
            }
        case .brailleEncode:
            return KeyboardOperationResult(output: UnicodeTransformer.encodeBraille(input))
        case .brailleDecode:
            return KeyboardOperationResult(output: UnicodeTransformer.decodeBraille(input))
        }
    }
}

enum KeyboardTransformationCatalog {
    static let hanTitle = "CJK Han Character Conversion"

    struct Group: Identifiable {
        let title: String
        let operations: [KeyboardOperationDescriptor]
        var id: String { title }
    }

    static func groups(
        interleaveCharacter: InterleaveCharacter,
        customInterleave: String,
        interleavePosition: InterleavePosition,
        zalgoCount: Int,
        zalgoPlacement: ZalgoPlacement,
        zalgoSkipWhitespace: Bool,
        zalgoSeed: UInt64,
        combiningEffect: CombiningEffect,
        hanConversion: KeyboardTransformation
    ) -> [Group] {
        [
            Group(title: "Dakuten/handakuten", operations: [
                .transformation(.dakuten),
                .transformation(.handakuten)
            ]),
            Group(title: "Fullwidth and halfwidth", operations: [
                .transformation(.halfwidthKatakana),
                .transformation(.fullwidth),
                .transformation(.hiragana),
                .transformation(.katakana)
            ]),
            Group(title: hanTitle, operations: [.transformation(hanConversion)]),
            Group(title: "Interleave", operations: [
                .transformation(.interleave(
                    interleaveCharacter,
                    custom: customInterleave,
                    interleavePosition
                ))
            ]),
            Group(title: "Zalgo and fixed overlays", operations: [
                .transformation(.zalgo(
                    count: zalgoCount,
                    placement: zalgoPlacement,
                    skipWhitespace: zalgoSkipWhitespace,
                    seed: zalgoSeed
                )),
                .transformation(.fixedOverlay(combiningEffect))
            ]),
            Group(title: "Percent encoding", operations: [
                .transformation(.percentEncode),
                .transformation(.percentDecode)
            ]),
            Group(title: "Fractions", operations: FractionStyle.allCases.map {
                .transformation(.fraction($0))
            }),
            Group(title: "IDN/Punycode", operations: [
                .transformation(.idnEncode),
                .transformation(.idnDecode)
            ]),
            Group(title: "Braille", operations: [
                .transformation(.brailleEncode),
                .transformation(.brailleDecode)
            ]),
            Group(title: "Tag", operations: [.transformation(.tag)])
        ]
    }
}
