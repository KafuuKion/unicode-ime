import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_PREFERENCES, normalizePreferences } from '../src/state/preferences.js';

test('malformed preference containers and fields fall back independently',()=>{
  for(const value of [null,undefined,42,'invalid',[]])assert.deepEqual(normalizePreferences(value,'en'),DEFAULT_PREFERENCES);
  const preferences=normalizePreferences({locale:'ja',theme:'dark',autoUpdate:false,selectedStyle:null,favoriteStyles:null,escapeFormat:'unknown',escapeMode:4,interleaveCharacter:'missing',interleaveCustom:8,interleavePosition:'missing',zalgoCount:NaN,zalgoPlacement:null,zalgoSkipWhitespace:'false',selectedOverlay:[],dakutenCategories:{},fileLimitMiB:Infinity,blurRadiusPx:null,unknown:'ignored'},'en');
  assert.deepEqual(preferences,{...DEFAULT_PREFERENCES,locale:'ja',theme:'dark',autoUpdate:false});
  assert.equal(DEFAULT_PREFERENCES.appearance,'snowMiku');
  assert.equal(normalizePreferences({appearance:'liquid-glass'},'en').appearance,'snowMiku');
});

test('valid preferences survive recovery while enum arrays are filtered and deduplicated',()=>{
  const preferences=normalizePreferences({locale:'zh-Hans',appearance:'liquidGlass',selectedStyle:'mathBold',favoriteStyles:['sans','missing','sans',null,'mathBold'],escapeFormat:'swift',escapeMode:'broad',interleaveCharacter:'custom',interleaveCustom:'|',interleavePosition:'wordBoundaries',zalgoCount:7,zalgoPlacement:'prefix',zalgoSkipWhitespace:true,selectedOverlay:'underline',dakutenCategories:['emoji','unknown','emoji','whitespace'],fileLimitMiB:1.5,blurRadiusPx:2.7},'en');
  assert.deepEqual(preferences,{...DEFAULT_PREFERENCES,locale:'zh-Hans',appearance:'liquidGlass',selectedStyle:'mathBold',favoriteStyles:['sans','mathBold'],escapeFormat:'swift',escapeMode:'broad',interleaveCharacter:'custom',interleaveCustom:'|',interleavePosition:'wordBoundaries',zalgoCount:7,zalgoPlacement:'prefix',zalgoSkipWhitespace:true,selectedOverlay:'underline',dakutenCategories:['emoji','whitespace'],fileLimitMiB:1.5,blurRadiusPx:3});
  assert.deepEqual(normalizePreferences({favoriteStyles:[],dakutenCategories:[]},'en').dakutenCategories,[]);
});

test('styles that moved to Transformations leave the stored selection and favorites',()=>{
  const preferences=normalizePreferences({selectedStyle:'tag',favoriteStyles:['fullwidth','sans','tag']},'en');
  assert.equal(preferences.selectedStyle,DEFAULT_PREFERENCES.selectedStyle);
  assert.deepEqual(preferences.favoriteStyles,['sans']);
});

test('Han preferences retain regional terms only for supported directions',()=>{
  const restored = normalizePreferences({hanFrom:'tw',hanTo:'cn',hanRegionalTerms:true},'en');
  assert.equal(restored.hanFrom,'tw');
  assert.equal(restored.hanTo,'cn');
  assert.equal(restored.hanRegionalTerms,true);

  const unsupported = normalizePreferences({hanFrom:'jp',hanTo:'kr',hanRegionalTerms:true},'en');
  assert.equal(unsupported.hanFrom,'jp');
  assert.equal(unsupported.hanTo,'kr');
  assert.equal(unsupported.hanRegionalTerms,false);
  assert.deepEqual(normalizePreferences({hanFrom:'unknown',hanTo:null,hanRegionalTerms:'true'},'en'),DEFAULT_PREFERENCES);
});

test('numeric preferences stay within UI limits',()=>{
  assert.equal(normalizePreferences({zalgoCount:99,fileLimitMiB:101,blurRadiusPx:99},'en').zalgoCount,15);
  assert.equal(normalizePreferences({zalgoCount:-1,fileLimitMiB:-4,blurRadiusPx:-9},'en').fileLimitMiB,1);
  assert.equal(normalizePreferences({zalgoCount:4.9,fileLimitMiB:101,blurRadiusPx:99},'en').zalgoCount,4);
  assert.equal(normalizePreferences({fileLimitMiB:101},'en').fileLimitMiB,100);
  assert.equal(normalizePreferences({blurRadiusPx:99},'en').blurRadiusPx,42);
});

test('default and stored arrays are isolated between preference loads',()=>{
  const first=normalizePreferences(null,'en');const second=normalizePreferences(null,'en');
  first.favoriteStyles.push('mathBold');first.dakutenCategories.length=0;
  assert.deepEqual(second.favoriteStyles,[]);assert.deepEqual(second.dakutenCategories,DEFAULT_PREFERENCES.dakutenCategories);
  assert.deepEqual(DEFAULT_PREFERENCES.favoriteStyles,[]);
  const stored={favoriteStyles:['sans'],dakutenCategories:['emoji']};const restored=normalizePreferences(stored,'en');
  restored.favoriteStyles.push('mathBold');restored.dakutenCategories.push('whitespace');
  assert.deepEqual(stored,{favoriteStyles:['sans'],dakutenCategories:['emoji']});
});

test('an installed launch starts on the default design\'s light canvas',()=>{
  // The manifest holds one colour for every saved design and theme, so it follows the default, Snow Miku Light.
  const manifest=JSON.parse(readFileSync(new URL('../../public/manifest.webmanifest',import.meta.url),'utf8'));
  const startup=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
  assert.equal(DEFAULT_PREFERENCES.appearance,'snowMiku');
  assert.ok(startup.includes("'snow-miku':{light:'#fff8f0'"));
  assert.equal(manifest.background_color,'#fff8f0');
  assert.equal(manifest.theme_color,'#fff8f0');
});
