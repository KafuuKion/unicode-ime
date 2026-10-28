/// Compatibility entry point retained for clients built before the width conversion group.
internal enum HalfwidthKatakanaConverter {
    static func convert(_ input: String) -> String {
        WidthConverter.halfwidth(input)
    }
}
