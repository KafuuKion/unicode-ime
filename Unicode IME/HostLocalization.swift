import Foundation
import UnicodeCore

enum SharedHostSettings {
    static let isUITesting = ProcessInfo.processInfo.arguments.contains("--ui-testing") || (Bundle.main.object(forInfoDictionaryKey: "UnicodeIMEAcceptanceMode") as? String) == "YES" || (Bundle.main.object(forInfoDictionaryKey: "UnicodeIMEAcceptanceMode") as? Bool) == true
    static let store: UserDefaults = {
        if isUITesting {
            let name = "com.kafuukion.Unicode-IME.ui-testing"
            let store = UserDefaults(suiteName: name)!
            store.removePersistentDomain(forName: name)
            store.register(defaults: ["host.appLanguage": "en", "host.appTheme": "light", "host.appearance": "snowMiku", "host.selectedTextStyle": "sans", "host.favoriteTextStyles": ""])
            return store
        }
        return UserDefaults(suiteName: "group.com.kafuukion.Unicode-IME") ?? .standard
    }()
}

enum HostLocalization {
    static var currentLanguage: String {
        SharedHostSettings.store.string(forKey: "host.appLanguage") ?? "system"
    }

    private static var languageBundle: Bundle {
        let lang = currentLanguage
        if lang != "system",
           let path = Bundle.main.path(forResource: lang, ofType: "lproj"),
           let bundle = Bundle(path: path) {
            return bundle
        }
        return .main
    }

    static func string(_ key: String) -> String {
        // English is the development language and has no separate en.lproj.
        // Bundle.main would otherwise choose the system's preferred localization.
        if currentLanguage == "en" { return key }
        return NSLocalizedString(key, bundle: languageBundle, value: key, comment: "")
    }

    static func format(_ key: String, _ arguments: CVarArg...) -> String {
        let currentLocale: Locale
        let lang = currentLanguage
        if lang != "system" {
            currentLocale = Locale(identifier: lang)
        } else {
            currentLocale = .current
        }
        return String(format: string(key), locale: currentLocale, arguments: arguments)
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

    static func invisibleTagPreviewDescription(scalarCount: Int) -> String {
        let key = scalarCount == 1
            ? "%lld invisible tag scalar"
            : "%lld invisible tag scalars"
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

extension HanRegion {
    var hostLocalizedTitle: String {
        switch self {
        case .cn: HostLocalization.string("Simplified Chinese (Mainland China)")
        case .tw: HostLocalization.string("Traditional Chinese (Taiwan)")
        case .hk: HostLocalization.string("Traditional Chinese (Hong Kong)")
        case .jp: HostLocalization.string("Japanese Kanji")
        case .kr: HostLocalization.string("Korean Hanja")
        }
    }

    var hostTypesettingLanguage: Locale.Language {
        let identifier = switch self {
        case .cn: "zh-Hans-CN"
        case .tw: "zh-Hant-TW"
        case .hk: "zh-Hant-HK"
        case .jp: "ja"
        case .kr: "ko"
        }
        return Locale.Language(identifier: identifier)
    }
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
