import { FrameSizeError, MAX_LAYOUT_INPUT, frameFamily, frameText, type FrameOptions, type VerticalOptions } from '../core/frame.js';
import { DEFAULT_PREFERENCES } from '../state/preferences.js';
import type { AppModel } from '../state/model.js';
import { messages, type LocaleId } from '../localization.js';
import type { Result } from '../ui/result.js';
import { dividers, paragraph, verticalText, type DividerOptions, type ParagraphOptions } from './flow.js';
import { labels } from './labels.js';
import { frameMeasure } from './metrics.js';
import { shapeText, type ShapeOptions } from './shapes.js';

export const modes = ['frame','vertical','shape','paragraph','divider'] as const;
export type Mode = typeof modes[number];
export class LayoutOptions {
  mode: Mode = 'frame';
  vertical: VerticalOptions = { wrap:8, rtl:true, punctuation:true, gap:1, align:'top' };
  shape: ShapeOptions = { shape:'heart', size:13, repeat:true };
  paragraph: ParagraphOptions = { wrap:0, align:'center', indent:0, spacing:0 };
  divider: DividerOptions = { mark:'─', width:16, position:'both' };

  // The font is shared by all modes. Only restore options local to this one.
  resetCurrent(prefs: FrameOptions): void {
    const { mode } = this;
    if (mode === 'frame') {
      const {frameStyle,frameWrap,frameVertical,framePadding,frameCenter} = DEFAULT_PREFERENCES;
      Object.assign(prefs,{frameStyle,frameWrap,frameVertical,framePadding,frameCenter});
    } else Object.assign(this[mode], new LayoutOptions()[mode]);
  }
}

export function layoutResult(model: AppModel, locale: LocaleId, settings: LayoutOptions): Result {
  const { mode } = settings;
  const { text, kind:scope } = model.target();
  const prefs = model.preferences;
  const l = labels[locale];
  const base = { scope, operation:l.modes[mode], issues:[], tagCount:null, lang:null, hanDictionaryStatus:null };
  const font = frameFamily(prefs);
  const compact = mode === 'frame' && (prefs.frameStyle === 'square' || prefs.frameStyle === 'tanzaku');
  try {
    if (text.length > MAX_LAYOUT_INPUT) throw new RangeError();
    const measure = frameMeasure(font);
    let output: string;
    switch (mode) {
      case 'frame': output = frameText(text, prefs, measure); break;
      case 'vertical': output = verticalText(text, settings.vertical, measure); break;
      case 'shape': output = shapeText(text, settings.shape, measure); break;
      case 'paragraph': output = paragraph(text, settings.paragraph, measure); break;
      case 'divider': output = dividers(text, settings.divider, measure); break;
    }
    return { ...base, output, error:null, layout:{font, compact} };
  } catch (error) {
    const sizeMessage = mode === 'frame' ? messages(locale).ui.frame.tooLarge : l.tooLarge;
    return { ...base, output:'', error:error instanceof RangeError || error instanceof FrameSizeError ? sizeMessage : l.failed };
  }
}
