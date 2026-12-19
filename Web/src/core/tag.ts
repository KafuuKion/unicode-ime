// Unicode tag characters: printable ASCII shifted into U+E0020–U+E007E, which renders invisibly.

/** Maps printable ASCII to tag scalars and leaves everything else visible and unchanged. */
export function toTagCharacters(input: string): string {
  return Array.from(input, scalar => {
    const value = scalar.codePointAt(0) ?? 0;
    return value >= 0x20 && value <= 0x7e ? String.fromCodePoint(0xe0000 + value) : scalar;
  }).join('');
}

export function tagScalarCount(input: string): number {
  return Array.from(input).filter(scalar => {
    const value = scalar.codePointAt(0) ?? 0;
    return value >= 0xe0020 && value <= 0xe007e;
  }).length;
}

/** Undo only the printable ASCII range mapped by toTagCharacters. */
export function fromTagCharacters(input: string): string {
  return input.replace(/[\u{E0020}-\u{E007E}]/gu, scalar => String.fromCharCode(scalar.codePointAt(0)! - 0xe0000));
}
