import { layoutLines, MAX_LAYOUT_OUTPUT, textMetrics, verticalRows, type Measure, type VerticalOptions } from '../core/frame.js';
import { graphemes } from '../core/unicode.js';

export function verticalText(text: string, options: VerticalOptions, measure: Measure): string {
  if (!text) return '';
  const rows = verticalRows(layoutLines(text), options, measure);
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
  const rows = layoutLines(text).flatMap(wrapLine);
  const width = wrap ? wrap * unit : rows.reduce((w, line) => Math.max(w, measure(line)), 0);
  if (align !== 'left' && width * rows.length / unit > MAX_LAYOUT_OUTPUT) throw new RangeError();
  const factor = align === 'left' ? 0 : align === 'right' ? 1 : .5;
  const prefix = '　'.repeat(indent);
  const separator = '\n'.repeat(spacing + 1);
  let budget = MAX_LAYOUT_OUTPUT - (rows.length - 1) * separator.length;
  return rows.map(line => {
    if (!line) return '';
    const padding = factor ? spaces((width - measure(line)) * factor) : '';
    budget -= prefix.length + padding.length + line.length;
    if (budget < 0) throw new RangeError();
    return prefix + padding + line;
  }).join(separator);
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
  let budget = MAX_LAYOUT_OUTPUT;
  return layoutLines(text).map(line => {
    if (!line) return '';
    const both = options.position === 'both';
    const count = Math.max(1, Math.floor((width - measure(line) - measure(both ? '  ' : ' ')) / (both ? 2 : 1) / advance));
    budget -= count * mark.length * (both ? 2 : 1) + line.length + 3;
    if (budget < 0) throw new RangeError();
    const stroke = mark.repeat(count);
    return (options.position === 'after' ? '' : stroke + ' ') + line + (options.position === 'before' ? '' : ' ' + stroke);
  }).join('\n');
}
