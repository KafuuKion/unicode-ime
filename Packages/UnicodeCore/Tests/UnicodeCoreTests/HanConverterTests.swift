import Testing
import UnicodeCore

struct HanConverterTests {
    private let country: [HanRegion: String] = [.cn: "国", .tw: "國", .hk: "國", .jp: "国", .kr: "國"]

    // Keep these vectors identical to han.test.ts.
    @Test("Han conversion covers the twenty distinct region routes and same-region identity")
    func allDirections() {
        for from in HanRegion.allCases {
            for to in HanRegion.allCases {
                #expect(HanConverter.convert(country[from]!, from: from, to: to) == country[to]!, "\(from)>\(to)")
            }
            #expect(HanConverter.convert("国國 software 한글", from: from, to: from, regionalTerms: true) == "国國 software 한글")
        }
        #expect(HanConverter.convert("", from: .cn, to: .jp).isEmpty)
    }

    @Test("Han conversion disambiguates phrases and applies Chinese, Japanese and Korean forms")
    func formsAndDisambiguation() {
        let cases: [(String, HanRegion, HanRegion, String)] = [
            ("理发与发展，皇后和后面", .cn, .tw, "理髮與發展，皇后和後面"),
            ("一出剧、一出剧院", .cn, .tw, "一齣劇、一出劇院"),
            ("龍國", .tw, .jp, "竜国"),
            ("竜国", .jp, .tw, "龍國"),
            ("教育，真正的青年，鄉", .tw, .kr, "敎育，眞正的靑年，鄕"),
            ("敎育，眞正的靑年，鄕", .kr, .tw, "教育，真正的青年，鄉"),
            ("溫度", .tw, .hk, "温度"),
            ("温度", .hk, .tw, "溫度"),
            ("𰻝", .cn, .tw, "𰻞"),
        ]
        for (input, from, to, expected) in cases {
            #expect(HanConverter.convert(input, from: from, to: to) == expected, "\(from)>\(to): \(input)")
        }
        let simplified = HanConverter.convert("髮", from: .tw, to: .cn)
        #expect(simplified == "发")
        #expect(HanConverter.convert(simplified, from: .cn, to: .tw) == "發")
    }

    @Test("Han conversion changes regional terminology only when enabled on Chinese routes")
    func regionalTerms() {
        let cases: [(String, HanRegion, HanRegion, String, String)] = [
            ("软件", .cn, .tw, "軟件", "軟體"),
            ("軟體", .tw, .cn, "软体", "软件"),
            ("宽带", .cn, .hk, "寬帶", "寬頻"),
            ("寬頻", .hk, .cn, "宽频", "宽带"),
            ("軟體", .tw, .hk, "軟體", "軟件"),
            ("軟件", .hk, .tw, "軟件", "軟體"),
        ]
        for (input, from, to, forms, localized) in cases {
            #expect(HanConverter.convert(input, from: from, to: to) == forms, "\(from)>\(to)")
            #expect(HanConverter.convert(input, from: from, to: to, regionalTerms: true) == localized, "\(from)>\(to)")
        }
        #expect(HanConverter.convert("USB U盘", from: .cn, to: .tw) == "USB U盤")
        #expect(HanConverter.convert("USB U盘", from: .cn, to: .tw, regionalTerms: true) == "USB 隨身碟")
        for from in HanRegion.allCases {
            for to in HanRegion.allCases {
                let supported = cases.contains { $0.1 == from && $0.2 == to }
                #expect(HanConverter.supportsRegionalTerms(from: from, to: to) == supported, "\(from)>\(to)")
                if !supported {
                    let input = "软件、寬頻、軟體"
                    #expect(HanConverter.convert(input, from: from, to: to, regionalTerms: true)
                        == HanConverter.convert(input, from: from, to: to))
                }
            }
        }
    }

    @Test("Han conversion preserves non-Han scalars and variation sequences inside phrases")
    func scalarPreservation() {
        let untouched = "ABC ひらがな カタカナ 한글 ① e\u{0301} 👩‍🔬 ❤️\t\r\n"
        let output = HanConverter.convert(untouched + "头发\u{FE00} 头\u{E0100}发 头发", from: .cn, to: .tw)
        let expected = untouched + "頭发\u{FE00} 头\u{E0100}發 頭髮"
        #expect(Array(output.unicodeScalars) == Array(expected.unicodeScalars))
        let supplementary = HanConverter.convert("𰻝\u{E01EF} 𰻝", from: .cn, to: .tw)
        #expect(Array(supplementary.unicodeScalars) == Array("𰻝\u{E01EF} 𰻞".unicodeScalars))
    }

    @Test("Han conversion resolves compatible ideographs only in cross-region conversions")
    func compatibilityIdeographs() {
        let input = "龍金 﨑 ① 龍\u{E0100}"
        let converted = HanConverter.convert(input, from: .kr, to: .cn)
        #expect(Array(converted.unicodeScalars) == Array("龙金 﨑 ① 龍\u{E0100}".unicodeScalars))
        let sameRegion = HanConverter.convert(input, from: .kr, to: .kr, regionalTerms: true)
        #expect(Array(sameRegion.unicodeScalars) == Array(input.unicodeScalars))
    }
}
