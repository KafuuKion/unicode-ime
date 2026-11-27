#!/usr/bin/env python3
"""Build the offline Han dictionaries from the vendored OpenCC and Korean tables."""

import argparse
import hashlib
import json
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data/han-conversion'
SWIFT = ROOT / 'Packages/UnicodeCore/Sources/UnicodeCore/Resources/HanConversion'
WEB = ROOT / 'Web/src/core/hanConversionRoutes.ts'
OPENCC_RELEASE = 'https://github.com/BYVoid/OpenCC/releases/tag/ver.1.4.1'
OPENCC_COMMIT = '81223ed87ae53283ef518e2deac34b7971f8a39e'
OPENCC_ARCHIVE_SHA256 = 'd4b94877c508a4774853f3b07330b3d25df00105c39dfba6ab9889d77946cc8a'
COMPATIBILITY_STAGE = 'cjkCompatibility'


def read_table(path):
    entries = {}
    preferences = {}
    for line in path.read_text(encoding='utf-8').splitlines():
        if line.startswith('# @reverse-prefer:'):
            key, *values = line.split(':', 1)[1].split()
            preferences[key] = values[0] if values else key
        elif line and not line.startswith('#'):
            key, values = line.split('\t')
            if key in entries:
                raise ValueError(f'Duplicate key {key} in {path.name}')
            entries[key] = values.split()
    return entries, preferences


def first_choices(entries):
    return {key: values[0] for key, values in entries.items()}


def reverse_choices(entries, preferences):
    reverse = defaultdict(list)
    for key, values in entries.items():
        for value in values:
            reverse[value].append(key)
    for key, preferred in preferences.items():
        if key not in reverse or preferred not in reverse[key]:
            raise ValueError(f'Invalid OpenCC reverse preference {key} -> {preferred}')
        reverse[key].remove(preferred)
        reverse[key].insert(0, preferred)
    return first_choices(reverse)


def apply(stage, text, maximum_length):
    result = []
    index = 0
    while index < len(text):
        for end in range(min(len(text), index + maximum_length), index, -1):
            key = text[index:end]
            if key in stage or end == index + 1:
                result.append(stage.get(key, key))
                index = end
                break
    return ''.join(result)


def is_han(char):
    return char == '〇' or unicodedata.name(char, '').startswith(
        ('CJK UNIFIED IDEOGRAPH-', 'CJK COMPATIBILITY IDEOGRAPH-')
    )


def orthographic_phrase(key, value, candidates):
    return len(key) == len(value) and all(
        left == right or right in candidates.get(left, ())
        for left, right in zip(key, value)
    )


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True)


