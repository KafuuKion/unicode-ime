/// Available one-way fraction output formats.
public enum FractionStyle: String, CaseIterable, Identifiable, Sendable {
    case superSubscript
    case plainSlash
    case numerator
    case denominator
    case vulgar

    public var id: Self { self }

    public var title: String {
        switch self {
        case .superSubscript: "Super/Subscript Fraction"
        case .plainSlash: "Spaced Plain Slash"
        case .numerator: "Numerator Only"
        case .denominator: "Denominator Only"
        case .vulgar: "Vulgar Fraction"
        }
    }
}
