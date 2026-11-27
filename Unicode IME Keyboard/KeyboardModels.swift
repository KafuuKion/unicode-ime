import Foundation
import SwiftUI
import UIKit
import UnicodeCore

enum KeyboardPanel: String, CaseIterable, Identifiable {
    case textStyles
    case transformations
    case unicodeEscapes

    var id: Self { self }

    var title: String {
        switch self {
        case .textStyles: "Text Styles"
        case .transformations: "Transformations"
        case .unicodeEscapes: "Unicode Escapes"
        }
    }
}

enum KeyboardLayoutMode: String, CaseIterable {
    case letters
    case numbers
    case symbols
    case option
    case optionShift
}

enum KeyboardShiftState: Equatable {
    case off
    case shifted
    case capsLocked

    var isUppercase: Bool { self != .off }
}

enum KeyboardTargetLabel: String {
    case selection = "Selection"
    case sentence = "Sentence"
    case field = "Field"
}

enum KeyboardKeyRole: Hashable {
    case character(String)
    case shift
    case delete
    case mode(KeyboardLayoutMode, String)
    case option
    case globe
    case space
    case `return`
}

struct KeyboardKeyModel: Hashable, Identifiable {
    let id: String
    let role: KeyboardKeyRole
    let widthUnits: CGFloat

    init(_ id: String, role: KeyboardKeyRole, widthUnits: CGFloat = 1) {
        self.id = id
        self.role = role
        self.widthUnits = widthUnits
    }
}

struct KeyboardRowModel: Identifiable {
    let id: String
    let keys: [KeyboardKeyModel]
    let leadingUnits: CGFloat
    let trailingUnits: CGFloat

    init(
        _ id: String,
        keys: [KeyboardKeyModel],
        leadingUnits: CGFloat = 0,
        trailingUnits: CGFloat = 0
    ) {
        self.id = id
        self.keys = keys
        self.leadingUnits = leadingUnits
        self.trailingUnits = trailingUnits
    }
}

enum KeyboardDeviceProfile {
    case phonePortrait
    case phoneLandscape
    case pad

    static func resolve(size: CGSize, idiom: UIUserInterfaceIdiom) -> Self {
        if idiom == .pad { return .pad }
        return size.width >= 600 ? .phoneLandscape : .phonePortrait
    }
}

struct KeyboardGeometry {
    let profile: KeyboardDeviceProfile
    let horizontalInset: CGFloat
    let rowSpacing: CGFloat
    let keySpacing: CGFloat
    let cornerRadius: CGFloat
    let toolbarHeight: CGFloat
    let keyRowHeight: CGFloat

    static func resolve(size: CGSize, idiom: UIUserInterfaceIdiom) -> Self {
        switch KeyboardDeviceProfile.resolve(size: size, idiom: idiom) {
        case .phonePortrait:
            KeyboardGeometry(
                profile: .phonePortrait,
                horizontalInset: 3,
                rowSpacing: 7,
                keySpacing: 6,
                cornerRadius: 5,
                toolbarHeight: 46,
                keyRowHeight: 48
            )
        case .phoneLandscape:
            KeyboardGeometry(
                profile: .phoneLandscape,
                horizontalInset: 34,
                rowSpacing: 5,
                keySpacing: 7,
                cornerRadius: 5,
                toolbarHeight: 44,
                keyRowHeight: 40
            )
        case .pad:
            KeyboardGeometry(
                profile: .pad,
                horizontalInset: 8,
                rowSpacing: 8,
                keySpacing: 8,
                cornerRadius: 7,
                toolbarHeight: 50,
                keyRowHeight: 56
            )
        }
    }

    func rows(
        for layout: KeyboardLayoutMode,
        showsGlobe: Bool
    ) -> [KeyboardRowModel] {
        switch layout {
        case .letters:
            return letterRows(showsGlobe: showsGlobe)
        case .option, .optionShift:
            return optionRows(showsGlobe: showsGlobe)
        case .numbers:
            return numberRows(showsGlobe: showsGlobe)
        case .symbols:
            return symbolRows(showsGlobe: showsGlobe)
        }
    }

    private func characterKeys(_ characters: [String], row: String) -> [KeyboardKeyModel] {
        characters.enumerated().map {
            KeyboardKeyModel("\(row)-\($0.offset)-\($0.element)", role: .character($0.element))
        }
    }

