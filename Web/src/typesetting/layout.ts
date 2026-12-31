import { FrameSizeError, frameFamily, frameText, type VerticalOptions } from '../core/frame.js';
import type { AppModel } from '../state/model.js';
import { messages, type LocaleId } from '../localization.js';
import type { Result } from '../ui/result.js';
import { banner, type BannerOptions } from './banner.js';
import { dividers, paragraph, verticalText, type DividerOptions, type ParagraphOptions } from './flow.js';
import { labels } from './labels.js';
import { frameMeasure, glyphRaster } from './metrics.js';
import { shapeText, type ShapeOptions } from './shapes.js';

export const modes = ['frame','vertical','shape','banner','paragraph','divider'] as const;
export type Mode = typeof modes[number];
export class LayoutOptions {
  mode: Mode = 'frame';
  vertical: VerticalOptions = { wrap:8, rtl:true, punctuation:true, gap:1, align:'top' };
  shape: ShapeOptions = { shape:'heart', size:13, repeat:true };
  banner: BannerOptions = { style:'solid', ink:'█', gap:1, wrap:12 };
  paragraph: ParagraphOptions = { wrap:0, align:'center', indent:0, spacing:0 };
  divider: DividerOptions = { mark:'─', width:16, position:'both' };
}

export function layoutResult(model: AppModel, locale: LocaleId, settings: LayoutOptions): Result {
  const { mode } = settings;
  const { text, kind:scope } = model.target();
  const prefs = model.preferences;
  const l = labels[locale];
  const base = { scope, operation:l.modes[mode], issues:[], tagCount:null, lang:null, hanDictionaryStatus:null };
  const font = mode === 'banner' ? 'Menlo, Consolas, "DejaVu Sans Mono", monospace' : frameFamily(prefs);
  const compact = mode === 'frame' && (prefs.frameStyle === 'square' || prefs.frameStyle === 'tanzaku');
  try {
    if (text.length > 32768) throw new RangeError();
    const measure = frameMeasure(font, mode === 'banner' ? 12 : 18);
    let output: string;
    switch (mode) {
      case 'frame': output = frameText(text, prefs, measure); break;
      case 'vertical': output = verticalText(text, settings.vertical, measure); break;
      case 'shape': output = shapeText(text, settings.shape, measure); break;
      case 'banner': {
        const aspect = 12 / Math.max(1, measure(settings.banner.ink));
        output = banner(text, settings.banner, glyphRaster(aspect), measure);
        break;
      }
      case 'paragraph': output = paragraph(text, settings.paragraph, measure); break;
      case 'divider': output = dividers(text, settings.divider, measure); break;
    }
    return { ...base, output, error:null, layout:{font, compact, banner:mode === 'banner'} };
  } catch (error) {
    const sizeMessage = mode === 'frame' ? messages(locale).ui.frame.tooLarge : l.tooLarge;
    return { ...base, output:'', error:error instanceof RangeError || error instanceof FrameSizeError ? sizeMessage : l.failed };
  }
}
