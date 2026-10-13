#!/bin/bash
set -euo pipefail
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$PROJECT_ROOT"
FILES=(Packages/UnicodeCore/Sources/UnicodeCore/UnicodeEscapeConverter.swift Packages/UnicodeCore/Sources/UnicodeCore/IDNConverter.swift Packages/UnicodeCore/Tests/UnicodeCoreTests/UnicodeEscapeConverterTests.swift Packages/UnicodeCore/Tests/UnicodeCoreTests/IDNConverterTests.swift Web/src/core/escapes.ts Web/src/core/idn.ts Web/tests/conversions.test.ts)
mkdir -p data/implementation-2026-10-13
if git diff --check -- "${FILES[@]}" > data/implementation-2026-10-13/core-static-check.txt 2>&1; then
    printf '%s\n' 'git diff --check: passed for the seven core implementation/test files.' >> data/implementation-2026-10-13/core-static-check.txt
else
    cat data/implementation-2026-10-13/core-static-check.txt
    exit 1
fi
cat data/implementation-2026-10-13/core-static-check.txt
