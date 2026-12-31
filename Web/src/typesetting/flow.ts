import { textMetrics, verticalRows, type Measure, type VerticalOptions } from '../core/frame.js';
import { graphemes } from '../core/unicode.js';

const lines = (text: string): string[] => text.replace(/\t/g, '    ').split(/\r\n|[\r\n\u2028\u2029]/);

export function verticalText(text: string, options: VerticalOptions, measure: Measure): string {
  if (!text) return '';
  const rows = verticalRows(lines(text), options, measure);
  // Outside a frame we don't need a trailing margin or padding under short columns.
  return rows.map(row => row.trimEnd()).join('\n');
}

export interface ParagraphOptions {
  wrap: number;
  align: 'left'|'center'|'right';
  indent: number;
  spacing: number;
}

export function paragraph(text: string, options: ParagraphOptions, measure: Measure): string {
  if (!text) return '';
  const { wrap, align, indent, spacing } = options;
  const { wrapLine, spaces, unit } = textMetrics(measure, wrap);
  const rows = lines(text).flatMap(wrapLine);
  const width = wrap ? wrap * unit : rows.reduce((w, line) => Math.max(w, measure(line)), 0);
  if (align !== 'left' && width * rows.length / unit > 262144) throw new RangeError();
  const factor = align === 'left' ? 0 : align === 'right' ? 1 : .5;
  return rows.map(line => line ? '　'.repeat(indent) + spaces((width - measure(line)) * factor) + line : '')
    .join('\n'.repeat(spacing + 1));
}

export interface DividerOptions {
  mark: string;
  width: number;
  position: 'both'|'before'|'after';
}

export function dividers(text: string, options: DividerOptions, measure: Measure): string {
  if (!text) return '';
  const mark = graphemes(options.mark.trim())[0] || '─';
  const advance = measure(mark);
  if (advance <= 0) throw new RangeError();
  const width = options.width * measure('人');
  let budget = 262144;
  return lines(text).map(line => {
    if (!line) return '';
    const both = options.position === 'both';
    const count = Math.max(1, Math.floor((width - measure(line) - measure(both ? '  ' : ' ')) / (both ? 2 : 1) / advance));
    budget -= count * mark.length * (both ? 2 : 1) + line.length + 3;
    if (budget < 0) throw new RangeError();
    const stroke = mark.repeat(count);
    return (options.position === 'after' ? '' : stroke + ' ') + line + (options.position === 'before' ? '' : ' ' + stroke);
  }).join('\n');
}
