import type { DakutenCategory } from '../core/dakuten.js';
import type { EscapeFormat, EscapeMode } from '../core/escapes.js';
import type { InterleavePosition } from '../core/interleave.js';
import type { TextStyleId } from '../core/textStyles.js';
import type { ZalgoPlacement } from '../core/combining.js';

export interface Preferences {
  selectedStyle: TextStyleId;
  favoriteStyles: TextStyleId[];
  escapeFormat: EscapeFormat;
  escapeMode: EscapeMode;
  interleaveCharacter: string;
  interleaveCustom: string;
  interleavePosition: InterleavePosition;
  zalgoCount: number;
  zalgoPlacement: ZalgoPlacement;
  zalgoSkipWhitespace: boolean;
  selectedOverlay: string;
  dakutenCategories: DakutenCategory[];
  fileLimitMiB: number;
}

export const DEFAULT_PREFERENCES: Preferences = {
  selectedStyle:'sans', favoriteStyles:[], escapeFormat:'utf16', escapeMode:'common',
  interleaveCharacter:'space', interleaveCustom:'', interleavePosition:'betweenAll',
  zalgoCount:3, zalgoPlacement:'both', zalgoSkipWhitespace:false, selectedOverlay:'overline',
  dakutenCategories:['lettersKanaHanNumbers','punctuationAndSymbols','emoji'], fileLimitMiB:1,
};

const STORAGE_KEY = 'unicode-ime.preferences.v1';
export function loadPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Preferences>;
    return { ...DEFAULT_PREFERENCES, ...stored };
  } catch { return { ...DEFAULT_PREFERENCES }; }
}
export function savePreferences(preferences: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
