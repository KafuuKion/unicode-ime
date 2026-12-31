export type ConversionErrorCode =
  | 'invalidHex' | 'invalidBinary' | 'invalidJSON' | 'unrepresentableText' | 'invalidBytes'
  | 'invalidBase64' | 'invalidUTF8' | 'invalidEmoji' | 'invalidEmojiPayload'
  | 'invalidPercentEscape' | 'invalidPercentUtf8'
  | 'domainEmpty' | 'domainNoLabels' | 'domainDisallowedScalar' | 'domainOnly'
  | 'domainEmptyLabel' | 'domainUts46' | 'domainUts46NotAscii'
  | 'domainEmptyPunycode' | 'domainALabelNoUnicode' | 'domainALabelNotCanonical'
  | 'domainALabelInvalid' | 'domainTooLong' | 'domainInvalidLabelStructure'
  | 'domainLabelTooLong' | 'domainLabelInvalidCharacter' | 'domainLabelHyphenEdge'
  | 'domainReservedHyphen' | 'punycodeInvalidDigit' | 'punycodeOverflow'
  | 'punycodeCannotEncode' | 'punycodeBasicNonAscii' | 'punycodeIncomplete'
  | 'punycodeInvalidScalar';

const defaultMessages: Readonly<Record<ConversionErrorCode,string>> = {
  invalidHex:'Enter two hexadecimal digits per byte.',
  invalidBinary:'Enter eight binary digits per byte.',
  invalidJSON:'Invalid JSON string or escape sequence.',
  unrepresentableText:'Some characters cannot be encoded in {detail}.',
  invalidBytes:'The bytes are not valid {detail} text.',
  invalidBase64:'Invalid Base64 text.',
  invalidUTF8:'The decoded bytes are not valid UTF-8 text.',
  invalidEmoji:'Enter a single emoji.',
  invalidEmojiPayload:'No hidden text found in this format.',
  invalidPercentEscape:'Invalid percent escape: {detail}',
  invalidPercentUtf8:'Percent escapes do not form valid UTF-8.',
  domainEmpty:'Invalid domain name: The domain name is empty.',
  domainNoLabels:'Invalid domain name: The domain name has no labels.',
  domainDisallowedScalar:'Invalid domain name: The domain name contains whitespace or a control character.',
  domainOnly:'Invalid domain name: Only a domain name is accepted.',
  domainEmptyLabel:'Invalid domain name: The domain name contains an empty label.',
  domainUts46:'Invalid domain name: The domain name is not valid under UTS #46.',
  domainUts46NotAscii:'Invalid domain name: UTS #46 did not produce an ASCII domain name.',
  domainEmptyPunycode:'Invalid domain name: An A-label has an empty Punycode payload.',
  domainALabelNoUnicode:'Invalid domain name: An A-label does not decode to a Unicode label.',
  domainALabelNotCanonical:'Invalid domain name: An A-label is not the canonical lowercase Punycode form.',
  domainALabelInvalid:'Invalid domain name: An A-label is not valid under UTS #46.',
  domainTooLong:'Invalid domain name: The ASCII domain name exceeds 253 bytes.',
  domainInvalidLabelStructure:'Invalid domain name: UTS #46 produced an invalid label structure.',
  domainLabelTooLong:'Invalid domain name: An ASCII label exceeds 63 bytes.',
  domainLabelInvalidCharacter:'Invalid domain name: An ASCII label contains a character outside letters, digits, and hyphen.',
  domainLabelHyphenEdge:'Invalid domain name: An ASCII label begins or ends with a hyphen.',
  domainReservedHyphen:'Invalid domain name: An ASCII label uses the reserved double-hyphen form.',
  punycodeInvalidDigit:'Invalid domain name: Punycode contains an invalid digit.',
  punycodeOverflow:'Invalid domain name: Punycode arithmetic overflow.',
  punycodeCannotEncode:'Invalid domain name: Punycode input cannot be encoded.',
  punycodeBasicNonAscii:'Invalid domain name: Punycode basic segment contains non-ASCII text.',
  punycodeIncomplete:'Invalid domain name: Punycode input ends in an incomplete sequence.',
  punycodeInvalidScalar:'Invalid domain name: Punycode decodes to an invalid Unicode scalar.',
};

export class ConversionError extends Error {
  constructor(readonly code: ConversionErrorCode, readonly detail: string | null = null) {
    super(defaultMessages[code].replace('{detail}', () => detail ?? ''));
    this.name = 'ConversionError';
  }
}

const percentEncoder = new TextEncoder();
const percentDecoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});

export function encodePercent(input: string): string {
  return Array.from(input, scalar => {
    const value = scalar.codePointAt(0) ?? 0;
    if (value <= 0x7f) return scalar;
    return Array.from(percentEncoder.encode(scalar), byte => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('');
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
      if (!/^%[0-9a-fA-F]{2}$/.test(fragment)) {
        let end = index + 1;
        for (let count = 0; count < 2 && end < input.length; count += 1) {
          end += input.codePointAt(end)! > 0xffff ? 2 : 1;
        }
        throw new ConversionError('invalidPercentEscape', input.slice(index, end));
      }
      bytes.push(Number.parseInt(fragment.slice(1), 16));
      index += 3;
    }
    try {
      output += percentDecoder.decode(Uint8Array.from(bytes));
    } catch {
      throw new ConversionError('invalidPercentUtf8');
    }
  }
  return output;
}
