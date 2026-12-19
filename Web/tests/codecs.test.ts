import test from 'node:test';
import assert from 'node:assert/strict';
import { CODECS, decodeBase64, decodeEmoji, encodeBase64, encodeEmoji, isEmojiCarrier } from '../src/core/codecs.js';
import { fromTagCharacters, toTagCharacters } from '../src/core/tag.js';
import { AppModel } from '../src/state/model.js';
import { normalizePreferences } from '../src/state/preferences.js';
import { computeResult } from '../src/ui/result.js';
import { LOCALE_IDS, messages } from '../src/localization.js';

test('UTF-8 Base64 and Base64url match the Swift vectors, including a literal BOM', () => {
  const vectors = [
    ['', '', ''], ['f', 'Zg==', 'Zg'], ['fo', 'Zm8=', 'Zm8'], ['foo', 'Zm9v', 'Zm9v'],
    ['🫠', '8J+roA==', '8J-roA'], ['\u{10FFFF}', '9I+/vw==', '9I-_vw'],
    ['\uFEFFe\u0301你\0', '77u/ZcyB5L2gAA==', '77u_ZcyB5L2gAA'],
  ] as const;
  for (const [input, standard, urlSafe] of vectors) {
    assert.equal(encodeBase64(input), standard);
    assert.equal(encodeBase64(input, true), urlSafe);
    assert.equal(decodeBase64(standard), input);
    assert.equal(decodeBase64(urlSafe), input);
  }
  assert.equal(decodeBase64('\tZ g=\r=\n'), 'f');
  assert.equal(decodeBase64('9I-_vw=='), '\u{10FFFF}');
  const long = '😆雪🍎'.repeat(20000);
  assert.equal(decodeBase64(encodeBase64(long)), long);
});

test('Base64 rejects mixed alphabets, padding errors, invalid UTF-8 and noncanonical trailing bits', () => {
  for (const input of ['Z', '=', 'Zg=', 'Zg===', 'Zm9v=', '=Zg=', 'Z=g=', 'Zg==A', 'Zg$=', 'Zg\u00a0', 'Zg\v',
    'Zh==', 'Zh', 'Zm9=', 'Zm9', '9I+_vw==', '9I-/vw==']) {
    assert.throws(() => decodeBase64(input), /Invalid Base64/);
  }
  for (const input of ['/w==', '/w', 'wK8=', '7aCA', '8J8=']) assert.throws(() => decodeBase64(input), /UTF-8/);
});

test('Tag decodes only printable ASCII and preserves unrelated scalars', () => {
  assert.equal(fromTagCharacters('\u{E0001}\u{E001F}\u{E0020}你\u{E0041}\u{E007E}\u{E007F}'), '\u{E0001}\u{E001F} 你A~\u{E007F}');
  assert.equal(fromTagCharacters(toTagCharacters('~abc 123 中😀')), '~abc 123 中😀');
});

test('Emoji supports the published Paul Butler and Bad Apple byte mappings', () => {
  assert.equal(encodeEmoji('hello', '😊'), '😊\u{E0158}\u{E0155}\u{E015C}\u{E015C}\u{E015F}');
  assert.equal(decodeEmoji('😊\u{E0158}\u{E0155}\u{E015C}\u{E015C}\u{E015F}'), 'hello');
  assert.equal(encodeEmoji('\nA', '🍎', true), '🍎\uFE0A\u{E0141}');
  assert.equal(decodeEmoji('🍎\uFE0A\u{E0141}', true), '\nA');
  assert.equal(encodeEmoji('', ''), '');
  assert.equal(decodeEmoji(''), '');
});

test('Emoji round-trips joined carriers, presentation selectors, flags, UTF-8, and leading byte 0x0F', () => {
  for (const carrier of ['🍎', '❤', '❤️', '👩🏽‍💻', '🏳️‍🌈', '👨‍👩‍👧‍👦', '🇨🇳', '#️⃣', '*⃣', '👍🏿',
    '🏴\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}']) {
    for (const input of ['\uFEFFe\u0301你😀\0\x0F', '\x0F', '\x0F\x0FA', '\n雪❤️', '🎈'.repeat(500)]) {
      for (const badApple of [false, true]) {
        const encoded = encodeEmoji(input, carrier, badApple);
        assert.ok(encoded.startsWith(carrier));
        assert.equal(decodeEmoji(encoded, badApple), input);
      }
    }
  }
});

