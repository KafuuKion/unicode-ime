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
    case interleave(InterleaveCharacter, custom: String, InterleavePosition)
    case zalgo(count: Int, placement: ZalgoPlacement, skipWhitespace: Bool, seed: UInt64)
    case fixedOverlay(CombiningEffect)
    case fraction(FractionStyle)

    var title: String {
        switch self {
        case .dakuten: "Dakuten"
        case .handakuten: "Handakuten"
        case .halfwidthKatakana: "Halfwidth"
        case .fullwidth: "Fullwidth"
        case .hiragana: "Hiragana"
        case .katakana: "Katakana"
        case .han: "Convert Han Characters"
        case .interleave: "Interleave"
        case .zalgo: "Zalgo"
        case .fixedOverlay: "Fixed Overlay"
        case .fraction(let style): style.title
        }
    }
}

enum KeyboardCodec: Equatable, Sendable {
    case unicodeEncode(UnicodeEscapeFormat)
    case unicodeDecode(UnicodeEscapeMode)
    case textEncode(TextCharset, ByteFormat)
    case textDecode(TextCharset, ByteFormat)
    case byteConvert(from: ByteFormat, to: ByteFormat)
    case byteTranscode(from: ByteFormat, to: ByteFormat, source: TextCharset, target: TextCharset)
    case jsonEncode(quoted: Bool)
    case jsonDecode
    case base64Encode(urlSafe: Bool)
    case base64Decode
    case idnEncode
    case idnDecode
    case brailleEncode
    case brailleDecode
    case tagEncode
    case tagDecode
    case percentEncode
    case percentDecode
    case emojiEncode(carrier: String, badApple: Bool)
    case emojiDecode(badApple: Bool)

    var localizedTitle: String {
        switch self {
        case .unicodeEncode(let format): KeyboardText.format("Escape Encode (%@)", KeyboardText.string(format.title))
        case .unicodeDecode(let mode): KeyboardText.format("Escape Decode (%@)", KeyboardText.string(mode.title))
        case .textEncode(let charset, let format):
            KeyboardText.format("Text Encode (%@, %@)", charset.title, KeyboardText.string(format.keyboardTitle))
        case .textDecode(let charset, let format):
            KeyboardText.format("Text Decode (%@, %@)", charset.title, KeyboardText.string(format.keyboardTitle))
        case .byteConvert(let from, let to):
            KeyboardText.format("Convert Bytes (%@ → %@)", KeyboardText.string(from.keyboardTitle), KeyboardText.string(to.keyboardTitle))
        case .byteTranscode(let from, let to, let source, let target):
            KeyboardText.format("Convert Bytes (%@ %@ → %@ %@)", source.title, KeyboardText.string(from.keyboardTitle), target.title, KeyboardText.string(to.keyboardTitle))
        case .jsonEncode: KeyboardText.string("JSON String Encode")
        case .jsonDecode: KeyboardText.string("JSON String Decode")
        case .base64Encode: KeyboardText.string("Base64 Encode")
        case .base64Decode: KeyboardText.string("Base64 Decode")
        case .idnEncode: KeyboardText.string("IDN Encode")
        case .idnDecode: KeyboardText.string("IDN Decode")
        case .brailleEncode: KeyboardText.string("Braille Encode")
        case .brailleDecode: KeyboardText.string("Braille Decode")
        case .tagEncode: KeyboardText.string("Tag Encode")
        case .tagDecode: KeyboardText.string("Tag Decode")
        case .percentEncode: KeyboardText.string("URL Percent Encode")
        case .percentDecode: KeyboardText.string("URL Percent Decode")
        case .emojiEncode: KeyboardText.string("Emoji Encode")
        case .emojiDecode: KeyboardText.string("Emoji Decode")
        }
    }