    private func letterRows(showsGlobe: Bool) -> [KeyboardRowModel] {
        let thirdLeading: CGFloat = profile == .pad ? 0.9 : 0
        var bottom: [KeyboardKeyModel] = [
            KeyboardKeyModel("numbers", role: .mode(.numbers, "123"), widthUnits: 1.35),
            KeyboardKeyModel("option", role: .option, widthUnits: 1.15)
        ]
        if showsGlobe {
            bottom.append(KeyboardKeyModel("globe", role: .globe, widthUnits: 1.05))
        }
        bottom.append(KeyboardKeyModel("space", role: .space, widthUnits: profile == .pad ? 5.6 : 4.2))
        bottom.append(KeyboardKeyModel("return", role: .return, widthUnits: profile == .pad ? 2.1 : 1.8))

        return [
            KeyboardRowModel("letters-top", keys: characterKeys(Array("qwertyuiop").map(String.init), row: "top")),
            KeyboardRowModel(
                "letters-home",
                keys: characterKeys(Array("asdfghjkl").map(String.init), row: "home"),
                leadingUnits: profile == .pad ? 0.45 : 0.5,
                trailingUnits: profile == .pad ? 0.45 : 0.5
            ),
            KeyboardRowModel(
                "letters-bottom",
                keys: [KeyboardKeyModel("shift", role: .shift, widthUnits: 1.35)]
                    + characterKeys(Array("zxcvbnm").map(String.init), row: "bottom")
                    + [KeyboardKeyModel("delete", role: .delete, widthUnits: 1.35)],
                leadingUnits: thirdLeading,
                trailingUnits: thirdLeading
            ),
            KeyboardRowModel("letter-controls", keys: bottom)
        ]
    }

