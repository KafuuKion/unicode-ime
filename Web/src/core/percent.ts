export class ConversionError extends Error {
  constructor(message: string) { super(message); this.name = 'ConversionError'; }
}

export function encodePercent(input: string): string {
  return Array.from(input, scalar => {
    const value = scalar.codePointAt(0) ?? 0;
    if (value <= 0x7f) return scalar;
    return Array.from(new TextEncoder().encode(scalar), byte => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');
  }).join('');
}

export function decodePercent(input: string): string {
  let output = '';
  for (let index = 0; index < input.length;) {
    if (input[index] !== '%') {
      output += input[index] ?? '';
      index += 1;
      continue;
    }
    const bytes: number[] = [];
    while (input[index] === '%') {
      const fragment = input.slice(index, index + 3);
      if (!/^%[0-9a-fA-F]{2}$/.test(fragment)) throw new ConversionError(`Invalid percent escape: ${fragment}`);
      bytes.push(Number.parseInt(fragment.slice(1), 16));
      index += 3;
    }
    try {
      output += new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes));
    } catch {
      throw new ConversionError('Percent escapes do not form valid UTF-8.');
    }
  }
  return output;
}
