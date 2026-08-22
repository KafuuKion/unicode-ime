import Foundation
import UnicodeCore

enum HostLocalization {
    static func string(_ key: String) -> String {
        NSLocalizedString(key, bundle: .main, value: key, comment: "")
    }

    static func format(_ key: String, _ arguments: CVarArg...) -> String {
        String(format: string(key), locale: .current, arguments: arguments)
    }

    static func errorDescription(_ error: Error) -> String {
        guard let conversionError = error as? UnicodeConversionError else {
            return error.localizedDescription
        }
        return conversionError.hostLocalizedDescription
    }

    static func invisibleTagDescription(scalarCount: Int) -> String {
        let key = scalarCount == 1
            ? "%lld invisible tag scalar; unsupported text remains visible"
            : "%lld invisible tag scalars; unsupported text remains visible"
        return format(key, scalarCount)
    }
}

extension TextStyle {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension FractionStyle {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension InterleavePosition {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension InterleaveCharacter {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension ZalgoPlacement {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension CombiningEffect {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension DakutenCategory {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension UnicodeEscapeMode {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension UnicodeEscapeFormat {
    var hostLocalizedTitle: String { HostLocalization.string(title) }
}

extension UnicodeConversionError {
    var hostLocalizedDescription: String {
        switch self {
        case .invalidPercentEncoding(let fragment):
            HostLocalization.format("Invalid percent escape: %@", fragment)
        case .invalidUTF8:
            HostLocalization.string("Percent escapes do not form valid UTF-8.")
        case .invalidUnicodeEscape(let fragment):
            HostLocalization.format("Invalid Unicode escape: %@", fragment)
        case .invalidIDN(let reason):
            HostLocalization.format(
                "Invalid domain name: %@",
                HostLocalization.string(reason)
            )
        }
    }
}