    private func optionRows(showsGlobe: Bool) -> [KeyboardRowModel] {
        var controls: [KeyboardKeyModel] = [
            KeyboardKeyModel("letters", role: .mode(.letters, "ABC"), widthUnits: 1.3),
            KeyboardKeyModel("option", role: .option, widthUnits: 1.3)
        ]
        if showsGlobe {
            controls.append(KeyboardKeyModel("globe", role: .globe, widthUnits: 1.05))
        }
        controls.append(KeyboardKeyModel("space", role: .space, widthUnits: 4.7))
        controls.append(KeyboardKeyModel("return", role: .return, widthUnits: 1.9))

        return [
            KeyboardRowModel(
                "option-number",
                keys: characterKeys(["`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="], row: "option-number")
            ),
            KeyboardRowModel(
                "option-top",
                keys: characterKeys(["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "[", "]", "\\"], row: "option-top")
            ),
            KeyboardRowModel(
                "option-home",
                keys: characterKeys(["a", "s", "d", "f", "g", "h", "j", "k", "l", ";", "'"], row: "option-home"),
                leadingUnits: 0.8,
                trailingUnits: 0.8
            ),
            KeyboardRowModel(
                "option-bottom",
                keys: [KeyboardKeyModel("shift", role: .shift, widthUnits: 1.35)]
                    + characterKeys(["z", "x", "c", "v", "b", "n", "m", ",", ".", "/"], row: "option-bottom")
                    + [KeyboardKeyModel("delete", role: .delete, widthUnits: 1.35)]
            ),
            KeyboardRowModel("option-controls", keys: controls)
        ]
    }

    private func numberRows(showsGlobe: Bool) -> [KeyboardRowModel] {
        controlRows(
            top: Array("1234567890").map(String.init),
            middle: ["-", "/", ":", ";", "(", ")", "$", "&", "@", "\""] ,
            bottom: [".", ",", "?", "!", "'"],
            alternate: .symbols,
            alternateLabel: "#+=",
            showsGlobe: showsGlobe
        )
    }

    private func symbolRows(showsGlobe: Bool) -> [KeyboardRowModel] {
        controlRows(
            top: ["[", "]", "{", "}", "#", "%", "^", "*", "+", "="],
            middle: ["_", "\\", "|", "~", "<", ">", "€", "£", "¥", "•"],
            bottom: [".", ",", "?", "!", "'"],
            alternate: .numbers,
            alternateLabel: "123",
            showsGlobe: showsGlobe
        )
    }

    private func controlRows(
        top: [String],
        middle: [String],
        bottom: [String],
        alternate: KeyboardLayoutMode,
        alternateLabel: String,
        showsGlobe: Bool
    ) -> [KeyboardRowModel] {
        var controls: [KeyboardKeyModel] = [
            KeyboardKeyModel("abc", role: .mode(.letters, "ABC"), widthUnits: 1.45)
        ]
        if showsGlobe {
            controls.append(KeyboardKeyModel("globe", role: .globe, widthUnits: 1.05))
        }
        controls.append(KeyboardKeyModel("space", role: .space, widthUnits: 4.7))
        controls.append(KeyboardKeyModel("return", role: .return, widthUnits: 1.9))

        return [
            KeyboardRowModel("number-top", keys: characterKeys(top, row: "number-top")),
            KeyboardRowModel("number-middle", keys: characterKeys(middle, row: "number-middle")),
            KeyboardRowModel(
                "number-bottom",
                keys: [KeyboardKeyModel("alternate", role: .mode(alternate, alternateLabel), widthUnits: 1.6)]
                    + characterKeys(bottom, row: "number-bottom")
                    + [KeyboardKeyModel("delete", role: .delete, widthUnits: 1.6)],
                leadingUnits: profile == .pad ? 1.1 : 0,
                trailingUnits: profile == .pad ? 1.1 : 0
            ),
            KeyboardRowModel("number-controls", keys: controls)
        ]
    }
}

enum KeyboardCatalog {
    static let styleGroups = TextStyle.hostStyleGroups
    static let displayStyles = TextStyle.hostDisplayOrder

    static func directEntryStyle(_ style: TextStyle) -> TextStyle? {
        switch style {
        case .invertedBackwards, .reversedBackwards: nil
        default: style
        }
    }
}

enum SharedKeyboardDefaults {
    static let suiteName = "group.com.kafuukion.Unicode-IME"
    static let appearance = "host.appearance"
    static let theme = "host.appTheme"
    static let blurRadius = "host.blurRadiusPx"
    static let selectedStyle = "host.selectedTextStyle"
    static let favoriteStyles = "host.favoriteTextStyles"
    static let escapeFormat = "host.selectedUnicodeEscapeFormat"
    static let escapeMode = "host.selectedUnicodeEscapeMode"
    static let dakutenLetters = "host.dakuten.lettersKanaHanNumbers"
    static let dakutenPunctuation = "host.dakuten.punctuationAndSymbols"
    static let dakutenEmoji = "host.dakuten.emoji"
    static let dakutenWhitespace = "host.dakuten.whitespace"

    static let selectedPanel = "keyboard.selectedPanel"
    static let layout = "keyboard.layout"
    static let target = "keyboard.target"
    static let doubleSpacePeriod = "keyboard.doubleSpacePeriod"
    static let interleaveCharacter = "keyboard.interleave.character"
    static let interleavePosition = "keyboard.interleave.position"
    static let interleaveCustom = "keyboard.interleave.custom"
    static let zalgoCount = "keyboard.zalgo.count"
    static let zalgoPlacement = "keyboard.zalgo.placement"
    static let zalgoSkipWhitespace = "keyboard.zalgo.skipWhitespace"
    static let combiningEffect = "keyboard.combiningEffect"
    static let hanSourceRegion = "keyboard.han.sourceRegion"
    static let hanTargetRegion = "keyboard.han.targetRegion"
    static let hanRegionalTerms = "keyboard.han.regionalTerms"

    static let store: UserDefaults = UserDefaults(suiteName: suiteName) ?? .standard

    static func registerDefaults(in defaults: UserDefaults = store) {
        defaults.register(defaults: [
            appearance: "snowMiku",
            theme: "system",
            blurRadius: 14.0,
            selectedStyle: TextStyle.sans.rawValue,
            favoriteStyles: "",
            escapeFormat: UnicodeEscapeFormat.utf16.rawValue,
            escapeMode: UnicodeEscapeMode.common.rawValue,
            dakutenLetters: true,
            dakutenPunctuation: true,
            dakutenEmoji: true,
            dakutenWhitespace: false,
            selectedPanel: KeyboardPanel.textStyles.rawValue,
            layout: KeyboardLayoutMode.letters.rawValue,
            target: KeyboardTargetLabel.sentence.rawValue,
            doubleSpacePeriod: false,
            interleaveCharacter: InterleaveCharacter.space.rawValue,
            interleavePosition: InterleavePosition.betweenAll.rawValue,
            interleaveCustom: "",
            zalgoCount: 3,
            zalgoPlacement: ZalgoPlacement.both.rawValue,
            zalgoSkipWhitespace: false,
            combiningEffect: CombiningEffect.overline.rawValue,
            hanSourceRegion: HanRegion.cn.rawValue,
            hanTargetRegion: HanRegion.tw.rawValue,
            hanRegionalTerms: false
        ])
    }
}

extension HanRegion {
    var keyboardTitle: String {
        switch self {
        case .cn: "Simplified Chinese (Mainland China)"
        case .tw: "Traditional Chinese (Taiwan)"
        case .hk: "Traditional Chinese (Hong Kong)"
        case .jp: "Japanese Kanji"
        case .kr: "Korean Hanja"
        }
    }

    var keyboardTypesettingLanguage: Locale.Language {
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

// Dynamic labels and conversion diagnostics follow the same language as the host.
enum KeyboardText {
    static var currentLanguage: String { SharedKeyboardDefaults.store.string(forKey: "host.appLanguage") ?? "system" }

    static func string(_ key: String, language: String? = nil, bundle: Bundle = .main) -> String {
        let language = language ?? currentLanguage
        if language == "en" { return key }
        let localized: Bundle
        if language != "system", let path = bundle.path(forResource: language, ofType: "lproj"), let selected = Bundle(path: path) { localized = selected }
        else { localized = bundle }
        return NSLocalizedString(key, bundle: localized, value: key, comment: "")
    }

    static func format(_ key: String, _ arguments: CVarArg...) -> String {
        let locale = currentLanguage == "system" ? Locale.current : Locale(identifier: currentLanguage)
        return String(format: string(key), locale: locale, arguments: arguments)
    }

    static func errorDescription(_ error: Error) -> String {
        guard let error = error as? UnicodeConversionError else { return error.localizedDescription }
        switch error {
        case .invalidPercentEncoding(let fragment): return format("Invalid percent escape: %@", fragment)
        case .invalidUTF8: return string("Percent escapes do not form valid UTF-8.")
        case .invalidUnicodeEscape(let fragment): return format("Invalid Unicode escape: %@", fragment)
        case .invalidIDN(let reason): return format("Invalid domain name: %@", string(reason))
        }
    }
}
