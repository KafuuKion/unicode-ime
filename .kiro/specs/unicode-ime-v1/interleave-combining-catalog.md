# Task 6 Interleave and Combining Catalog

Status: Researched baseline captured on 2026-08-14

Sources:

- [Unicode Toys Character Interleave](https://qaz.wtf/u/interleave.cgi)
- [Unicode Toys Combining Overload](https://qaz.wtf/u/combining.cgi)

Content was rephrased for compliance with licensing restrictions.

## Interleave positions

Canonical order:

1. Between all extended graphemes.
2. Replace existing whitespace graphemes.
3. Insert at boundaries between word-like and non-word-like graphemes.
4. Replace U+002D HYPHEN-MINUS.
5. Remove existing selected characters; selecting None removes whitespace.

The implementation improves the baseline by treating complete Swift `Character` values as units. Custom insertion accepts a string; custom removal removes that exact string rather than only one scalar.

## Interleave character catalog

Canonical order is None, the 32 whitespace/invisible entries, the 22 dash/hyphen entries, then Custom.

Whitespace/invisible entries:

`U+000A`, `U+000B`, `U+000C`, `U+3000`, `U+000D`, `U+0085`, `U+00A0`, `U+0020`, `U+2000`, `U+2001`, `U+2002`, `U+2003`, `U+2004`, `U+2005`, `U+2006`, `U+2007`, `U+2008`, `U+2009`, `U+200A`, `U+200B`, `U+200C`, `U+200D`, `U+2028`, `U+2029`, `U+202F`, `U+205F`, `U+2060`, `U+0009`, `U+2800`, `U+1680`, `U+180E`, `U+E0020`.

Dash/hyphen entries:

`U+2796`, `U+2E3A`, `U+2E3B`, `U+2E43`, `U+301C`, `U+3030`, `U+002D`, `U+FE31`, `U+FE32`, `U+FE49`, `U+FE4D`, `U+FE58`, `U+FE63`, `U+FF0D`, `U+2012`, `U+2013`, `U+2014`, `U+2053`, `U+2212`, `U+229D`, `U+E002D`, `U+2448`.

## Zalgo

- Count range: 0 through 15 marks per selected side of each grapheme; default 3.
- Placement order: Postfix, Prefix, Both; default Both.
- Skip whitespace is configurable and defaults off, matching the baseline form.
- The host keeps a seed so live preview, popover, Copy, and Replace use one stable result. Regenerate explicitly changes the seed.

## Fixed combining overlays

Canonical order and mark sequences:

1. Overline — `U+0305`
2. Double Overline — `U+033F`
3. Long Center — `U+0336`
4. Short Center — `U+0335`
5. Short Underline — `U+0320`
6. Underline — `U+0332`
7. Vertical Line — `U+20D2`
8. Double Vertical — `U+20E6`
9. Slash — `U+0338`
10. Backslash — `U+20E5`
11. Double Slash — `U+20EB`
12. Dot — `U+0307`
13. Many Dots — `U+20DC`
14. Under Dots — `U+20E8`
15. Smileys — `U+0306 U+0308`
16. Over Xed — `U+033D`
17. Under Xed — `U+0353`
18. Multi Xed — `U+0353 U+033D`
19. Starburst — `U+0489`
20. Understar — `U+0359`
21. Overstar — `U+20F0`
22. Multistar — `U+0359 U+20F0`
23. Capped — `U+1DCD`
24. Parens — `U+1ABE`
25. Boxed — `U+20DE`
26. Rounded Box — `U+20E2`
27. Circled — `U+20DD`
28. Diamonded — `U+20DF`
29. Disallowed — `U+20E0`
30. Triangled — `U+20E4`
31. Keycap — `U+20E3`

Fixed marks are appended after each complete extended grapheme without normalization, including whitespace, matching the baseline's every-character behavior while avoiding insertion inside emoji or combining sequences.
