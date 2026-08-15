import Testing
@testable import UnicodeCore

struct UnicodeTransformerTests {
    private let printableASCII = String(
        (0x20...0x7E).compactMap(Unicode.Scalar.init).map(Character.init)
    )

    @Test("Identity preserves multilingual Unicode exactly")
    func identityPreservesMultilingualUnicode() {
        let input = "Latin e\u{301} · 漢字 · 日本語 · 한국어 · 👩🏽‍💻\u{2028}next"

        let output = UnicodeTransformer.identity(input)

        #expect(Array(output.utf8) == Array(input.utf8))
    }

    @Test("Catalog contains all 35 styles in approved order")
    func completeCatalog() {
        let expected: [(TextStyle, String)] = [
            (.circled, "Circled"),
            (.negativeCircled, "Negative Circled"),
            (.fullwidth, "Fullwidth"),
            (.mathBold, "Math Bold"),
            (.boldFraktur, "Bold Fraktur"),
            (.boldItalic, "Bold Italic"),
            (.boldScript, "Bold Script"),
            (.doubleStruck, "Double-Struck"),
            (.monospace, "Monospace"),
            (.sans, "Sans"),
            (.sansBold, "Sans Bold"),
            (.sansBoldItalic, "Sans Bold Italic"),
            (.sansItalic, "Sans Italic"),
            (.parenthesized, "Parenthesized"),
            (.regionalIndicator, "Regional Indicator"),
            (.squared, "Squared"),
            (.negativeSquared, "Negative Squared"),
            (.tag, "Tag (Invisible)"),
            (.acute, "Acute"),
            (.cjkThai, "CJK+Thai"),
            (.curvy1, "Curvy 1"),
            (.curvy2, "Curvy 2"),
            (.curvy3, "Curvy 3"),
            (.fauxCyrillic, "Faux Cyrillic"),
            (.fauxEthiopic, "Faux Ethiopic"),
            (.mathFraktur, "Math Fraktur"),
            (.rockDots, "Rock Dots"),
            (.smallCaps, "Small Caps"),
            (.stroked, "Stroked"),
            (.subscript, "Subscript"),
            (.superscript, "Superscript"),
            (.inverted, "Inverted"),
            (.invertedBackwards, "Inverted Backwards"),
            (.reversed, "Reversed"),
            (.reversedBackwards, "Reversed Backwards")
        ]

        #expect(TextStyle.allCases == expected.map(\.0))
        #expect(TextStyle.allCases.map(\.title) == expected.map(\.1))
    }

