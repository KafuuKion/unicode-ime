import XCTest

#if os(macOS)
import AppKit

/// Native entry-point checks against the accepted Web behavior. The launch flag uses
/// isolated preferences and skips automatic clipboard reads in the application.
final class PlatformParityTests: XCTestCase {
    private var savedPasteboard: [[NSPasteboard.PasteboardType: Data]] = []
    private var application: XCUIApplication?

    override func setUpWithError() throws {
        continueAfterFailure = false
        savedPasteboard = (NSPasteboard.general.pasteboardItems ?? []).map { item in
            Dictionary(uniqueKeysWithValues: item.types.compactMap { type in
                item.data(forType: type).map { (type, $0) }
            })
        }
    }

    override func tearDownWithError() throws {
        application?.terminate()
        NSPasteboard.general.clearContents()
        let items = savedPasteboard.map { values in
            let item = NSPasteboardItem()
            for (type, data) in values { item.setData(data, forType: type) }
            return item
        }
        if !items.isEmpty { NSPasteboard.general.writeObjects(items) }
        application = nil
    }

    @MainActor
    private func launch(draft: String, systemJapanese: Bool = false) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["--ui-testing"]
        if systemJapanese { app.launchArguments += ["-AppleLanguages", "(ja)", "-AppleLocale", "ja_JP"] }
        app.launchEnvironment["UNICODE_IME_TEST_DRAFT"] = draft
        app.launch()
        application = app
        XCTAssertTrue(element("unicode-input", in: app).waitForExistence(timeout: 10))
        return app
    }

    @MainActor
    private func element(_ identifier: String, in parent: XCUIElement) -> XCUIElement {
        parent.descendants(matching: .any).matching(identifier: identifier).firstMatch
    }

    @MainActor
    private func catalog(_ section: String, in app: XCUIApplication) -> XCUIElement {
        element("catalog-\(section)", in: app)
    }

    @MainActor
    private func selectSection(_ section: String, in app: XCUIApplication) {
        let item = element("section-\(section)", in: app)
        XCTAssertTrue(item.waitForExistence(timeout: 5))
        item.click()
        XCTAssertTrue(catalog(section, in: app).waitForExistence(timeout: 5))
    }

    @MainActor
    private func reveal(_ identifier: String, section: String, in app: XCUIApplication, fromTop: Bool = false) -> XCUIElement {
        let list = catalog(section, in: app)
        XCTAssertTrue(list.waitForExistence(timeout: 5))
        if fromTop { for _ in 0..<12 { list.scroll(byDeltaX: 0, deltaY: 500) } }
        let item = element(identifier, in: app)
        for _ in 0..<18 {
            if item.exists && item.isHittable { return item }
            list.scroll(byDeltaX: 0, deltaY: -350)
        }
        XCTFail("Native catalog item was not reachable: \(identifier)")
        return item
    }

    @MainActor
    private func assertOutput(_ expected: String, identifier: String, in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let output = element(identifier, in: app)
        XCTAssertTrue(output.waitForExistence(timeout: 5), file: file, line: line)
        let expectedScalars = expected.unicodeScalars.map(\.value)
        let predicate = NSPredicate { _, _ in
            (output.value as? String)?.unicodeScalars.map(\.value) == expectedScalars
        }
        let expectation = XCTNSPredicateExpectation(predicate: predicate, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [expectation], timeout: 5), .completed, "Unexpected native result for \(identifier)", file: file, line: line)
    }

    @MainActor
    private func setClipboard(_ value: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(value, forType: .string)
    }

    @MainActor
    private func attachScreenshot(_ name: String, app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @MainActor
    func testSharedEditorAndStyleRestoration() {
        let app = launch(draft: "aBc")
        element("restore-text", in: app).click()
        XCTAssertTrue(element("restore-source", in: app).waitForExistence(timeout: 3))
        assertOutput("aBc", identifier: "converted-result", in: app)
        reveal("style-squared", section: "textStyles", in: app).click()
        element("replace-input", in: app).click()
        selectSection("transformations", in: app)
        reveal("restore-text", section: "transformations", in: app).click()
        assertOutput("aBc", identifier: "transformation-result", in: app)
        element("replace-transformation-input", in: app).click()
        selectSection("encodeDecode", in: app)
        XCTAssertFalse(element("restore-text", in: app).exists)
        assertOutput("aBc", identifier: "unicode-input", in: app)
        selectSection("transformations", in: app)
        XCTAssertTrue(element("restore-source", in: app).waitForExistence(timeout: 3))
    }

    @MainActor
    func testOfflineLibraryAndCharacterArt() {
        let app = launch(draft: "session")
        element("section-kaomoji", in: app).click()
        XCTAssertTrue(element("kaomoji-grid", in: app).waitForExistence(timeout: 10))
        let search = element("kaomoji-search", in: app)
        search.click()
        search.typeText("cat")
        XCTAssertTrue(element("kaomoji-grid", in: app).waitForExistence(timeout: 4))
        attachScreenshot("native-kaomoji", app: app)
        element("section-art", in: app).click()
        XCTAssertTrue(element("art-preview", in: app).waitForExistence(timeout: 10))
        assertOutput("255 × 255", identifier: "art-image-size", in: app)
        attachScreenshot("native-character-art", app: app)
        selectSection("textStyles", in: app)
        assertOutput("session", identifier: "unicode-input", in: app)
        element("section-kaomoji", in: app).click()
        assertOutput("cat", identifier: "kaomoji-search", in: app)
    }

    @MainActor
    func testWidthKanaAndTagThroughNativeCatalog() {
        let input = "ＡＢＣ　ガ ひらがな ｶﾞ A~"
        let app = launch(draft: input)
        selectSection("transformations", in: app)
        let cases: [(String, String)] = [
            ("halfwidthKatakana", "ABC ｶ゙ ひらがな ｶ゙ A~"),
            ("fullwidth", "ＡＢＣ　ガ　ひらがな　ガ　Ａ～"),
            ("hiragana", "ＡＢＣ　が ひらがな が A~"),
            ("katakana", "ＡＢＣ　ガ ヒラガナ ｶﾞ A~"),
        ]
        for (operation, expected) in cases {
            reveal("transformation-\(operation)", section: "transformations", in: app, fromTop: true).click()
            assertOutput(expected, identifier: "transformation-result", in: app)
        }
        selectSection("encodeDecode", in: app)
        reveal("Tag Characters (Encode)", section: "encodeDecode", in: app).click()
        let tagged = input.unicodeScalars.reduce(into: "") { output, scalar in
            output.unicodeScalars.append((0x20...0x7E).contains(scalar.value) ? Unicode.Scalar(0xE0000 + scalar.value)! : scalar)
        }
        let tagResult = element("codec-result", in: app)
        XCTAssertTrue(tagResult.waitForExistence(timeout: 5))
        XCTAssertTrue((tagResult.value as? String ?? "").contains("5 invisible tag scalars"))
        element("copy-codec-result", in: app).click()
        XCTAssertEqual(NSPasteboard.general.string(forType: .string)?.unicodeScalars.map(\.value), tagged.unicodeScalars.map(\.value))
        element("replace-codec-input", in: app).click()
        reveal("Tag Characters (Decode)", section: "encodeDecode", in: app).click()
        assertOutput(input, identifier: "codec-result", in: app)
        attachScreenshot("native-width-and-tag", app: app)
    }

    @MainActor
    func testBase64DefaultsToStandardAndAutomaticallyDecodesURLSafe() {
        let app = launch(draft: "🙂")
        let section = "encodeDecode"
        selectSection(section, in: app)

        XCTAssertTrue(reveal("unicode-escape-format", section: section, in: app).exists)
        reveal("Base64 (Encode)", section: section, in: app).click()
        assertOutput("8J+Zgg==", identifier: "codec-result", in: app)
        XCTAssertFalse(element("unicode-escape-format", in: app).exists)

        reveal("base64-url-safe", section: section, in: app).click()
        assertOutput("8J-Zgg", identifier: "codec-result", in: app)
        element("replace-codec-input", in: app).click()

        reveal("Base64 (Decode)", section: section, in: app).click()
        assertOutput("🙂", identifier: "codec-result", in: app)
        XCTAssertFalse(element("base64-url-safe", in: app).exists)
    }

    @MainActor
    func testTextEncodingThroughNativeCatalog() {
        let app = launch(draft: "汉")
        let section = "encodeDecode"
        selectSection(section, in: app)

        reveal("Text Encoding Conversion (Encode)", section: section, in: app).click()
        assertOutput("E6 B1 89", identifier: "codec-result", in: app)
        element("replace-codec-input", in: app).click()
        reveal("Text Encoding Conversion (Decode)", section: section, in: app, fromTop: true).click()
        assertOutput("汉", identifier: "codec-result", in: app)

        reveal("Text Encoding Conversion · Convert Bytes", section: section, in: app, fromTop: true).click()
        assertOutput("11100110 10110001 10001001", identifier: "codec-result", in: app)
        XCTAssertFalse(element("codec-source-charset", in: app).exists)

        reveal("codec-transcode", section: section, in: app).click()
        assertOutput("10111010 10111010", identifier: "codec-result", in: app)
        reveal("codec-target-format", section: section, in: app, fromTop: true).click()
        app.menuItems["Hexadecimal"].click()
        assertOutput("BA BA", identifier: "codec-result", in: app)

        element("replace-codec-input", in: app).click()
        reveal("codec-swap-byte-settings", section: section, in: app, fromTop: true).click()
        assertOutput("E6 B1 89", identifier: "codec-result", in: app)
    }

    @MainActor
    func testJSONStringEscapingThroughNativeCatalog() {
        let input = "\"a\"\n"
        let app = launch(draft: input)
        let section = "encodeDecode"
        selectSection(section, in: app)

        reveal("JSON String Escaping (Encode)", section: section, in: app).click()
        assertOutput(#""\"a\"\n""#, identifier: "codec-result", in: app)
        reveal("codec-json-quoted", section: section, in: app).click()
        assertOutput(#"\"a\"\n"#, identifier: "codec-result", in: app)
        element("replace-codec-input", in: app).click()

        reveal("JSON String Escaping (Decode)", section: section, in: app, fromTop: true).click()
        assertOutput(input, identifier: "codec-result", in: app)
        XCTAssertFalse(element("codec-json-quoted", in: app).exists)
    }

    @MainActor
    func testHanConversionThroughNativeCatalog() {
        let app = launch(draft: "汉字 · ABC · 🙂")
        let section = "transformations"
        selectSection(section, in: app)
        reveal("transformation-han", section: section, in: app).click()
        assertOutput("漢字 · ABC · 🙂", identifier: "transformation-result", in: app)
        element("copy-transformation-result", in: app).click()
        XCTAssertEqual(NSPasteboard.general.string(forType: .string), "漢字 · ABC · 🙂")

        let terms = reveal("han-regional-terms", section: section, in: app)
        XCTAssertTrue(terms.isEnabled)
        terms.click()

        reveal("han-target", section: section, in: app, fromTop: true).click()
        app.menuItems["Simplified Chinese (Mainland China)"].click()
        XCTAssertTrue(terms.exists)
        XCTAssertFalse(terms.isEnabled)
        assertOutput("汉字 · ABC · 🙂", identifier: "transformation-result", in: app)
    }

    @MainActor
    func testTransformationSelectionSurvivesChangingSections() {
        let app = launch(draft: "ABC ｶﾞ")
        selectSection("transformations", in: app)
        reveal("transformation-fullwidth", section: "transformations", in: app).click()
        assertOutput("ＡＢＣ　ガ", identifier: "transformation-result", in: app)
        selectSection("textStyles", in: app)
        selectSection("encodeDecode", in: app)
        selectSection("transformations", in: app)
        assertOutput("ＡＢＣ　ガ", identifier: "transformation-result", in: app)
    }

    @MainActor
    func testFiveStyleFamiliesAndFavoriteInsertionOrder() {
        let app = launch(draft: "Abc")
        for index in 0..<5 {
            _ = reveal("style-family-\(index)", section: "textStyles", in: app, fromTop: true)
        }
        reveal("favorite-style-superscript", section: "textStyles", in: app, fromTop: true).click()
        reveal("favorite-style-sansBold", section: "textStyles", in: app, fromTop: true).click()
        let favorites = reveal("style-favorites", section: "textStyles", in: app, fromTop: true)
        let order = favorites.descendants(matching: .button).matching(NSPredicate(format: "identifier BEGINSWITH %@", "style-")).allElementsBoundByIndex.map(\.identifier)
        XCTAssertEqual(order, ["style-superscript", "style-sansBold"])
        element("favorite-style-superscript", in: favorites).click()
        reveal("favorite-style-superscript", section: "textStyles", in: app, fromTop: true).click()
        _ = reveal("style-favorites", section: "textStyles", in: app, fromTop: true)
        let reordered = favorites.descendants(matching: .button).matching(NSPredicate(format: "identifier BEGINSWITH %@", "style-")).allElementsBoundByIndex.map(\.identifier)
        XCTAssertEqual(reordered, ["style-sansBold", "style-superscript"])
        XCTAssertFalse(element("style-fullwidth", in: app).exists)
        XCTAssertFalse(element("style-tag", in: app).exists)
    }

    @MainActor
    func testFullResultAndNativeSelectedCopyPaste() {
        let app = launch(draft: "Hello World")
        let editor = element("unicode-input", in: app)
        editor.click()
        editor.typeKey("a", modifierFlags: .command)
        editor.typeKey(.leftArrow, modifierFlags: [])
        for _ in 0..<5 { editor.typeKey(.rightArrow, modifierFlags: .shift) }
        editor.typeKey("c", modifierFlags: .command)
        XCTAssertEqual(NSPasteboard.general.string(forType: .string), "Hello")

        // A normal paste replaces the editor's selected text, leaving the suffix intact.
        setClipboard("Native")
        editor.typeKey("v", modifierFlags: .command)
        assertOutput("Native World", identifier: "unicode-input", in: app)
        editor.typeKey(.rightArrow, modifierFlags: [])
        assertOutput("𝖭𝖺𝗍𝗂𝗏𝖾 𝖶𝗈𝗋𝗅𝖽", identifier: "converted-result", in: app)

        element("show-text-style-result", in: app).click()
        let full = element("style-result-popover", in: app)
        XCTAssertTrue(full.waitForExistence(timeout: 5))
        let text = full.staticTexts.matching(NSPredicate(format: "label == %@", "𝖭𝖺𝗍𝗂𝗏𝖾 𝖶𝗈𝗋𝗅𝖽")).firstMatch
        XCTAssertTrue(text.waitForExistence(timeout: 5))
        text.doubleClick()
        full.typeKey("c", modifierFlags: .command)
        let selected = NSPasteboard.general.string(forType: .string) ?? ""
        XCTAssertFalse(selected.isEmpty)
        XCTAssertTrue("𝖭𝖺𝗍𝗂𝗏𝖾 𝖶𝗈𝗋𝗅𝖽".contains(selected))
        XCTAssertNotEqual(selected, "𝖭𝖺𝗍𝗂𝗏𝖾 𝖶𝗈𝗋𝗅𝖽", "Copy with a result selection must preserve the selected fragment")
        element("copy-result", in: full).click()
        XCTAssertEqual(NSPasteboard.general.string(forType: .string), "𝖭𝖺𝗍𝗂𝗏𝖾 𝖶𝗈𝗋𝗅𝖽")
        attachScreenshot("native-full-result-selected-copy", app: app)
        element("close-full-result", in: app).click()
        XCTAssertTrue(full.waitForNonExistence(timeout: 5))
        XCTAssertTrue(element("show-text-style-result", in: app).isHittable)
    }

    @MainActor
    func testCanonicalEquivalentPasteRetainsExactScalars() {
        let app = launch(draft: "é")
        setClipboard("e\u{301}")
        element("read-clipboard", in: app).click()
        assertOutput("e\u{301}", identifier: "unicode-input", in: app)
        element("copy-result", in: app).click()
        XCTAssertEqual(NSPasteboard.general.string(forType: .string)?.unicodeScalars.map(\.value), [0x1D5BE, 0x301])
    }

    @MainActor
    func testAppearanceThemeAndLanguageControls() {
        let app = launch(draft: "ABC ｶﾞ", systemJapanese: true)
        selectSection("transformations", in: app)
        let halfwidth = reveal("transformation-halfwidthKatakana", section: "transformations", in: app)
        XCTAssertTrue(halfwidth.label.contains("Halfwidth"), "Explicit English must override the Japanese system language")
        element("settings", in: app).click()
        let appearance = element("appearance-style", in: app)
        XCTAssertTrue(appearance.waitForExistence(timeout: 5))
        chooseSegment("Liquid Glass", in: appearance)
        chooseSegment("Dark", in: element("theme-preference", in: app))
        attachScreenshot("native-liquid-glass-dark", app: app)
        chooseSegment("雪ミク", in: appearance)
        attachScreenshot("native-snow-miku-dark", app: app)
        chooseSegment("Light", in: element("theme-preference", in: app))
        attachScreenshot("native-snow-miku-light", app: app)
        let blur = app.sliders.matching(identifier: "blur-amount").firstMatch
        XCTAssertTrue(blur.exists)
        blur.adjust(toNormalizedSliderPosition: 1)
        blur.adjust(toNormalizedSliderPosition: 0)
        let language = element("language-preference", in: app)
        language.click()
        app.menuItems["简体中文"].click()
        XCTAssertTrue(app.staticTexts["界面风格"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["模糊量"].exists)
    }

    @MainActor
    private func chooseSegment(_ title: String, in control: XCUIElement) {
        XCTAssertTrue(control.exists)
        let button = control.buttons[title]
        if button.exists { button.click(); return }
        let radio = control.radioButtons[title]
        XCTAssertTrue(radio.exists, "Missing native setting segment: \(title)")
        radio.click()
    }
}
#endif
