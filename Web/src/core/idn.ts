import { ConversionError, type ConversionErrorCode } from './percent.js';
import { decodePunycode, encodePunycode } from './punycode.js';
import { utf8Length } from './unicode.js';

const ACE = 'xn--';
const invalid = (code: ConversionErrorCode): ConversionError => new ConversionError(code);
interface Prepared { readonly body: string; readonly labels: readonly string[]; readonly trailing: boolean; }

function prepare(input: string): Prepared {
  if (!input) throw invalid('domainEmpty');
  const mapped = input.replace(/[。．｡]/gu, '.');
  const trailing = mapped.endsWith('.');
  const body = trailing ? mapped.slice(0, -1) : mapped;
  if (!body) throw invalid('domainNoLabels');
  for (const scalar of Array.from(body)) {
    const value = scalar.codePointAt(0) ?? 0;
    if (value < 0x20 || value === 0x7f) throw invalid('domainDisallowedScalar');
    if (value < 0x80 && '/:?#@[]\\%'.includes(scalar)) throw invalid('domainOnly');
  }
  const labels = body.split('.');
  if (labels.some(label => !label)) throw invalid('domainEmptyLabel');
  return { body, labels, trailing };
}

function platformASCIIHost(domain: string): string {
  let url: URL;
  try { url = new URL(`https://${domain}/`); } catch { throw invalid('domainUts46'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/' || !url.hostname) {
    throw invalid('domainUts46');
  }
  const hostname = url.hostname.toLowerCase();
  if (!/^[\x00-\x7F]+$/.test(hostname)) throw invalid('domainUts46NotAscii');
  return hostname;
}

function decodedALabel(label: string): string {
  const payload = label.slice(ACE.length);
  if (!payload) throw invalid('domainEmptyPunycode');
  const decoded = decodePunycode(payload);
  if (!Array.from(decoded).some(value => (value.codePointAt(0) ?? 0) > 0x7f)) throw invalid('domainALabelNoUnicode');
  if (ACE + encodePunycode(decoded).toLowerCase() !== label) throw invalid('domainALabelNotCanonical');
  if (platformASCIIHost(decoded) !== label) throw invalid('domainALabelInvalid');
  return decoded;
}

function validatedLabels(domain: string, expectedCount: number): readonly string[] {
  if (utf8Length(domain) > 253) throw invalid('domainTooLong');
  const labels = domain.split('.');
  if (labels.length !== expectedCount || labels.some(label => !label)) throw invalid('domainInvalidLabelStructure');
  for (const label of labels) {
    if (utf8Length(label) > 63) throw invalid('domainLabelTooLong');
    if (!/^[a-z0-9-]+$/.test(label)) throw invalid('domainLabelInvalidCharacter');
    if (label.startsWith('-') || label.endsWith('-')) throw invalid('domainLabelHyphenEdge');
    if (label.length >= 4 && label.slice(2, 4) === '--' && !label.startsWith(ACE)) throw invalid('domainReservedHyphen');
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