test('Only a single carrier is accepted, and an ordinary emoji does not decode to hidden text', () => {
  for (const carrier of ['', ' A', '1', '#', '1️', '🏽', '🇨', '🇨🇳🇯', '❤︎', '😀😀', '😀\u0301', '😀🏽',
    '😀\u200D', '😀\u{E0158}', '❤\uFE0F\uFE0F', '🏴\u{E0067}\u{E0062}\u{E007F}']) {
    assert.equal(isEmojiCarrier(carrier), false);
    assert.throws(() => encodeEmoji('x', carrier), /single emoji/);
  }
  for (const invalid of ['A\u{E0158}', '😀😀\u{E0158}', '\uFE01', '😀\u{E0158}x', '😀\u{E0158}\u200D💻\u{E0158}']) {
    assert.throws(() => decodeEmoji(invalid), /single emoji/);
  }
  for (const missing of ['😀', '❤️', '🇨🇳\uFE0F\uFE01', '😀\u{E01F0}', '😀\u{E01FF}']) {
    assert.throws(() => decodeEmoji(missing), /No hidden text/);
  }
  assert.throws(() => decodeEmoji('🍎\u{E010F}', true), /No hidden text/);
  assert.throws(() => decodeEmoji('😀\u{E01EF}'), /UTF-8/);
});

test('All nine tools work on selections, name both directions and keep undo history exact', () => {
  const model = new AppModel();
  model.activeSection = 'escapes';
  const examples = { unicode:'a雪', text:'文🙂', json:'A\n雪', base64:'你好🎈', idn:'bücher.de', braille:'Hello 42!', tag:'Hi雪', percent:'雪❄️', emoji:'周末🎉' };
  assert.deepEqual(CODECS, Object.keys(examples));
  for (const codec of CODECS) {
    const input = examples[codec];
    model.selectedCodec = codec;
    model.codecDirection = 'encode';
    model.replaceDraft('', 'Clear');
    assert.equal(computeResult(model, 'en').error, null);
    model.replaceDraft('[' + input + ']', 'Edit');
    model.setSelection(1, input.length + 1);
    const result = computeResult(model, 'zh-Hans');
    assert.equal(result.scope, 'selection');
    assert.equal(result.error, null);
    assert.ok(result.output !== input);
    assert.equal(result.tagCount, codec === 'tag' ? 2 : null);
    assert.ok(result.operation.endsWith('编码'));
    model.replaceTarget(result.output, 'Replace');
    assert.equal(model.draft, '[' + result.output + ']');
    model.setSelection(1, result.output.length + 1);
    model.codecDirection = 'decode';
    for (const locale of LOCALE_IDS) {
      const decoded = computeResult(model, locale);
      assert.equal(decoded.error, null);
      assert.equal(decoded.tagCount, null);
      assert.equal(decoded.output, input);
      assert.ok(decoded.operation.includes(codec === 'text' ? 'UTF-8' : messages(locale).codecs[codec]));
      assert.ok(decoded.operation.includes(messages(locale).ui.decode));
    }
    model.undo();
    assert.equal(model.draft, '[' + input + ']');
  }
});

test('Failed decoding preserves input, preferences restore only valid carriers, decoding ignores the carrier field', () => {
  const model = new AppModel();
  model.activeSection = 'escapes';
  model.selectedCodec = 'base64';
  model.codecDirection = 'decode';
  model.replaceDraft('Zg=', 'Edit');
  const result = computeResult(model, 'zh-Hans');
  assert.equal(result.error, 'Base64格式有误。');
  assert.equal(result.output, 'Zg=');
  assert.equal(model.draft, 'Zg=');
  const stored = normalizePreferences({ emojiCarrier:'👩🏽‍💻', badApple:true, base64URLSafe:true }, 'en');
  assert.equal(stored.emojiCarrier, '👩🏽‍💻');
  assert.ok(stored.badApple && stored.base64URLSafe);
  assert.equal(normalizePreferences({emojiCarrier:'👩🏽‍💻👋'}, 'en').emojiCarrier, '🍎');
  model.emojiCarrier = '';
  model.selectedCodec = 'emoji';
  model.replaceDraft(encodeEmoji('Hello', '🌙'), 'Edit');
  assert.equal(computeResult(model, 'en').output, 'Hello');
});
