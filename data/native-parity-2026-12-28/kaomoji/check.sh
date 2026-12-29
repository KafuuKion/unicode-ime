#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
directory=data/native-parity-2026-12-28/kaomoji
scratch=$(mktemp -d "${TMPDIR:-/tmp}/ime-kaomoji.XXXXXX")
echo "Temporary build: $scratch"

node Packages/UnicodeCore/KaomojiResources.mjs --check
node "$directory/reference.mjs" "$scratch"
cp -R Packages/UnicodeCore/Sources/UnicodeCore/Resources/Kaomoji "$scratch/"
swiftc -O -module-cache-path "$scratch/ModuleCache" \
    Packages/UnicodeCore/Sources/UnicodeCore/KaomojiLibrary.swift \
    "$directory/main.swift" -o "$scratch/check"
"$scratch/check"
