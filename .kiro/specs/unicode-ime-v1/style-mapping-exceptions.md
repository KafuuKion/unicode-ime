# Text Style Mapping Exceptions

Status: Approved Task 3 direction on 2026-08-14

Unicode Toys is the baseline for the 35-style catalog, but Unicode IME intentionally improves the mappings below. All other Task 3 scalar mappings follow the captured Unicode Toys printable-ASCII output.

## Fullwidth

Unicode Toys leaves three printable ASCII characters unchanged. Unicode IME maps them to their defined fullwidth forms:

| Input | Unicode IME output |
| --- | --- |
| `"` U+0022 | `＂` U+FF02 FULLWIDTH QUOTATION MARK |
| `<` U+003C | `＜` U+FF1C FULLWIDTH LESS-THAN SIGN |
| `>` U+003E | `＞` U+FF1E FULLWIDTH GREATER-THAN SIGN |

ASCII space remains U+0020, matching the existing Task 2 behavior. Unicode IME does not silently replace it with U+3000 IDEOGRAPHIC SPACE because that would change wrapping and spacing semantics beyond glyph styling.

## Tag

Unicode Toys leaves `"`, `<`, and `>` visible, apparently as an output-escaping artifact. Unicode IME maps every printable ASCII scalar U+0020...U+007E to the corresponding invisible tag scalar U+E0020...U+E007E. No U+E007F CANCEL TAG is appended because the style is a one-to-one text mapping, not a tag protocol.

The host visibly identifies Tag results and reports their tag-scalar count. Copy and Replace Input still use the real invisible scalars.

## Subscript

Unicode IME adds every encoded subscript punctuation form that corresponds to common ASCII input and Unicode Toys omits:

| Input | Unicode IME output |
| --- | --- |
| `+` U+002B | `₊` U+208A SUBSCRIPT PLUS SIGN |
| `-` U+002D | `₋` U+208B SUBSCRIPT MINUS |
| `=` U+003D | `₌` U+208C SUBSCRIPT EQUALS SIGN |
| `(` U+0028 | `₍` U+208D SUBSCRIPT LEFT PARENTHESIS |
| `)` U+0029 | `₎` U+208E SUBSCRIPT RIGHT PARENTHESIS |

Unicode 17.0 does not define additional Latin subscript forms for the remaining unsupported ASCII letters. Unicode IME preserves those letters rather than substituting unrelated Greek or lookalike characters.

## Superscript

Unicode IME adds the encoded superscript punctuation forms omitted by Unicode Toys:

| Input | Unicode IME output |
| --- | --- |
| `+` U+002B | `⁺` U+207A SUPERSCRIPT PLUS SIGN |
| `-` U+002D | `⁻` U+207B SUPERSCRIPT MINUS |
| `=` U+003D | `⁼` U+207C SUPERSCRIPT EQUALS SIGN |
| `(` U+0028 | `⁽` U+207D SUPERSCRIPT LEFT PARENTHESIS |
| `)` U+0029 | `⁾` U+207E SUPERSCRIPT RIGHT PARENTHESIS |

Unicode IME also uses Unicode 17.0 modifier letters that were absent from the older site data:

| Input | Unicode IME output | Unicode Toys behavior |
| --- | --- | --- |
| `C` U+0043 | `ꟲ` U+A7F2 MODIFIER LETTER CAPITAL C | Used lowercase modifier `ᶜ` |
| `F` U+0046 | `ꟳ` U+A7F3 MODIFIER LETTER CAPITAL F | Used lowercase modifier `ᶠ` |
| `Q` U+0051 | `ꟴ` U+A7F4 MODIFIER LETTER CAPITAL Q | Left unchanged |
| `S` U+0053 | `꟱` U+A7F1 MODIFIER LETTER CAPITAL S | Used lowercase modifier `ˢ` |
| `q` U+0071 | `𐞥` U+107A5 MODIFIER LETTER SMALL Q | Left unchanged |

Where Unicode still has no dedicated uppercase modifier form, Unicode IME retains the Unicode Toys lowercase-modifier fallback rather than inventing a character.

## Backwards variants

These are behavioral exceptions rather than scalar-table differences:

- Inverted Backwards reuses the Inverted scalar table after reversing complete Swift `Character` values.
- Reversed Backwards reuses the Reversed scalar table after reversing complete Swift `Character` values.
- Combining sequences, emoji modifiers, ZWJ emoji, and flags therefore move as complete extended graphemes rather than being split into scalars.

## Sources

- [Unicode Toys printable-ASCII converter fixture](https://qaz.wtf/u/convert.cgi?text=%20%21%22%23%24%25%26%27%28%29%2A%2B%2C-%2E%2F0123456789%3A%3B%3C%3D%3E%3F%40ABCDEFGHIJKLMNOPQRSTUVWXYZ%5B%5C%5D%5E_%60abcdefghijklmnopqrstuvwxyz%7B%7C%7D~)
- [Unicode 17.0 UnicodeData.txt](https://www.unicode.org/Public/17.0.0/ucd/UnicodeData.txt)
- [Unicode 17.0 Superscripts and Subscripts chart](https://www.unicode.org/charts/PDF/U2070.pdf)

Source content was rephrased for compliance with licensing restrictions.