    @Test("Visible printable-ASCII mappings match reviewed fixtures")
    func completeVisibleMappings() {
        let fixtures: [(TextStyle, String)] = [
            (.circled, " !\"#$%&'()⊛⊕,⊖⨀⊘0①②③④⑤⑥⑦⑧⑨:;⧀⊜⧁?@ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ[⦸]^_`ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ{⦶}~"),
            (.negativeCircled, " !\"#$%&'()*+,-./⓿123456789:;<=>?@🅐🅑🅒🅓🅔🅕🅖🅗🅘🅙🅚🅛🅜🅝🅞🅟🅠🅡🅢🅣🅤🅥🅦🅧🅨🅩[\\]^_`🅐🅑🅒🅓🅔🅕🅖🅗🅘🅙🅚🅛🅜🅝🅞🅟🅠🅡🅢🅣🅤🅥🅦🅧🅨🅩{|}~"),
            (.fullwidth, " ！＂＃＄％＆＇（）＊＋，－．／０１２３４５６７８９：；＜＝＞？＠ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ［＼］＾＿｀ａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ｛｜｝～"),
            (.mathBold, " !\"#$%&'()*+,-./𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟡:;<=>?@𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙[\\]^_`𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳{|}~"),
            (.boldFraktur, " !\"#$%&'()*+,-./0123456789:;<=>?@𝕬𝕭𝕮𝕯𝕰𝕱𝕲𝕳𝕴𝕵𝕶𝕷𝕸𝕹𝕺𝕻𝕼𝕽𝕾𝕿𝖀𝖁𝖂𝖃𝖄𝖅[\\]^_`𝖆𝖇𝖈𝖉𝖊𝖋𝖌𝖍𝖎𝖏𝖐𝖑𝖒𝖓𝖔𝖕𝖖𝖗𝖘𝖙𝖚𝖛𝖜𝖝𝖞𝖟{|}~"),
            (.boldItalic, " !\"#$%&'()*+,-./0123456789:;<=>?@𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁[\\]^_`𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛{|}~"),
            (.boldScript, " !\"#$%&'()*+,-./0123456789:;<=>?@𝓐𝓑𝓒𝓓𝓔𝓕𝓖𝓗𝓘𝓙𝓚𝓛𝓜𝓝𝓞𝓟𝓠𝓡𝓢𝓣𝓤𝓥𝓦𝓧𝓨𝓩[\\]^_`𝓪𝓫𝓬𝓭𝓮𝓯𝓰𝓱𝓲𝓳𝓴𝓵𝓶𝓷𝓸𝓹𝓺𝓻𝓼𝓽𝓾𝓿𝔀𝔁𝔂𝔃{|}~"),
            (.doubleStruck, " !\"#$%&'()*+,-./𝟘𝟙𝟚𝟛𝟜𝟝𝟞𝟟𝟠𝟡:;<=>?@𝔸𝔹ℂ𝔻𝔼𝔽𝔾ℍ𝕀𝕁𝕂𝕃𝕄ℕ𝕆ℙℚℝ𝕊𝕋𝕌𝕍𝕎𝕏𝕐ℤ[\\]^_`𝕒𝕓𝕔𝕕𝕖𝕗𝕘𝕙𝕚𝕛𝕜𝕝𝕞𝕟𝕠𝕡𝕢𝕣𝕤𝕥𝕦𝕧𝕨𝕩𝕪𝕫{|}~"),
            (.monospace, " !\"#$%&'()*+,-./𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿:;<=>?@𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉[\\]^_`𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣{|}~"),
            (.sans, " !\"#$%&'()*+,-./𝟢𝟣𝟤𝟥𝟦𝟧𝟨𝟩𝟪𝟫:;<=>?@𝖠𝖡𝖢𝖣𝖤𝖥𝖦𝖧𝖨𝖩𝖪𝖫𝖬𝖭𝖮𝖯𝖰𝖱𝖲𝖳𝖴𝖵𝖶𝖷𝖸𝖹[\\]^_`𝖺𝖻𝖼𝖽𝖾𝖿𝗀𝗁𝗂𝗃𝗄𝗅𝗆𝗇𝗈𝗉𝗊𝗋𝗌𝗍𝗎𝗏𝗐𝗑𝗒𝗓{|}~"),
            (.sansBold, " !\"#$%&'()*+,-./𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵:;<=>?@𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭[\\]^_`𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇{|}~"),
            (.sansBoldItalic, " !\"#$%&'()*+,-./0123456789:;<=>?@𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕[\\]^_`𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯{|}~"),
            (.sansItalic, " !\"#$%&'()*+,-./0123456789:;<=>?@𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡[\\]^_`𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻{|}~"),
            (.parenthesized, " !\"#$%&'()*+,-./0⑴⑵⑶⑷⑸⑹⑺⑻⑼:;<=>?@⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵[\\]^_`⒜⒝⒞⒟⒠⒡⒢⒣⒤⒥⒦⒧⒨⒩⒪⒫⒬⒭⒮⒯⒰⒱⒲⒳⒴⒵{|}~"),
            (.regionalIndicator, " !\"#$%&'()*+,-./0123456789:;<=>?@🇦🇧🇨🇩🇪🇫🇬🇭🇮🇯🇰🇱🇲🇳🇴🇵🇶🇷🇸🇹🇺🇻🇼🇽🇾🇿[\\]^_`🇦🇧🇨🇩🇪🇫🇬🇭🇮🇯🇰🇱🇲🇳🇴🇵🇶🇷🇸🇹🇺🇻🇼🇽🇾🇿{|}~"),
            (.squared, " !\"#$%&'()⧆⊞,⊟⊡⧄0123456789:;<=>?@🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉[⧅]^_`🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉{|}~"),
            (.negativeSquared, " !\"#$%&'()*+,-./0123456789:;<=>?@🅰🅱🅲🅳🅴🅵🅶🅷🅸🅹🅺🅻🅼🅽🅾🅿🆀🆁🆂🆃🆄🆅🆆🆇🆈🆉[\\]^_`🅰🅱🅲🅳🅴🅵🅶🅷🅸🅹🅺🅻🅼🅽🅾🅿🆀🆁🆂🆃🆄🆅🆆🆇🆈🆉{|}~"),
            (.acute, " !\"#$%&'()*+,-./0123456789:;<=>?@ÁBĆDÉFǴHíJḰĹḾŃŐṔQŔśTŰVẂXӲŹ[\\]^_`ábćdéfǵhíjḱĺḿńőṕqŕśtúvẃxӳź{|}~"),
            (.cjkThai, " !\"#$%&'()*+,-./0123456789:;<=>?@ﾑ乃cd乇ｷgんﾉﾌズﾚﾶ刀oｱq尺丂ｲu√wﾒﾘ乙[\\]^_`ﾑ乃cd乇ｷgんﾉﾌズﾚﾶ刀oｱq尺丂ｲu√wﾒﾘ乙{|}~"),
            (.curvy1, " !\"#$%&'()*+,-܁/0123456789:;<=>?@ค๒ƈɗﻉिﻭɦٱﻝᛕɭ๓กѻρ۹ɼรՇપ۷ฝซץչ[\\]^_`ค๒ƈɗﻉिﻭɦٱﻝᛕɭ๓กѻρ۹ɼรՇપ۷ฝซץչ{|}~"),
            (.curvy2, " !\"#$%&'()*+,-./0123456789:;<=>?@αв¢∂єƒﻭнιנкℓмησρ۹яѕтυνωχуչ[\\]^_`αв¢∂єƒﻭнιנкℓмησρ۹яѕтυνωχуչ{|}~"),
            (.curvy3, " !\"#$%&'()*+,-./0123456789:;<=>?@ค๒ς๔єŦﻮђเןкɭ๓ภ๏קợгรՇยשฬאץչ[\\]^_`ค๒ς๔єŦﻮђเןкɭ๓ภ๏קợгรՇยשฬאץչ{|}~"),
            (.fauxCyrillic, " !\"#$%&'()*+,-./0123456789:;<=>?@ДБҀↁЄFБНІЈЌLМИФРQЯЅГЦVЩЖЧZ[\\]^_`аъсↁэfБЂіјкlмиорqѓѕтцvшхЎz{|}~"),
            (.fauxEthiopic, " !\"#$%&'()*+,-./0123456789:;<=>?@ልጌርዕቿቻኗዘጎጋጕረጠክዐየዒዪነፕሁሀሠሸሃጊ[\\]^_`ልጌርዕቿቻኗዘጎጋጕረጠክዐየዒዪነፕሁሀሠሸሃጊ{|}~"),
            (.mathFraktur, " !\"#$%&'()*+,-./0123456789:;<=>?@𝔄𝔅ℭ𝔇𝔈𝔉𝔊ℌℑ𝔍𝔎𝔏𝔐𝔑𝔒𝔓𝔔ℜ𝔖𝔗𝔘𝔙𝔚𝔛𝔜ℨ[\\]^_`𝔞𝔟𝔠𝔡𝔢𝔣𝔤𝔥𝔦𝔧𝔨𝔩𝔪𝔫𝔬𝔭𝔮𝔯𝔰𝔱𝔲𝔳𝔴𝔵𝔶𝔷{|}~"),
            (.rockDots, " !\"#$%&'()*+,⸚∵/012ӟ456789:;<=>?@ÄḄĊḊЁḞĠḦЇJḲḶṀṄÖṖQṚṠṪÜṾẄẌŸŻ[\\]^_`äḅċḋëḟġḧïjḳḷṁṅöṗqṛṡẗüṿẅẍÿż{|}~"),
            (.smallCaps, " !\"#$%&'()*+,-./0123456789:;<=>?@ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴩQʀꜱᴛᴜᴠᴡxYᴢ[\\]^_`ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴩqʀꜱᴛᴜᴠᴡxyᴢ{|}~"),
            (.stroked, " !\"#$%&'()*+,-./01ƻ3456789:;<=>?@ȺɃȻĐɆFǤĦƗɈꝀŁMNØⱣꝖɌSŦᵾVWXɎƵ[\\]^_`Ⱥƀȼđɇfǥħɨɉꝁłmnøᵽꝗɍsŧᵾvwxɏƶ{|}~"),
            (.subscript, " !\"#$%&'₍₎*₊,₋./₀₁₂₃₄₅₆₇₈₉:;<₌>?@ₐBCDₑFGₕᵢⱼₖₗₘₙₒₚQᵣₛₜᵤᵥWₓYZ[\\]^_`ₐbcdₑfgₕᵢⱼₖₗₘₙₒₚqᵣₛₜᵤᵥwₓyz{|}~"),
            (.superscript, " !\"#$%&'⁽⁾*⁺,⁻./⁰¹²³⁴⁵⁶⁷⁸⁹:;<⁼>?@ᴬᴮꟲᴰᴱꟳᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾꟴᴿ꟱ᵀᵁⱽᵂˣʸᶻ[\\]^_`ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖ𐞥ʳˢᵗᵘᵛʷˣʸᶻ{|}~"),
            (.inverted, " ¡\"#$%⅋,)(*+'-˙\\0Ɩ↊↋Һꞔ9∠86:⸵<=>¿@ꓯꓭↃꓷƎℲ⅁ɥıᒋꓘ⅂WuOꓒÒꓤSꓕꓵ𐌡MX⅄Z]/[^_`ɐqɔpǝɟƃɥıɾʞןɯuodbɹsʇnʌʍxʎz{|}~"),
            (.invertedBackwards, "~}|{zʎxʍʌnʇsɹbdouɯןʞɾıɥƃɟǝpɔqɐ`_^[/]Z⅄XM𐌡ꓵꓕSꓤÒꓒOuW⅂ꓘᒋıɥ⅁ℲƎꓷↃꓭꓯ@¿>=<⸵:68∠9ꞔҺ↋↊Ɩ0\\˙-'+*(),⅋%$#\"¡ "),
            (.reversed, " !\"#$%&'()*+,-./0߁23456789:⁏<=>⸮@AdↃbƎꟻGHIJK⅃MᴎOꟼpᴙꙄTUVWXYZ[\\]^_`AdↄbɘꟻgHijklmᴎoqpᴙꙅTUvwxYz{|}∽"),
            (.reversedBackwards, "∽}|{zYxwvUTꙅᴙpqoᴎmlkjiHgꟻɘbↄdA`_^]\\[ZYXWVUTꙄᴙpꟼOᴎM⅃KJIHGꟻƎbↃdA@⸮>=<⁏:98765432߁0/.-,+*)('&%$#\"! ")
        ]

        for (style, expected) in fixtures {
            #expect(UnicodeTransformer.transform(printableASCII, style: style) == expected)
        }
    }