def generate():
    upstream = SOURCE / 'opencc'
    raw = {table.stem: read_table(table) for table in sorted((upstream / 'dictionary').glob('*.txt'))}
    tables = {name: first_choices(entries) for name, (entries, _) in raw.items()}
    tw_reverse = reverse_choices(*raw['TWVariants'])
    hk_reverse = reverse_choices(*raw['HKVariants'])

    korean = SOURCE / 'korean'
    kr_first = first_choices(read_table(korean / 'korean-to-traditional.tsv')[0])
    kr_last = first_choices(read_table(korean / 'traditional-to-korean.tsv')[0])
    # The Korean audit uses Taiwan-facing traditional characters for some entries.
    # Convert those to the OpenCC pivot before applying a destination's preferences.
    kr_from = {key: tw_reverse.get(value, value) for key, value in kr_first.items()}
    kr_to = {tw_reverse.get(key, key): value for key, value in kr_last.items()} | kr_last

    def pivot(japanese):
        # 岩 is also a modern Japanese character in its own right. Keep the
        # separate 巖/巌 spelling from creating an 岩 -> 巌 target alias.
        if japanese == '巖':
            return japanese
        if japanese in kr_from:
            return kr_from[japanese]
        simplified = tables['TSCharacters'].get(japanese, japanese)
        choices = raw['STCharacters'][0].get(simplified, [simplified])
        # Preserve disambiguated old characters when simplification would collapse
        # distinct forms or an upstream regional table already handles the variant.
        if len(choices) == 1 and japanese not in tables['TWVariants'] and japanese not in tables['HKVariants']:
            return choices[0]
        return japanese

    jp_candidates = raw['JPShinjitaiCharacters'][0]
    jp_context_candidates = jp_candidates | {
        '予': [*jp_candidates['予'], '預'],
        '弁': [*jp_candidates['弁'], '辮'],
    }
    jp_context = {
        key: value for key, value in tables['JPShinjitaiPhrases'].items()
        if orthographic_phrase(key, value, jp_context_candidates)
    }
    jp_reverse = reverse_choices(*raw['JPShinjitaiCharacters'])
    # Where a historical variant was normalized at the pivot, keep the same
    # Shinjitai target available from the normal traditional form.
    jp_aliases = {pivot(key): value for key, value in jp_reverse.items()}
    jp_context_reverse = {''.join(map(pivot, value)): key for key, value in jp_context.items()}

    cn_last = tables['TSCharacters'] | tables['TSPhrases']
    max_ts_length = max(map(len, cn_last))
    for character_table, phrase_table in (('STCharacters', 'STPhrases'), ('TSCharacters', 'TSPhrases')):
        for key, value in tables[phrase_table].items():
            if not orthographic_phrase(key, value, raw[character_table][0]):
                raise ValueError(f'Unexpected non-orthographic phrase {key} -> {value} in {phrase_table}')

    projected = defaultdict(set)
    for name in ('TWPhrases', 'HKPhrases'):
        for traditional in tables[name]:
            simplified = apply(cn_last, traditional, max_ts_length)
            if (
                len(simplified) >= 3
                and all(map(is_han, simplified))
                and orthographic_phrase(simplified, traditional, raw['STCharacters'][0])
            ):
                projected[simplified].add(traditional)
    cn_context = {key: next(iter(values)) for key, values in projected.items() if len(values) == 1}

    stages = {
        COMPATIBILITY_STAGE: tables['CJK_Compatibility_Ideographs'],
        'cnToTraditional': tables['STCharacters'] | cn_context | tables['STPhrases'],
        'traditionalToCn': cn_last,
        'twToTraditional': tw_reverse | tables['TWVariantsRevPhrases'],
        'traditionalToTw': tables['TWVariants'] | tables['TWVariantsPhrases'],
        'hkToTraditional': hk_reverse | tables['HKVariantsRevPhrases'],
        'traditionalToHk': tables['HKVariants'] | tables['HKVariantsPhrases'],
        'jpToTraditional': {
            key: ''.join(map(pivot, value))
            for key, value in (tables['JPShinjitaiCharacters'] | jp_context).items()
        },
        'traditionalToJp': jp_context_reverse | jp_aliases | jp_reverse,
        'krToTraditional': kr_from,
        'traditionalToKr': kr_to,
    }
    stages['twTermsToTraditional'] = stages['twToTraditional'] | tables['TWPhrasesRev']
    stages['traditionalToTwTerms'] = stages['traditionalToTw'] | tables['TWPhrases']
    stages['hkTermsToTraditional'] = stages['hkToTraditional'] | tables['HKPhrasesRev']
    stages['traditionalToHkTerms'] = stages['traditionalToHk'] | tables['HKPhrases']

    for name, table in stages.items():
        if 'Terms' not in name and any(not all(map(is_han, key + value)) for key, value in table.items()):
            raise ValueError(f'Non-Han scalar in the glyph stage {name}')

    from_routes = {place: [COMPATIBILITY_STAGE, f'{place}ToTraditional'] for place in ('cn', 'tw', 'hk', 'jp', 'kr')}
    to_routes = {place: [f'traditionalTo{place.title()}'] for place in from_routes}
    from_terms = {place: [COMPATIBILITY_STAGE, f'{place}TermsToTraditional'] for place in ('tw', 'hk')}
    to_terms = {place: [f'traditionalTo{place.title()}Terms'] for place in ('tw', 'hk')}
    regional_routes = {
        f'{source}>{target}': from_terms.get(source, from_routes[source]) + to_terms.get(target, to_routes[target])
        for source in ('cn', 'tw', 'hk') for target in ('cn', 'tw', 'hk') if source != target
    }
    routes = {'from': from_routes, 'to': to_routes, 'regionalTerms': regional_routes}
    stage_json = {name: (dump(sorted(table.items())) + '\n').encode('utf-8') for name, table in stages.items()}
    stage_files = {
        name: f'{name}-{hashlib.sha256(data).hexdigest()[:16]}.json'
        for name, data in stage_json.items()
    }

    notice = (
        'Open Chinese Convert (OpenCC) dictionary data, ver.1.4.1\n'
        'Author: Carbo Kuo and OpenCC contributors\n'
        f'Source: {OPENCC_RELEASE}\n'
        'Modified for Unicode IME: default candidates, longest-match stages, regional routing,\n'
        'Japanese orthographic filtering, and pivot normalization.\n\n'
    ).encode() + (upstream / 'LICENSE').read_bytes()
    unicode_license = SOURCE / 'unicode-LICENSE.txt'
    notice += (
        '\n\nCJK Compatibility Ideographs data derived from UnicodeData.txt\n'
        'Source: https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt\n\n'
    ).encode() + unicode_license.read_bytes()
    manifest = {
        'opencc': {'release': OPENCC_RELEASE, 'commit': OPENCC_COMMIT, 'archiveSha256': OPENCC_ARCHIVE_SHA256},
        'sources': {
            path.relative_to(SOURCE).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
            for path in sorted(upstream.glob('*/*')) + [upstream / 'LICENSE', unicode_license] + sorted(korean.glob('*.tsv'))
        },
        'counts': {name: len(table) for name, table in stages.items()},
    }
    yield SOURCE / 'manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + '\n'
    web_routes = json.dumps(routes | {'stageFiles': stage_files}, ensure_ascii=False, indent=2, sort_keys=True)
    yield WEB, (
        '// Generated by scripts/generate-han-conversion.py. See OpenCC-LICENSE.txt.\n'
        "import type { HanRegion } from './han.js';\n\n"
        'interface HanConversionRoutes {\n'
        '  readonly from: Readonly<Record<HanRegion, readonly string[]>>;\n'
        '  readonly to: Readonly<Record<HanRegion, readonly string[]>>;\n'
        '  readonly regionalTerms: Readonly<Partial<Record<`${HanRegion}>${HanRegion}`, readonly string[]>>>;\n'
        '  readonly stageFiles: Readonly<Record<string, string>>;\n'
        '}\n\n'
        f'const routes: HanConversionRoutes = {web_routes};\n\n'
        'export default routes;\n'
    )
    yield SWIFT / 'OpenCC-LICENSE.txt', notice
    yield SWIFT / 'routes.json', dump(routes | {'stageFiles': stage_files}) + '\n'
    for name, data in stage_json.items():
        yield SWIFT / f'{name}.json', data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='verify that the generated files are current')
    args = parser.parse_args()

    dirty = []
    for path, content in generate():
        data = content.encode('utf-8') if isinstance(content, str) else content
        if args.check:
            if not path.is_file() or path.read_bytes() != data:
                dirty.append(path.relative_to(ROOT))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    for path in dirty:
        print(f'Outdated generated resource: {path}', file=sys.stderr)
    return bool(dirty)


if __name__ == '__main__':
    sys.exit(main())
