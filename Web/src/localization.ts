import type { TransformationGroupId, TransformationId } from './core/operations.js';
import type { ConversionError, ConversionErrorCode } from './core/percent.js';
import type { EscapeIssue } from './core/escapes.js';
import type { TextStyleId } from './core/textStyles.js';

export const LOCALE_IDS = ['en','ja','zh-Hans'] as const;
export type LocaleId = typeof LOCALE_IDS[number];
type SectionId = 'styles'|'transformations'|'escapes';

const en = {
  languageName:'English',
  ui:{
    sections:{styles:'Text Styles',transformations:'Transformations',escapes:'Unicode Escapes'} satisfies Record<SectionId,string>,
    applicationSections:'Application sections', input:'Input', unicodeInput:'Unicode input', scrollBottom:'Scroll to Bottom',
    readClipboard:'Read Clipboard', chooseTextFile:'Choose Text File', settings:'Settings', language:'Language',
    maximumFileSize:'Maximum file size (MiB)', preferencesHelp:'Only preferences, favorites, and language are stored in this browser. Draft text and history remain in memory.',
    undo:'Undo', redo:'Redo', favorites:'Favorites', styles:'Styles', noInput:'No input',
    invisiblePreview:(count:number)=>`${count} invisible tag ${count===1?'scalar':'scalars'}`,
    addFavorite:(name:string)=>`Add ${name} to Favorites`, removeFavorite:(name:string)=>`Remove ${name} from Favorites`,
    selection:'Selection', entireInput:'Entire Input', options:'Options',
    dakutenCategories:{lettersKanaHanNumbers:'Letters, Kana, Han, and Numbers',punctuationAndSymbols:'Punctuation and Symbols',emoji:'Emoji',whitespace:'Whitespace'},
    character:'Character', position:'Position', customCharacters:'Custom characters',
    interleavePositions:{betweenAll:'Between All',replaceWhitespace:'Replace Whitespace',wordBoundaries:'Word Boundaries',replaceHyphenMinus:'Replace Hyphen-Minus',removeExisting:'Remove Existing'},
    marksPerSide:(count:number)=>`Marks per side: ${count}`, placement:'Placement',
    zalgoPlacements:{postfix:'Below',prefix:'Above',both:'Both'}, skipWhitespace:'Skip whitespace', regenerate:'Regenerate', overlay:'Overlay',
    conversion:'Conversion', encode:'Encode', decode:'Decode', outputFormat:'Output Format', decodeMode:'Decode Mode', common:'Common', broad:'Broad',
    resultTitle:(target:string,operation:string)=>`Result — ${target} — ${operation}`, styleFallback:'Style', transformationFallback:'Transformation',
    transformationFailed:'The transformation could not be completed.',
    invisibleResult:(count:number)=>`${count} invisible tag ${count===1?'scalar':'scalars'}; unsupported text remains visible.`,
    copy:'Copy', replaceInput:'Replace Input', clear:'Clear', showFullResult:'Show Full Result', close:'Close',
    resultCopied:'Result copied.', clipboardWriteDenied:'Clipboard write was not permitted.',
    clipboardReplaced:'Clipboard text replaced the input.', clipboardReadDenied:'Clipboard read was not permitted.',
    fileTooLarge:(name:string,limit:number)=>`${name} exceeds the ${limit} MiB limit.`,
    importFile:(name:string,size:string)=>`Import ${name} (${size})?`, fileImported:(name:string)=>`${name} imported.`,
    invalidTextFile:'The file is not valid UTF-8 or BOM-declared UTF-16 text.',
    bytes:(value:string)=>`${value} bytes`, kibibytes:(value:string)=>`${value} KiB`, mebibytes:(value:string)=>`${value} MiB`,
    unsupportedBrowser:'Unsupported Browser', unsupportedBrowserDetail:'Unicode IME requires a current browser with Intl.Segmenter grapheme support.',
  },
  transformationGroups:{
    kanaMarks:'Dakuten and handakuten',halfwidthKatakana:'Half-width Katakana',interleave:'Interleave',overlays:'Zalgo and fixed overlays',
    percent:'Percent encoding',fractions:'Fractions',idn:'IDN/Punycode',braille:'Six-dot Braille',
  } satisfies Record<TransformationGroupId,string>,
  transformations:{
    dakuten:{title:'Dakuten',detail:'Append U+3099 to selected grapheme categories'},
    handakuten:{title:'Handakuten',detail:'Append U+309A to selected grapheme categories'},
    halfwidthKatakana:{title:'Half-Width Katakana',detail:'Convert supported Katakana to half-width forms'},
    interleave:{title:'Interleave',detail:'Insert, replace, or remove whitespace and dash characters'},
    zalgo:{title:'Zalgo',detail:'Stable seeded combining marks'},
    fixedOverlay:{title:'Fixed Overlay',detail:'Append one cataloged overlay to every grapheme'},
    percentEncode:{title:'URL Percent Encode',detail:'Encode non-ASCII UTF-8 bytes'},
    percentDecode:{title:'URL Percent Decode',detail:'Decode embedded percent-byte runs'},
    fractionSuperSubscript:{title:'Super/Subscript Fraction',detail:'Superscript numerator and subscript denominator'},
    fractionPlainSlash:{title:'Spaced Plain Slash',detail:'One space on each side of the slash'},
    fractionNumerator:{title:'Numerator Only',detail:'Superscript numerator component'},
    fractionDenominator:{title:'Denominator Only',detail:'Subscript denominator component'},
    fractionVulgar:{title:'Vulgar Fraction',detail:'Use one precomposed fraction when available'},
    idnEncode:{title:'IDN Encode',detail:'Convert a Unicode domain to validated A-labels'},
    idnDecode:{title:'IDN Decode',detail:'Convert validated A-labels to Unicode'},
    brailleEncode:{title:'Encode',detail:'English text to six-dot Unicode Braille'},
    brailleDecode:{title:'Decode',detail:'Six-dot Unicode Braille to English text'},
  } satisfies Record<TransformationId,{title:string;detail:string}>,
  styles:{
    circled:'Circled',negativeCircled:'Negative Circled',fullwidth:'Fullwidth',mathBold:'Math Bold',boldFraktur:'Bold Fraktur',
    boldItalic:'Bold Italic',boldScript:'Bold Script',doubleStruck:'Double-Struck',monospace:'Monospace',sans:'Sans',
    sansBold:'Sans Bold',sansBoldItalic:'Sans Bold Italic',sansItalic:'Sans Italic',parenthesized:'Parenthesized',
    regionalIndicator:'Regional Indicator',squared:'Squared',negativeSquared:'Negative Squared',tag:'Tag (Invisible)',acute:'Acute',
    cjkThai:'CJK+Thai',curvy1:'Curvy 1',curvy2:'Curvy 2',curvy3:'Curvy 3',fauxCyrillic:'Faux Cyrillic',
    fauxEthiopic:'Faux Ethiopic',mathFraktur:'Math Fraktur',rockDots:'Rock Dots',smallCaps:'Small Caps',stroked:'Stroked',
    subscript:'Subscript',superscript:'Superscript',inverted:'Inverted',invertedBackwards:'Inverted Backwards',
    reversed:'Reversed',reversedBackwards:'Reversed Backwards',
  } satisfies Record<TextStyleId,string>,
  effects:{
    overline:'Overline',doubleOverline:'Double Overline',longCenter:'Long Center',shortCenter:'Short Center',shortUnderline:'Short Underline',
    underline:'Underline',verticalLine:'Vertical Line',doubleVertical:'Double Vertical',slash:'Slash',backslash:'Backslash',doubleSlash:'Double Slash',
    dot:'Dot',manyDots:'Many Dots',underDots:'Under Dots',smileys:'Smileys',overXed:'Over Xed',underXed:'Under Xed',multiXed:'Multi Xed',
    starburst:'Starburst',understar:'Understar',overstar:'Overstar',multistar:'Multistar',capped:'Capped',parens:'Parens',boxed:'Boxed',
    roundedBox:'Rounded Box',circled:'Circled',diamonded:'Diamonded',disallowed:'Disallowed',triangled:'Triangled',keycap:'Keycap',
  },
  interleaveCharacters:{
    none:'None',lf:'Line Feed',vtab:'Vertical Tab',ff:'Form Feed',ideograph:'Ideographic Space',cr:'Carriage Return',nel:'Next Line',
    nbsp:'No-Break Space',space:'Space',nquad:'En Quad',mquad:'Em Quad',em:'En Space',en:'Em Space',em3:'Three-Per-Em Space',
    em4:'Four-Per-Em Space',em6:'Six-Per-Em Space',figure:'Figure Space',punct:'Punctuation Space',thin:'Thin Space',hair:'Hair Space',
    zws:'Zero Width Space',zwnj:'Zero Width Non-Joiner',zwj:'Zero Width Joiner',line:'Line Separator',para:'Paragraph Separator',
    nnbsp:'Narrow No-Break Space',math:'Medium Mathematical Space',wj:'Word Joiner',tab:'Character Tabulation',braille:'Braille Pattern Blank',
    ogham:'Ogham Space Mark',mongolian:'Mongolian Vowel Separator',tag:'Tag Space','heavy-minus':'Heavy Minus Sign','2em-dash':'Two-Em Dash',
    '3em-dash':'Three-Em Dash','left-upturn-dash':'Dash with Left Upturn','wave-dash':'Wave Dash','wavy-dash':'Wavy Dash',
    'hyphen-minus':'Hyphen-Minus','vertical-em-dash':'Vertical Em Dash','vertical-en-dash':'Vertical En Dash','dash-overline':'Dashed Overline',
    'dash-lowline':'Dashed Low Line','small-em-dash':'Small Em Dash','small-hyphen-minus':'Small Hyphen-Minus',
    'fw-hyphen-minus':'Fullwidth Hyphen-Minus','figure-dash':'Figure Dash','en-dash':'En Dash','em-dash':'Em Dash','swung-dash':'Swung Dash',
    'minus-sign':'Minus Sign','circle-dash':'Circled Dash','tag-hyphen-minus':'Tag Hyphen-Minus','ocr-dash':'OCR Dash',custom:'Custom',
  },
  errors:{
    invalidPercentEscape:'Invalid percent escape: {detail}',invalidPercentUtf8:'Percent escapes do not form valid UTF-8.',
    domainEmpty:'Invalid domain name: The domain name is empty.',domainNoLabels:'Invalid domain name: The domain name has no labels.',
    domainDisallowedScalar:'Invalid domain name: The domain name contains whitespace or a control character.',domainOnly:'Invalid domain name: Only a domain name is accepted.',
    domainEmptyLabel:'Invalid domain name: The domain name contains an empty label.',domainUts46:'Invalid domain name: The domain name is not valid under UTS #46.',
    domainUts46NotAscii:'Invalid domain name: UTS #46 did not produce an ASCII domain name.',domainEmptyPunycode:'Invalid domain name: An A-label has an empty Punycode payload.',
    domainALabelNoUnicode:'Invalid domain name: An A-label does not decode to a Unicode label.',domainALabelNotCanonical:'Invalid domain name: An A-label is not the canonical lowercase Punycode form.',
    domainALabelInvalid:'Invalid domain name: An A-label is not valid under UTS #46.',domainTooLong:'Invalid domain name: The ASCII domain name exceeds 253 bytes.',
    domainInvalidLabelStructure:'Invalid domain name: UTS #46 produced an invalid label structure.',domainLabelTooLong:'Invalid domain name: An ASCII label exceeds 63 bytes.',
    domainLabelInvalidCharacter:'Invalid domain name: An ASCII label contains a character outside letters, digits, and hyphen.',
    domainLabelHyphenEdge:'Invalid domain name: An ASCII label begins or ends with a hyphen.',domainReservedHyphen:'Invalid domain name: An ASCII label uses the reserved double-hyphen form.',
    punycodeInvalidDigit:'Invalid domain name: Punycode contains an invalid digit.',punycodeOverflow:'Invalid domain name: Punycode arithmetic overflow.',
    punycodeCannotEncode:'Invalid domain name: Punycode input cannot be encoded.',punycodeBasicNonAscii:'Invalid domain name: Punycode basic segment contains non-ASCII text.',
    punycodeIncomplete:'Invalid domain name: Punycode input ends in an incomplete sequence.',punycodeInvalidScalar:'Invalid domain name: Punycode decodes to an invalid Unicode scalar.',
  } satisfies Record<ConversionErrorCode,string>,
  issues:{invalidUnicodeEscape:'Invalid Unicode escape: {detail}'},
};

