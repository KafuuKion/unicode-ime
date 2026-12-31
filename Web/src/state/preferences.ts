import { FRAME_FONTS, FRAME_STYLES, MAX_WRAP, type FrameOptions } from '../core/frame.js';
import type { DakutenCategory } from '../core/dakuten.js';
import { isEmojiCarrier, type CodecOptions } from '../core/codecs.js';
import { supportsRegionalTerms, type HanRegion } from '../core/han.js';
import { INTERLEAVE_CHARACTERS, type InterleavePosition } from '../core/interleave.js';
import { CHARSETS, BYTE_FORMATS } from '../core/textEncoding.js';
import { TEXT_STYLES, type TextStyleId } from '../core/textStyles.js';
import { COMBINING_EFFECTS, type ZalgoPlacement } from '../core/combining.js';
import { isLocaleId, localeFromLanguages, type LocaleId } from '../localization.js';

export type ThemePreference = 'system'|'light'|'dark';
export type AppearanceStyle = 'liquidGlass'|'snowMiku';
export const APPEARANCE_STYLES: readonly AppearanceStyle[] = ['liquidGlass','snowMiku'];

export interface Preferences extends CodecOptions, FrameOptions {
  locale: LocaleId;
  theme: ThemePreference;
  appearance: AppearanceStyle;
  autoUpdate: boolean;
  selectedStyle: TextStyleId;
  favoriteStyles: TextStyleId[];
  interleaveCharacter: string;
  interleaveCustom: string;
  interleavePosition: InterleavePosition;
  zalgoCount: number;
  zalgoPlacement: ZalgoPlacement;
  zalgoSkipWhitespace: boolean;
  selectedOverlay: string;
  dakutenCategories: DakutenCategory[];
  hanFrom: HanRegion;
  hanTo: HanRegion;
  hanRegionalTerms: boolean;
  fileLimitMiB: number;
  blurRadiusPx: number;
}

export const DEFAULT_PREFERENCES: Preferences = {
  locale:'en', theme:'system', appearance:'snowMiku', autoUpdate:true, selectedStyle:'sans', favoriteStyles:[], escapeFormat:'utf16', escapeMode:'common',
  charset:'UTF-8', byteFormat:'hex', sourceFormat:'hex', targetFormat:'binary', transcode:false,
  sourceCharset:'UTF-8', targetCharset:'GBK', jsonQuoted:true,
  base64URLSafe:false, emojiCarrier:'🍎', badApple:false,
  interleaveCharacter:'space', interleaveCustom:'', interleavePosition:'betweenAll',
  zalgoCount:3, zalgoPlacement:'both', zalgoSkipWhitespace:false, selectedOverlay:'overline',
  dakutenCategories:['lettersKanaHanNumbers','punctuationAndSymbols','emoji'],
  hanFrom:'cn', hanTo:'tw', hanRegionalTerms:false, fileLimitMiB:1,
  blurRadiusPx:14,
  frameStyle:'burst', frameFont:'sans-serif', frameCustomFont:'', frameWrap:12,
  frameVertical:false, framePadding:false, frameCenter:false,
};