    @Test("Tag maps every printable ASCII scalar invisibly")
    func completeTagMapping() {
        let output = UnicodeTransformer.transform(printableASCII, style: .tag)
        let expected: [UInt32] = (0x20...0x7E).map { UInt32($0) + 0xE0000 }

        #expect(output.unicodeScalars.map(\.value) == expected)
        #expect(TextStyle.tag.isInvisibleOutput)
    }

    @Test("Reviewed Fullwidth, Subscript, and Superscript improvements are present")
    func reviewedImprovements() {
        #expect(UnicodeTransformer.transform("\"<>", style: .fullwidth) == "＂＜＞")
        #expect(UnicodeTransformer.transform("()+-=", style: .subscript) == "₍₎₊₋₌")
        #expect(UnicodeTransformer.transform("()+-=CFQSq", style: .superscript) == "⁽⁾⁺⁻⁼ꟲꟳꟴ꟱𐞥")
    }

    @Test("Unsupported Unicode and combining marks are preserved")
    func unsupportedUnicodeIsPreserved() {
        let input = "A漢\u{301}字·日本語·한국어·👩🏽‍💻\u{2028}"
        let expectedSuffix = "漢\u{301}字·日本語·한국어·👩🏽‍💻\u{2028}"

        for style in TextStyle.allCases where !style.reordersGraphemes {
            let output = UnicodeTransformer.transform(input, style: style)
            #expect(output.hasSuffix(expectedSuffix))
        }
    }

    @Test("Backwards styles reverse complete extended graphemes")
    func backwardsStylesPreserveGraphemes() {
        let input = "A👩🏽‍💻e\u{301}漢"

        #expect(
            UnicodeTransformer.transform(input, style: .invertedBackwards)
                == "漢ǝ\u{301}👩🏽‍💻ꓯ"
        )
        #expect(
            UnicodeTransformer.transform(input, style: .reversedBackwards)
                == "漢ɘ\u{301}👩🏽‍💻A"
        )
    }

    @Test("Empty input remains empty")
    func emptyInput() {
        for style in TextStyle.allCases {
            #expect(UnicodeTransformer.transform("", style: style).isEmpty)
        }
    }
}
