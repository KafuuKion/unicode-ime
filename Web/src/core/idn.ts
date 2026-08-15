import { ConversionError } from './percent.js';
import { decodePunycode, encodePunycode } from './punycode.js';
import { utf8Length } from './unicode.js';

const ACE = 'xn--';
const invalid = (reason: string): ConversionError => new ConversionError(`Invalid domain name: ${reason}`);
interface Prepared { readonly body: string; readonly labels: readonly string[]; readonly trailing: boolean; }

function prepare(input: string): Prepared {
  if (!input) throw invalid('The domain name is empty.');
  const mapped = input.replace(/[。．｡]/gu, '.');
  const trailing = mapped.endsWith('.');
  const body = trailing ? mapped.slice(0, -1) : mapped;
  if (!body) throw invalid('The domain name has no labels.');
  for (const scalar of Array.from(body)) {
    const value = scalar.codePointAt(0) ?? 0;
    if (value < 0x20 || value === 0x7f) throw invalid('The domain name contains whitespace or a control character.');
    if (value < 0x80 && '/:?#@[]\\%'.includes(scalar)) throw invalid('Only a domain name is accepted.');
  }
  const labels = body.split('.');
  if (labels.some(label => !label)) throw invalid('The domain name contains an empty label.');
  return { body, labels, trailing };
}

function platformASCIIHost(domain: string): string {
  let url: URL;
  try { url = new URL(`https://${domain}/`); } catch { throw invalid('The domain name is not valid under UTS #46.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/' || !url.hostname) {
    throw invalid('The domain name is not valid under UTS #46.');
  }
  const hostname = url.hostname.toLowerCase();
  if (!/^[\x00-\x7F]+$/.test(hostname)) throw invalid('UTS #46 did not produce an ASCII domain name.');
  return hostname;
}

function decodedALabel(label: string): string {
  const payload = label.slice(ACE.length);
  if (!payload) throw invalid('An A-label has an empty Punycode payload.');
  const decoded = decodePunycode(payload);
  if (!Array.from(decoded).some(value => (value.codePointAt(0) ?? 0) > 0x7f)) throw invalid('An A-label does not decode to a Unicode label.');
  if (ACE + encodePunycode(decoded).toLowerCase() !== label) throw invalid('An A-label is not the canonical lowercase Punycode form.');
  if (platformASCIIHost(decoded) !== label) throw invalid('An A-label is not valid under UTS #46.');
  return decoded;
}

function validatedLabels(domain: string, expectedCount: number): readonly string[] {
  if (utf8Length(domain) > 253) throw invalid('The ASCII domain name exceeds 253 bytes.');
  const labels = domain.split('.');
  if (labels.length !== expectedCount || labels.some(label => !label)) throw invalid('UTS #46 produced an invalid label structure.');
  for (const label of labels) {
    if (utf8Length(label) > 63) throw invalid('An ASCII label exceeds 63 bytes.');
    if (!/^[a-z0-9-]+$/.test(label)) throw invalid('An ASCII label contains a character outside letters, digits, and hyphen.');
    if (label.startsWith('-') || label.endsWith('-')) throw invalid('An ASCII label begins or ends with a hyphen.');
    if (label.length >= 4 && label.slice(2, 4) === '--' && !label.startsWith(ACE)) throw invalid('An ASCII label uses the reserved double-hyphen form.');
    if (label.startsWith(ACE)) decodedALabel(label);
  }
  return labels;
}

export function encodeIDN(input: string): string {
  const prepared = prepare(input);
  const labels = validatedLabels(platformASCIIHost(prepared.body), prepared.labels.length);
  return labels.join('.') + (prepared.trailing ? '.' : '');
}

export function decodeIDN(input: string): string {
  const prepared = prepare(input);
  const labels = validatedLabels(platformASCIIHost(prepared.body), prepared.labels.length);
  return labels.map(label => label.startsWith(ACE) ? decodedALabel(label) : label).join('.') + (prepared.trailing ? '.' : '');
}
