import Foundation

/// A concise, user-facing error produced by a conversion that cannot safely continue.
public enum UnicodeConversionError: LocalizedError, Equatable, Sendable {
    case invalidPercentEncoding(String)
    case invalidUTF8
    case invalidUnicodeEscape(String)
    case invalidIDN(String)

    public var errorDescription: String? {
        switch self {
        case .invalidPercentEncoding(let fragment):
            "Invalid percent escape: \(fragment)"
        case .invalidUTF8:
            "Percent escapes do not form valid UTF-8."
        case .invalidUnicodeEscape(let fragment):
            "Invalid Unicode escape: \(fragment)"
        case .invalidIDN(let reason):
            "Invalid domain name: \(reason)"
        }
    }
}