type Widen<T> = T extends string ? string : T extends (...args: infer A)=>infer R ? (...args:A)=>R : T extends object ? {[K in keyof T]:Widen<T[K]>} : T;
type Messages = Widen<typeof en>;

const ja: Messages = {
  languageName:'日本語',
  ui:{
    sections:{styles:'文字スタイル',transformations:'変換',escapes:'Unicode エスケープ'},
    applicationSections:'アプリケーションのセクション',input:'入力',unicodeInput:'Unicode 入力',scrollBottom:'ページ下部へ',
    readClipboard:'クリップボードを読み取る',chooseTextFile:'テキストファイルを選択',settings:'設定',language:'言語',
    maximumFileSize:'最大ファイルサイズ (MiB)',preferencesHelp:'このブラウザに保存されるのは、設定、お気に入り、言語のみです。下書きと履歴はメモリ内に保持されます。',
    undo:'元に戻す',redo:'やり直す',favorites:'お気に入り',styles:'スタイル',noInput:'入力なし',
    invisiblePreview:(count:number)=>`不可視タグスカラー ${count} 個`,
    addFavorite:(name:string)=>`${name}をお気に入りに追加`,removeFavorite:(name:string)=>`${name}をお気に入りから削除`,
    selection:'選択範囲',entireInput:'入力全体',options:'オプション',
    dakutenCategories:{lettersKanaHanNumbers:'文字、かな、漢字、数字',punctuationAndSymbols:'句読点と記号',emoji:'絵文字',whitespace:'空白'},
    character:'文字',position:'位置',customCharacters:'カスタム文字',
    interleavePositions:{betweenAll:'すべての間',replaceWhitespace:'空白を置換',wordBoundaries:'単語境界',replaceHyphenMinus:'ハイフンマイナスを置換',removeExisting:'既存文字を削除'},
    marksPerSide:(count:number)=>`片側のマーク数: ${count}`,placement:'配置',
    zalgoPlacements:{postfix:'下',prefix:'上',both:'両方'},skipWhitespace:'空白をスキップ',regenerate:'再生成',overlay:'重ね合わせ',
    conversion:'変換',encode:'エンコード',decode:'デコード',outputFormat:'出力形式',decodeMode:'デコードモード',common:'一般',broad:'拡張',
    resultTitle:(target:string,operation:string)=>`結果 — ${target} — ${operation}`,styleFallback:'スタイル',transformationFallback:'変換',
    transformationFailed:'変換を完了できませんでした。',
    invisibleResult:(count:number)=>`不可視タグスカラー ${count} 個。未対応のテキストは表示されたままです。`,
    copy:'コピー',replaceInput:'入力を置換',clear:'消去',showFullResult:'結果をすべて表示',close:'閉じる',
    resultCopied:'結果をコピーしました。',clipboardWriteDenied:'クリップボードへの書き込みが許可されませんでした。',
    clipboardReplaced:'クリップボードのテキストで入力を置き換えました。',clipboardReadDenied:'クリップボードの読み取りが許可されませんでした。',
    fileTooLarge:(name:string,limit:number)=>`${name} は ${limit} MiB の上限を超えています。`,
    importFile:(name:string,size:string)=>`${name} (${size}) を読み込みますか？`,fileImported:(name:string)=>`${name} を読み込みました。`,
    invalidTextFile:'ファイルは有効な UTF-8 または BOM 付き UTF-16 テキストではありません。',
    bytes:(value:string)=>`${value} バイト`,kibibytes:(value:string)=>`${value} KiB`,mebibytes:(value:string)=>`${value} MiB`,
    unsupportedBrowser:'未対応のブラウザ',unsupportedBrowserDetail:'Unicode IME には、Intl.Segmenter の書記素サポートを備えた最新のブラウザが必要です。',
  },
  transformationGroups:{
    kanaMarks:'濁点と半濁点',halfwidthKatakana:'半角カタカナ',interleave:'文字の挿入',overlays:'Zalgo と固定重ね合わせ',
    percent:'パーセントエンコーディング',fractions:'分数',idn:'IDN/Punycode',braille:'6点点字',
  },
  transformations:{
    dakuten:{title:'濁点',detail:'選択した書記素カテゴリに U+3099 を追加'},
    handakuten:{title:'半濁点',detail:'選択した書記素カテゴリに U+309A を追加'},
    halfwidthKatakana:{title:'半角カタカナ',detail:'対応するカタカナを半角形式に変換'},
    interleave:{title:'文字の挿入',detail:'空白やダッシュ文字を挿入、置換、削除'},
    zalgo:{title:'Zalgo',detail:'シードで固定された結合文字'},
    fixedOverlay:{title:'固定重ね合わせ',detail:'すべての書記素にカタログの重ね合わせを追加'},
    percentEncode:{title:'URL パーセントエンコード',detail:'非 ASCII の UTF-8 バイトをエンコード'},
    percentDecode:{title:'URL パーセントデコード',detail:'埋め込まれたパーセントバイト列をデコード'},
    fractionSuperSubscript:{title:'上付き・下付き分数',detail:'分子を上付き、分母を下付きに変換'},
    fractionPlainSlash:{title:'空白付きスラッシュ',detail:'スラッシュの両側に空白を1つ追加'},
    fractionNumerator:{title:'分子のみ',detail:'分子部分を上付きに変換'},
    fractionDenominator:{title:'分母のみ',detail:'分母部分を下付きに変換'},
    fractionVulgar:{title:'組文字の分数',detail:'利用可能な場合は単一の分数字形を使用'},
    idnEncode:{title:'IDN エンコード',detail:'Unicode ドメインを検証済み A-label に変換'},
    idnDecode:{title:'IDN デコード',detail:'検証済み A-label を Unicode に変換'},
    brailleEncode:{title:'エンコード',detail:'英語テキストを6点 Unicode 点字に変換'},
    brailleDecode:{title:'デコード',detail:'6点 Unicode 点字を英語テキストに変換'},
  },
  styles:{
    circled:'丸囲み',negativeCircled:'黒丸囲み',fullwidth:'全角',mathBold:'数学用太字',boldFraktur:'太字フラクトゥール',
    boldItalic:'太字斜体',boldScript:'太字筆記体',doubleStruck:'二重線',monospace:'等幅',sans:'サンセリフ',
    sansBold:'サンセリフ太字',sansBoldItalic:'サンセリフ太字斜体',sansItalic:'サンセリフ斜体',parenthesized:'括弧囲み',
    regionalIndicator:'地域指示記号',squared:'四角囲み',negativeSquared:'黒四角囲み',tag:'タグ (不可視)',acute:'アキュート',
    cjkThai:'CJK+タイ風',curvy1:'曲線 1',curvy2:'曲線 2',curvy3:'曲線 3',fauxCyrillic:'キリル風',
    fauxEthiopic:'エチオピア風',mathFraktur:'数学用フラクトゥール',rockDots:'ロックドット',smallCaps:'スモールキャップ',stroked:'ストローク',
    subscript:'下付き',superscript:'上付き',inverted:'上下反転',invertedBackwards:'上下反転・逆順',reversed:'左右反転',reversedBackwards:'左右反転・逆順',
  },
  effects:{
    overline:'上線',doubleOverline:'二重上線',longCenter:'長い中央線',shortCenter:'短い中央線',shortUnderline:'短い下線',underline:'下線',
    verticalLine:'縦線',doubleVertical:'二重縦線',slash:'斜線',backslash:'逆斜線',doubleSlash:'二重斜線',dot:'点',manyDots:'多数の点',
    underDots:'下側の点',smileys:'スマイリー',overXed:'上側の X',underXed:'下側の X',multiXed:'複数の X',starburst:'放射星',
    understar:'下側の星',overstar:'上側の星',multistar:'複数の星',capped:'キャップ',parens:'括弧',boxed:'四角囲み',
    roundedBox:'角丸囲み',circled:'丸囲み',diamonded:'ひし形囲み',disallowed:'禁止',triangled:'三角囲み',keycap:'キーキャップ',
  },
  interleaveCharacters:{
    none:'なし',lf:'改行',vtab:'垂直タブ',ff:'フォームフィード',ideograph:'全角空白',cr:'復帰',nel:'次行',nbsp:'改行なし空白',space:'空白',
    nquad:'En クワッド',mquad:'Em クワッド',em:'En スペース',en:'Em スペース',em3:'1/3 Em スペース',em4:'1/4 Em スペース',
    em6:'1/6 Em スペース',figure:'数字幅空白',punct:'句読点幅空白',thin:'細い空白',hair:'極細空白',zws:'ゼロ幅空白',
    zwnj:'ゼロ幅非接合子',zwj:'ゼロ幅接合子',line:'行区切り',para:'段落区切り',nnbsp:'狭い改行なし空白',math:'中数学空白',
    wj:'単語結合子',tab:'文字タブ',braille:'点字パターン空白',ogham:'オガム空白記号',mongolian:'モンゴル母音区切り',tag:'タグ空白',
    'heavy-minus':'太いマイナス記号','2em-dash':'2 Em ダッシュ','3em-dash':'3 Em ダッシュ','left-upturn-dash':'左上曲がりダッシュ',
    'wave-dash':'波ダッシュ','wavy-dash':'波形ダッシュ','hyphen-minus':'ハイフンマイナス','vertical-em-dash':'縦 Em ダッシュ',
    'vertical-en-dash':'縦 En ダッシュ','dash-overline':'破線上線','dash-lowline':'破線下線','small-em-dash':'小 Em ダッシュ',
    'small-hyphen-minus':'小ハイフンマイナス','fw-hyphen-minus':'全角ハイフンマイナス','figure-dash':'数字幅ダッシュ',
    'en-dash':'En ダッシュ','em-dash':'Em ダッシュ','swung-dash':'スワングダッシュ','minus-sign':'マイナス記号','circle-dash':'丸囲みダッシュ',
    'tag-hyphen-minus':'タグハイフンマイナス','ocr-dash':'OCR ダッシュ',custom:'カスタム',
  },
  errors:{
    invalidPercentEscape:'無効なパーセントエスケープです: {detail}',invalidPercentUtf8:'パーセントエスケープが有効な UTF-8 を構成していません。',
    domainEmpty:'無効なドメイン名: ドメイン名が空です。',domainNoLabels:'無効なドメイン名: ドメイン名にラベルがありません。',
    domainDisallowedScalar:'無効なドメイン名: 空白または制御文字が含まれています。',domainOnly:'無効なドメイン名: ドメイン名のみ入力できます。',
    domainEmptyLabel:'無効なドメイン名: 空のラベルが含まれています。',domainUts46:'無効なドメイン名: UTS #46 に準拠していません。',
    domainUts46NotAscii:'無効なドメイン名: UTS #46 で ASCII ドメイン名を生成できませんでした。',domainEmptyPunycode:'無効なドメイン名: A-label の Punycode ペイロードが空です。',
    domainALabelNoUnicode:'無効なドメイン名: A-label を Unicode ラベルにデコードできません。',domainALabelNotCanonical:'無効なドメイン名: A-label が正規の小文字 Punycode 形式ではありません。',
    domainALabelInvalid:'無効なドメイン名: A-label が UTS #46 に準拠していません。',domainTooLong:'無効なドメイン名: ASCII ドメイン名が 253 バイトを超えています。',
    domainInvalidLabelStructure:'無効なドメイン名: UTS #46 で無効なラベル構造が生成されました。',domainLabelTooLong:'無効なドメイン名: ASCII ラベルが 63 バイトを超えています。',
    domainLabelInvalidCharacter:'無効なドメイン名: ASCII ラベルに英字、数字、ハイフン以外の文字が含まれています。',
    domainLabelHyphenEdge:'無効なドメイン名: ASCII ラベルの先頭または末尾がハイフンです。',domainReservedHyphen:'無効なドメイン名: ASCII ラベルが予約済みの二重ハイフン形式を使用しています。',
    punycodeInvalidDigit:'無効なドメイン名: Punycode に無効な数字があります。',punycodeOverflow:'無効なドメイン名: Punycode の算術演算がオーバーフローしました。',
    punycodeCannotEncode:'無効なドメイン名: Punycode 入力をエンコードできません。',punycodeBasicNonAscii:'無効なドメイン名: Punycode の基本部分に非 ASCII テキストがあります。',
    punycodeIncomplete:'無効なドメイン名: Punycode 入力が不完全なシーケンスで終わっています。',punycodeInvalidScalar:'無効なドメイン名: Punycode が無効な Unicode スカラーにデコードされます。',
  },
  issues:{invalidUnicodeEscape:'無効な Unicode エスケープです: {detail}'},
};

