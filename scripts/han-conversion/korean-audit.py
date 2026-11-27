#!/usr/bin/env python3
"""Validate the curated Korean Hanja tables and emit per-row source evidence."""

import argparse
from hashlib import sha256
from pathlib import Path
import re
import sys
from unicodedata import name
from zipfile import ZipFile


DATA = Path(__file__).resolve().parents[2] / "data/han-conversion/korean"
UNIHAN_SHA256 = "f7a48b2b545acfaa77b2d607ae28747404ce02baefee16396c5d2d7a8ef34b5e"
VARIANTS = {"kSemanticVariant", "kZVariant", "kSimplifiedVariant", "kTraditionalVariant"}
DICTIONARY = "https://dict.variants.moe.edu.tw/dictView.jsp?ID="
MANUAL_VARIANTS = {
    ("偽", "僞"): "1636",
    ("慎", "愼"): "15521",
    ("既", "旣"): "19555",
    ("概", "槪"): "21635",
    ("污", "汚"): "-61542",
    ("清", "淸"): "24026",
    ("青", "靑"): "-49776",
}


def read_table(filename):
    result = {}
    for index, line in enumerate((DATA / filename).read_text(encoding="utf-8").splitlines(), 1):
        fields = line.split("\t")
        if len(fields) != 2 or any(
            len(char) != 1 or not name(char, "").startswith("CJK UNIFIED IDEOGRAPH-")
            for char in fields
        ):
            raise ValueError(f"{filename}:{index}: expected two unified ideographs")
        source, target = fields
        if source == target or (result and source <= next(reversed(result))):
            raise ValueError(f"{filename}:{index}: identity, duplicate, or out-of-order entry")
        result[source] = target
    return result


def unihan_rows(archive, section):
    with archive.open(f"Unihan_{section}.txt") as stream:
        for raw_line in stream:
            if raw_line.startswith(b"U+"):
                scalar, field, value = raw_line.decode("utf-8").rstrip("\n").split("\t")
                yield chr(int(scalar[2:], 16)), field, value


def read_education_pages(path):
    text = path.read_text(encoding="utf-8")
    blocks = re.split(r"^### (\d+)\n", text, flags=re.MULTILINE)
    pages = {int(number): content for number, content in zip(blocks[1::2], blocks[2::2])}
    if set(pages) != set(range(50, 63)):
        raise ValueError("expected the complete curriculum reference section on pages 50–62")
    return pages


def validate(path, pages):
    if sha256(path.read_bytes()).hexdigest() != UNIHAN_SHA256:
        raise ValueError("expected the official Unicode 17.0.0 Unihan.zip")
    forward = read_table("traditional-to-korean.tsv")
    reverse = read_table("korean-to-traditional.tsv")
    if set(forward).intersection(forward.values()) or set(reverse).intersection(reverse.values()):
        raise ValueError("regional substitutions must not chain")
    canonical = {target: source for source, target in forward.items() if source not in {"汙", "溼"}}
    if reverse != canonical:
        raise ValueError("reverse table does not match the reviewed canonical choices")

    with ZipFile(path) as archive:
        education = {
            char: year
            for char, field, year in unihan_rows(archive, "OtherMappings")
            if field == "kKoreanEducationHanja"
        }
        if len(education) != 1800:
            raise ValueError("unexpected Korean education repertoire size")
        source_codes = {
            (char, field): value
            for char, field, value in unihan_rows(archive, "IRGSources")
            if (field == "kIRG_TSource" and char in forward)
            or (field == "kIRG_KSource" and char in forward.values())
        }
        pairs = set(forward.items())
        variant_codes = {pair: set() for pair in pairs}
        for char, field, value in unihan_rows(archive, "Variants"):
            if field in VARIANTS:
                for scalar in re.findall(r"U\+[0-9A-F]+", value):
                    other = chr(int(scalar[2:], 16))
                    for pair in [(char, other), (other, char)]:
                        if pair in pairs:
                            variant_codes[pair].add(field)

    rows = [("traditional", "korean", "traditional_CNS_source", "korean_education_year",
             "korean_IRG_source", "korean_curriculum_page", "Unihan_variant_properties",
             "other_variant_evidence", "reverse")]
    for source, target in forward.items():
        t_source = source_codes.get((source, "kIRG_TSource"), "")
        if source in education or target not in education or not t_source.startswith("T1-"):
            raise ValueError(f"{source} → {target}: unexpected education or CNS membership")
        korean_pages = [str(page) for page, content in pages.items() if target in content]
        if not korean_pages or any(source in content for content in pages.values()):
            raise ValueError(f"{source} → {target}: unexpected curriculum reference membership")
        properties = variant_codes[source, target]
        manual = MANUAL_VARIANTS.get((source, target))
        if not (properties or manual):
            raise ValueError(f"{source} → {target}: missing variant evidence")
        rows.append((source, target, t_source, education[target],
                     source_codes.get((target, "kIRG_KSource"), ""), ",".join(korean_pages),
                     ",".join(sorted(properties)),
                     DICTIONARY + manual if manual else "", reverse.get(target, target)))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("unihan", type=Path, help="official Unicode 17.0.0 Unihan.zip")
    parser.add_argument("curriculum_pages", type=Path, help="output of korean-education-pages.swift")
    args = parser.parse_args()
    try:
        rows = validate(args.unihan, read_education_pages(args.curriculum_pages))
    except (OSError, ValueError) as error:
        sys.exit(str(error))
    for row in rows:
        print("\t".join(row))


if __name__ == "__main__":
    main()