    func perform(on input: String) -> KeyboardOperationResult {
        do {
            let output: String
            switch self {
            case .unicodeEncode(let format):
                output = UnicodeTransformer.encodeUnicodeEscapes(input, format: format)
            case .unicodeDecode(let mode):
                let result = UnicodeTransformer.decodeUnicodeEscapes(input, mode: mode)
                return KeyboardOperationResult(
                    output: result.output,
                    warningMessages: result.issues.map { KeyboardText.errorDescription($0) }
                )
            case .textEncode(let charset, let format):
                output = try UnicodeTransformer.encodeBytes(input, charset: charset, format: format)
            case .textDecode(let charset, let format):
                output = try UnicodeTransformer.decodeBytes(input, charset: charset, format: format)
            case .byteConvert(let from, let to):
                output = try UnicodeTransformer.convertBytes(input, from: from, to: to)
            case .byteTranscode(let from, let to, let source, let target):
                output = try UnicodeTransformer.decodeBytes(
                    input, charset: source, format: from, target: target, targetFormat: to
                )
            case .jsonEncode(let quoted):
                output = UnicodeTransformer.encodeJSONString(input, quoted: quoted)
            case .jsonDecode:
                output = try UnicodeTransformer.decodeJSONString(input)
            case .base64Encode(let urlSafe):
                output = UnicodeTransformer.encodeBase64(input, urlSafe: urlSafe)
            case .base64Decode:
                output = try UnicodeTransformer.decodeBase64(input)
                // A whitespace-only selection must not turn Apply into a deletion.
                if output.isEmpty && !input.isEmpty { throw TextCodecError.invalidBase64 }
            case .idnEncode:
                output = try UnicodeTransformer.encodeIDN(input)
            case .idnDecode:
                output = try UnicodeTransformer.decodeIDN(input)
            case .brailleEncode:
                output = UnicodeTransformer.encodeBraille(input)
            case .brailleDecode:
                output = UnicodeTransformer.decodeBraille(input)
            case .tagEncode:
                output = UnicodeTransformer.toTagCharacters(input)
            case .tagDecode:
                output = UnicodeTransformer.fromTagCharacters(input)
            case .percentEncode:
                output = UnicodeTransformer.encodePercent(input)
            case .percentDecode:
                output = try UnicodeTransformer.decodePercent(input)
            case .emojiEncode(let carrier, let badApple):
                output = try UnicodeTransformer.encodeEmoji(input, carrier: carrier, badApple: badApple)
            case .emojiDecode(let badApple):
                output = try UnicodeTransformer.decodeEmoji(input, badApple: badApple)
            }
            if output.isEmpty && !input.isEmpty {
                return KeyboardOperationResult(output: output, errorMessage: KeyboardText.string("The result is empty."))
            }
            return KeyboardOperationResult(output: output)
        } catch {
            return KeyboardOperationResult(output: input, errorMessage: KeyboardText.errorDescription(error))
        }
    }
}

enum KeyboardOperationDescriptor: Equatable, Sendable {
    case style(TextStyle)
    case restore(RestoreSource)
    case transformation(KeyboardTransformation)
    case codec(KeyboardCodec)

    var localizedTitle: String {
        switch self {
        case .style(let style): KeyboardText.string(style.title)
        case .restore: KeyboardText.string("Restore Text")
        case .transformation(let transformation): KeyboardText.string(transformation.title)
        case .codec(let codec): codec.localizedTitle
        }
    }

    func perform(on input: String, dakutenCategories: Set<DakutenCategory>) -> KeyboardOperationResult {
        switch self {
        case .style(let style):
            return KeyboardOperationResult(output: UnicodeTransformer.transform(input, style: style))
        case .restore(let source):
            let output = TextRestorer.restore(input, source: source)
            // A selection made entirely of removable marks must never turn Apply into a deletion.
            guard !output.isEmpty || input.isEmpty else {
                return KeyboardOperationResult(output: output, errorMessage: KeyboardText.string("The result is empty."))
            }
            return KeyboardOperationResult(output: output)
        case .transformation(let operation):
            return operation.perform(on: input, dakutenCategories: dakutenCategories)
        case .codec(let codec):
            return codec.perform(on: input)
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
        case .fraction(let style):
            return KeyboardOperationResult(
                output: UnicodeTransformer.transformFraction(input, style: style)
            )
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
            Group(title: "Fractions", operations: FractionStyle.allCases.map {
                .transformation(.fraction($0))
            })
        ]
    }
}