const zhHans: Messages = {
  languageName:'简体中文',
  ui:{
    sections:{styles:'文本样式',transformations:'转换',escapes:'Unicode 转义'},
    applicationSections:'应用程序分区',input:'输入',unicodeInput:'Unicode 输入',scrollBottom:'滚动到底部',
    readClipboard:'读取剪贴板',chooseTextFile:'选择文本文件',settings:'设置',language:'语言',
    maximumFileSize:'最大文件大小 (MiB)',preferencesHelp:'此浏览器仅存储偏好设置、收藏和语言。草稿文本与历史记录仅保留在内存中。',
    undo:'撤销',redo:'重做',favorites:'收藏',styles:'样式',noInput:'无输入',
    invisiblePreview:(count:number)=>`${count} 个不可见标签标量`,
    addFavorite:(name:string)=>`将${name}添加到收藏`,removeFavorite:(name:string)=>`从收藏中移除${name}`,
    selection:'所选内容',entireInput:'全部输入',options:'选项',
    dakutenCategories:{lettersKanaHanNumbers:'字母、假名、汉字和数字',punctuationAndSymbols:'标点和符号',emoji:'表情符号',whitespace:'空白字符'},
    character:'字符',position:'位置',customCharacters:'自定义字符',
    interleavePositions:{betweenAll:'在所有字符之间',replaceWhitespace:'替换空白字符',wordBoundaries:'单词边界',replaceHyphenMinus:'替换连字符减号',removeExisting:'移除现有字符'},
    marksPerSide:(count:number)=>`每侧标记数：${count}`,placement:'位置',
    zalgoPlacements:{postfix:'下方',prefix:'上方',both:'两侧'},skipWhitespace:'跳过空白字符',regenerate:'重新生成',overlay:'叠加效果',
    conversion:'转换',encode:'编码',decode:'解码',outputFormat:'输出格式',decodeMode:'解码模式',common:'常用',broad:'广泛',
    resultTitle:(target:string,operation:string)=>`结果 — ${target} — ${operation}`,styleFallback:'样式',transformationFallback:'转换',
    transformationFailed:'无法完成转换。',
    invisibleResult:(count:number)=>`${count} 个不可见标签标量；不支持的文本仍会显示。`,
    copy:'复制',replaceInput:'替换输入',clear:'清除',showFullResult:'显示完整结果',close:'关闭',
    resultCopied:'已复制结果。',clipboardWriteDenied:'不允许写入剪贴板。',
    clipboardReplaced:'已用剪贴板文本替换输入。',clipboardReadDenied:'不允许读取剪贴板。',
    fileTooLarge:(name:string,limit:number)=>`${name} 超过 ${limit} MiB 限制。`,
    importFile:(name:string,size:string)=>`导入 ${name} (${size})？`,fileImported:(name:string)=>`已导入 ${name}。`,
    invalidTextFile:'此文件不是有效的 UTF-8 或带 BOM 的 UTF-16 文本。',
    bytes:(value:string)=>`${value} 字节`,kibibytes:(value:string)=>`${value} KiB`,mebibytes:(value:string)=>`${value} MiB`,
    unsupportedBrowser:'浏览器不受支持',unsupportedBrowserDetail:'Unicode IME 需要支持 Intl.Segmenter 字素分段的现代浏览器。',
  },
  transformationGroups:{
    kanaMarks:'浊点和半浊点',halfwidthKatakana:'半角片假名',interleave:'字符交错',overlays:'Zalgo 和固定叠加',
    percent:'百分号编码',fractions:'分数',idn:'IDN/Punycode',braille:'六点盲文',
  },
  transformations:{
    dakuten:{title:'浊点',detail:'向所选字素类别附加 U+3099'},
    handakuten:{title:'半浊点',detail:'向所选字素类别附加 U+309A'},
    halfwidthKatakana:{title:'半角片假名',detail:'将支持的片假名转换为半角形式'},
    interleave:{title:'字符交错',detail:'插入、替换或移除空白与破折号字符'},
    zalgo:{title:'Zalgo',detail:'使用稳定种子的组合标记'},
    fixedOverlay:{title:'固定叠加',detail:'向每个字素附加一种目录叠加效果'},
    percentEncode:{title:'URL 百分号编码',detail:'编码非 ASCII UTF-8 字节'},
    percentDecode:{title:'URL 百分号解码',detail:'解码嵌入的百分号字节序列'},
    fractionSuperSubscript:{title:'上下标分数',detail:'分子使用上标，分母使用下标'},
    fractionPlainSlash:{title:'空格斜杠',detail:'在斜杠两侧各放置一个空格'},
    fractionNumerator:{title:'仅分子',detail:'将分子部分转换为上标'},
    fractionDenominator:{title:'仅分母',detail:'将分母部分转换为下标'},
    fractionVulgar:{title:'预组分数',detail:'可用时使用单个预组分数字符'},
    idnEncode:{title:'IDN 编码',detail:'将 Unicode 域名转换为经过验证的 A-label'},
    idnDecode:{title:'IDN 解码',detail:'将经过验证的 A-label 转换为 Unicode'},
    brailleEncode:{title:'编码',detail:'将英文文本转换为六点 Unicode 盲文'},
    brailleDecode:{title:'解码',detail:'将六点 Unicode 盲文转换为英文文本'},
  },
  styles:{
    circled:'圆圈',negativeCircled:'实心圆圈',fullwidth:'全角',mathBold:'数学粗体',boldFraktur:'粗体哥特字',
    boldItalic:'粗斜体',boldScript:'粗体花体',doubleStruck:'双线体',monospace:'等宽体',sans:'无衬线体',
    sansBold:'无衬线粗体',sansBoldItalic:'无衬线粗斜体',sansItalic:'无衬线斜体',parenthesized:'括号',
    regionalIndicator:'区域指示符',squared:'方框',negativeSquared:'实心方框',tag:'标签（不可见）',acute:'尖音符',
    cjkThai:'CJK+泰文风格',curvy1:'曲线 1',curvy2:'曲线 2',curvy3:'曲线 3',fauxCyrillic:'仿西里尔字母',
    fauxEthiopic:'仿埃塞俄比亚字母',mathFraktur:'数学哥特字',rockDots:'摇滚圆点',smallCaps:'小型大写字母',stroked:'删除线体',
    subscript:'下标',superscript:'上标',inverted:'上下翻转',invertedBackwards:'上下翻转并倒序',reversed:'左右翻转',reversedBackwards:'左右翻转并倒序',
  },
  effects:{
    overline:'上划线',doubleOverline:'双上划线',longCenter:'长中划线',shortCenter:'短中划线',shortUnderline:'短下划线',underline:'下划线',
    verticalLine:'竖线',doubleVertical:'双竖线',slash:'斜线',backslash:'反斜线',doubleSlash:'双斜线',dot:'圆点',manyDots:'多圆点',
    underDots:'下方圆点',smileys:'笑脸',overXed:'上方 X',underXed:'下方 X',multiXed:'多个 X',starburst:'星芒',
    understar:'下方星号',overstar:'上方星号',multistar:'多个星号',capped:'顶部标记',parens:'括号',boxed:'方框',
    roundedBox:'圆角方框',circled:'圆圈',diamonded:'菱形框',disallowed:'禁止',triangled:'三角框',keycap:'键帽',
  },
  interleaveCharacters:{
    none:'无',lf:'换行',vtab:'垂直制表',ff:'换页',ideograph:'表意文字空格',cr:'回车',nel:'下一行',nbsp:'不换行空格',space:'空格',
    nquad:'En 方宽',mquad:'Em 方宽',em:'En 空格',en:'Em 空格',em3:'三分之一 Em 空格',em4:'四分之一 Em 空格',
    em6:'六分之一 Em 空格',figure:'数字空格',punct:'标点空格',thin:'窄空格',hair:'极窄空格',zws:'零宽空格',
    zwnj:'零宽非连接符',zwj:'零宽连接符',line:'行分隔符',para:'段落分隔符',nnbsp:'窄不换行空格',math:'中等数学空格',
    wj:'单词连接符',tab:'字符制表',braille:'盲文图案空白',ogham:'欧甘空格标记',mongolian:'蒙古文元音分隔符',tag:'标签空格',
    'heavy-minus':'粗减号','2em-dash':'双 Em 破折号','3em-dash':'三 Em 破折号','left-upturn-dash':'左上弯破折号',
    'wave-dash':'波浪号','wavy-dash':'波形破折号','hyphen-minus':'连字符减号','vertical-em-dash':'竖排 Em 破折号',
    'vertical-en-dash':'竖排 En 破折号','dash-overline':'虚线上划线','dash-lowline':'虚线下划线','small-em-dash':'小型 Em 破折号',
    'small-hyphen-minus':'小型连字符减号','fw-hyphen-minus':'全角连字符减号','figure-dash':'数字宽破折号',
    'en-dash':'En 破折号','em-dash':'Em 破折号','swung-dash':'弯曲破折号','minus-sign':'减号','circle-dash':'圆圈破折号',
    'tag-hyphen-minus':'标签连字符减号','ocr-dash':'OCR 破折号',custom:'自定义',
  },
  errors:{
    invalidPercentEscape:'无效的百分号转义：{detail}',invalidPercentUtf8:'百分号转义无法构成有效的 UTF-8。',
    domainEmpty:'域名无效：域名为空。',domainNoLabels:'域名无效：域名没有标签。',
    domainDisallowedScalar:'域名无效：域名包含空白字符或控制字符。',domainOnly:'域名无效：仅接受域名。',
    domainEmptyLabel:'域名无效：域名包含空标签。',domainUts46:'域名无效：域名不符合 UTS #46。',
    domainUts46NotAscii:'域名无效：UTS #46 未生成 ASCII 域名。',domainEmptyPunycode:'域名无效：A-label 的 Punycode 负载为空。',
    domainALabelNoUnicode:'域名无效：A-label 无法解码为 Unicode 标签。',domainALabelNotCanonical:'域名无效：A-label 不是规范的小写 Punycode 形式。',
    domainALabelInvalid:'域名无效：A-label 不符合 UTS #46。',domainTooLong:'域名无效：ASCII 域名超过 253 字节。',
    domainInvalidLabelStructure:'域名无效：UTS #46 生成了无效的标签结构。',domainLabelTooLong:'域名无效：ASCII 标签超过 63 字节。',
    domainLabelInvalidCharacter:'域名无效：ASCII 标签包含字母、数字和连字符以外的字符。',
    domainLabelHyphenEdge:'域名无效：ASCII 标签以连字符开头或结尾。',domainReservedHyphen:'域名无效：ASCII 标签使用了保留的双连字符形式。',
    punycodeInvalidDigit:'域名无效：Punycode 包含无效数字。',punycodeOverflow:'域名无效：Punycode 算术溢出。',
    punycodeCannotEncode:'域名无效：无法编码 Punycode 输入。',punycodeBasicNonAscii:'域名无效：Punycode 基本段包含非 ASCII 文本。',
    punycodeIncomplete:'域名无效：Punycode 输入以不完整序列结尾。',punycodeInvalidScalar:'域名无效：Punycode 解码为无效的 Unicode 标量。',
  },
  issues:{invalidUnicodeEscape:'无效的 Unicode 转义：{detail}'},
};

const CATALOGS: Readonly<Record<LocaleId,Messages>> = {en,ja,'zh-Hans':zhHans};

export function isLocaleId(value: unknown): value is LocaleId {
  return typeof value === 'string' && (LOCALE_IDS as readonly string[]).includes(value);
}

export function localeFromLanguages(languages: readonly string[]): LocaleId {
  for(const language of languages){
    const normalized=language.toLowerCase();
    if(normalized.startsWith('ja'))return 'ja';
    if(normalized==='zh' || normalized.startsWith('zh-hans') || normalized.startsWith('zh-cn') || normalized.startsWith('zh-sg'))return 'zh-Hans';
    if(normalized.startsWith('en'))return 'en';
  }
  return 'en';
}

export function messages(locale: LocaleId): Messages { return CATALOGS[locale]; }
export function localeName(locale: LocaleId): string { return CATALOGS[locale].languageName; }

export function conversionErrorMessage(locale: LocaleId,error: ConversionError): string {
  return CATALOGS[locale].errors[error.code].replace('{detail}',error.detail??'');
}

export function escapeIssueMessage(locale: LocaleId,issue: EscapeIssue): string {
  return CATALOGS[locale].issues[issue.code].replace('{detail}',issue.detail);
}