const STORAGE_KEY='unicode-ime.preferences.v1';
const STYLE_IDS=TEXT_STYLES.map(style=>style.id);
const INTERLEAVE_IDS=INTERLEAVE_CHARACTERS.map(character=>character.id);
const OVERLAY_IDS=COMBINING_EFFECTS.map(effect=>effect.id);
const DAKUTEN_CATEGORIES:readonly DakutenCategory[]=['lettersKanaHanNumbers','punctuationAndSymbols','emoji','whitespace'];
export const HAN_REGIONS: readonly HanRegion[] = ['cn', 'tw', 'hk', 'jp', 'kr'];
function choice<T extends string>(value:unknown,allowed:readonly T[],fallback:T):T{return typeof value==='string'&&allowed.includes(value as T)?value as T:fallback;}
function choices<T extends string>(value:unknown,allowed:readonly T[],fallback:readonly T[]):T[]{return Array.isArray(value)?[...new Set(value.filter((entry):entry is T=>typeof entry==='string'&&allowed.includes(entry as T)))]:[...fallback];}
function boolean(value:unknown,fallback:boolean):boolean{return typeof value==='boolean'?value:fallback;}
function boundedNumber(value:unknown,minimum:number,maximum:number,fallback:number):number{return typeof value==='number'&&Number.isFinite(value)?Math.min(maximum,Math.max(minimum,value)):fallback;}
export function normalizePreferences(value:unknown,browserLocale:LocaleId):Preferences{
  const stored=value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
  const defaults=DEFAULT_PREFERENCES;
  const hanFrom=choice(stored.hanFrom,HAN_REGIONS,defaults.hanFrom);
  const hanTo=choice(stored.hanTo,HAN_REGIONS,defaults.hanTo);
  return {
    frameStyle:choice(stored.frameStyle,FRAME_STYLES,defaults.frameStyle),
    frameFont:choice(stored.frameFont,FRAME_FONTS,defaults.frameFont),
    frameCustomFont:typeof stored.frameCustomFont==='string'?stored.frameCustomFont.slice(0,100):defaults.frameCustomFont,
    frameWrap:Math.trunc(boundedNumber(stored.frameWrap,0,MAX_WRAP,defaults.frameWrap)),
    frameVertical:boolean(stored.frameVertical,defaults.frameVertical),
    framePadding:boolean(stored.framePadding,defaults.framePadding),
    frameCenter:boolean(stored.frameCenter,defaults.frameCenter),
    locale:isLocaleId(stored.locale)?stored.locale:browserLocale,
    theme:choice(stored.theme,['system','light','dark'],defaults.theme),
    appearance:choice(stored.appearance,APPEARANCE_STYLES,defaults.appearance),
    autoUpdate:boolean(stored.autoUpdate,defaults.autoUpdate),
    selectedStyle:choice(stored.selectedStyle,STYLE_IDS,defaults.selectedStyle),
    favoriteStyles:choices(stored.favoriteStyles,STYLE_IDS,defaults.favoriteStyles),
    escapeFormat:choice(stored.escapeFormat,['utf16','swift','uPlus','htmlHex','htmlDecimal'],defaults.escapeFormat),
    escapeMode:choice(stored.escapeMode,['common','broad'],defaults.escapeMode),
    charset:choice(stored.charset,CHARSETS,defaults.charset),
    byteFormat:choice(stored.byteFormat,BYTE_FORMATS,defaults.byteFormat),
    sourceFormat:choice(stored.sourceFormat,BYTE_FORMATS,defaults.sourceFormat),
    targetFormat:choice(stored.targetFormat,BYTE_FORMATS,defaults.targetFormat),
    transcode:boolean(stored.transcode,defaults.transcode),
    sourceCharset:choice(stored.sourceCharset,CHARSETS,defaults.sourceCharset),
    targetCharset:choice(stored.targetCharset,CHARSETS,defaults.targetCharset),
    jsonQuoted:boolean(stored.jsonQuoted,defaults.jsonQuoted),
    base64URLSafe:boolean(stored.base64URLSafe,defaults.base64URLSafe),
    emojiCarrier:typeof stored.emojiCarrier==='string'&&isEmojiCarrier(stored.emojiCarrier)?stored.emojiCarrier:defaults.emojiCarrier,
    badApple:boolean(stored.badApple,defaults.badApple),
    interleaveCharacter:choice(stored.interleaveCharacter,INTERLEAVE_IDS,defaults.interleaveCharacter),
    interleaveCustom:typeof stored.interleaveCustom==='string'?stored.interleaveCustom:defaults.interleaveCustom,
    interleavePosition:choice(stored.interleavePosition,['betweenAll','replaceWhitespace','wordBoundaries','replaceHyphenMinus','removeExisting'],defaults.interleavePosition),
    zalgoCount:Math.trunc(boundedNumber(stored.zalgoCount,0,15,defaults.zalgoCount)),
    zalgoPlacement:choice(stored.zalgoPlacement,['postfix','prefix','both'],defaults.zalgoPlacement),
    zalgoSkipWhitespace:boolean(stored.zalgoSkipWhitespace,defaults.zalgoSkipWhitespace),
    selectedOverlay:choice(stored.selectedOverlay,OVERLAY_IDS,defaults.selectedOverlay),
    dakutenCategories:choices(stored.dakutenCategories,DAKUTEN_CATEGORIES,defaults.dakutenCategories),
    hanFrom,
    hanTo,
    hanRegionalTerms:boolean(stored.hanRegionalTerms,defaults.hanRegionalTerms) && supportsRegionalTerms(hanFrom,hanTo),
    fileLimitMiB:boundedNumber(stored.fileLimitMiB,1,100,defaults.fileLimitMiB),
    blurRadiusPx:Math.round(boundedNumber(stored.blurRadiusPx,0,42,defaults.blurRadiusPx)),
  };
}
export function loadPreferences():Preferences{
  const browserLocale=localeFromLanguages(typeof navigator==='undefined'?[]:navigator.languages);
  try{
    return normalizePreferences(JSON.parse(localStorage.getItem(STORAGE_KEY)??'{}'),browserLocale);
  }catch{return normalizePreferences(null,browserLocale);}
}
export function savePreferences(preferences:Preferences):void{
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(preferences));}
  catch{/* Keep in-memory preferences usable when browser storage is unavailable. */}
}
