/// Shared Unicode transformations used by the host app and keyboard extension.
public enum UnicodeTransformer {
    /// Returns the supplied text without changing its contents.
    public static func identity(_ input: String) -> String {
        input
    }

    /// Replaces supported ASCII scalars with the selected Unicode style.
    /// Unsupported scalars are preserved exactly and input is not normalized.
    public static func transform(_ input: String, style: TextStyle) -> String {
        var result = ""
        result.reserveCapacity(input.utf8.count)

        if style.reordersGraphemes {
            for character in input.reversed() {
                appendMappedScalars(character.unicodeScalars, style: style, to: &result)
            }
        } else {
            appendMappedScalars(input.unicodeScalars, style: style, to: &result)
        }

        return result
    }

    /// Encodes supported common English text as six-dot Unicode Braille.
    /// Unsupported text is preserved exactly.
    public static func encodeBraille(_ input: String) -> String {
        BrailleCodec.encode(input)
    }

    /// Decodes six-dot Unicode Braille using deterministic common-English choices.
    /// Unsupported cells and non-Braille text are preserved exactly.
    public static func decodeBraille(_ input: String) -> String {
        BrailleCodec.decode(input)
    }

    /// Formats one signed ASCII `numerator/denominator` expression.
    /// Invalid input and unavailable vulgar fractions are preserved exactly.
    public static func transformFraction(_ input: String, style: FractionStyle) -> String {
        FractionConverter.transform(input, style: style)
    }

    /// Applies a catalog or custom interleave string at the requested grapheme-aware position.
    public static func interleave(
        _ input: String,
        character: InterleaveCharacter,
        custom: String = "",
        position: InterleavePosition
    ) -> String {
        let separator = character.value ?? custom
        return InterleaveConverter.transform(input, separator: separator, position: position)
    }

    /// Adds one fixed combining-overlay sequence after every extended grapheme.
    public static func applyCombiningEffect(_ input: String, effect: CombiningEffect) -> String {
        CombiningEffectConverter.apply(input, effect: effect)
    }

    /// Adds random Zalgo marks using system randomness.
    public static func applyZalgo(
        _ input: String,
        count: Int,
        placement: ZalgoPlacement,
        skipWhitespace: Bool
    ) -> String {
        var generator = SystemRandomNumberGenerator()
        return CombiningEffectConverter.zalgo(
            input,
            count: count,
            placement: placement,
            skipWhitespace: skipWhitespace,
            using: &generator
        )
    }

    /// Adds reproducible Zalgo marks for a stable live preview and explicit regeneration.
    public static func applyZalgo(
        _ input: String,
        count: Int,
        placement: ZalgoPlacement,
        skipWhitespace: Bool,
        seed: UInt64
    ) -> String {
        var generator = LinearCongruentialGenerator(seed: seed)
        return CombiningEffectConverter.zalgo(
            input,
            count: count,
            placement: placement,
            skipWhitespace: skipWhitespace,
            using: &generator
        )
    }

    /// Percent-encodes every non-ASCII UTF-8 byte while preserving ASCII exactly.
    public static func encodePercent(_ input: String) -> String {
        PercentEncodingConverter.encode(input)
    }

    /// Decodes embedded percent byte runs as UTF-8.
    public static func decodePercent(_ input: String) throws -> String {
        try PercentEncodingConverter.decode(input)
    }

    /// Encodes every Unicode scalar using the selected escape syntax.
    public static func encodeUnicodeEscapes(
        _ input: String,
        format: UnicodeEscapeFormat
    ) -> String {
        UnicodeEscapeConverter.encode(input, format: format)
    }

    /// Decodes supported embedded Unicode escape forms and preserves invalid candidates.
    public static func decodeUnicodeEscapes(
        _ input: String,
        mode: UnicodeEscapeMode
    ) -> UnicodeEscapeDecodingResult {
        UnicodeEscapeConverter.decode(input, mode: mode)
    }

    /// Converts a Unicode domain to validated nontransitional UTS #46 A-labels.
    public static func encodeIDN(_ input: String) throws -> String {
        try IDNConverter.encode(input)
    }

    /// Converts validated A-labels to Unicode using the first-party RFC 3492 codec.
    public static func decodeIDN(_ input: String) throws -> String {
        try IDNConverter.decode(input)
    }

    /// The approved dakuten categories: every non-whitespace grapheme.
    public static let defaultDakutenCategories: Set<DakutenCategory> = [
        .lettersKanaHanNumbers,
        .punctuationAndSymbols,
        .emoji,
    ]

    /// Appends a Kana voicing mark after graphemes in the selected categories.
    public static func applyKanaCombiningMark(
        _ input: String,
        mark: KanaCombiningMark,
        categories: Set<DakutenCategory> = defaultDakutenCategories
    ) -> String {
        DakutenConverter.convert(input, mark: mark, categories: categories)
    }

    /// Converts every supported width pair to halfwidth. Voicing marks after Katakana
    /// use combining marks; standalone spacing marks retain their own width pair.
    public static func toHalfwidth(_ input: String) -> String {
        WidthConverter.halfwidth(input)
    }

    /// Converts every supported width pair to fullwidth and composes voiced Katakana.
    public static func toFullwidth(_ input: String) -> String {
        WidthConverter.fullwidth(input)
    }

    /// Converts fullwidth and halfwidth Katakana to Hiragana without changing other text.
    public static func toHiragana(_ input: String) -> String {
        WidthConverter.hiragana(input)
    }

    /// Converts Hiragana to fullwidth Katakana without changing other text.
    public static func toKatakana(_ input: String) -> String {
        WidthConverter.katakana(input)
    }

    /// Hides printable ASCII as Unicode tag scalars, preserving unsupported text exactly.
    public static func toTagCharacters(_ input: String) -> String {
        transform(input, style: .tag)
    }

    public static func tagScalarCount(_ input: String) -> Int {
        input.unicodeScalars.filter { (0xE0020...0xE007E).contains($0.value) }.count
    }

    /// Compatibility alias for the general halfwidth conversion.
    public static func toHalfwidthKatakana(_ input: String) -> String {
        toHalfwidth(input)
    }

    private static func appendMappedScalars<S: Sequence>(
        _ scalars: S,
        style: TextStyle,
        to result: inout String
    ) where S.Element == Unicode.Scalar {
        for scalar in scalars {
            result.unicodeScalars.append(style.replacement(for: scalar) ?? scalar)
        }
    }
}
