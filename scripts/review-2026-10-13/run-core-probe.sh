#!/bin/bash
set -euo pipefail
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUILD_DIR="$(mktemp -d /tmp/unicode-ime-core-probe.XXXXXX)"
mkdir -p "$PROJECT_ROOT/data/review-2026-10-13/core-probe"
swiftc -O -module-cache-path "$BUILD_DIR/module-cache" "$PROJECT_ROOT/Packages/UnicodeCore/Sources/UnicodeCore/UnicodeConversionError.swift" "$PROJECT_ROOT/Packages/UnicodeCore/Sources/UnicodeCore/UnicodeEscapeConverter.swift" "$PROJECT_ROOT/Packages/UnicodeCore/Sources/UnicodeCore/Punycode.swift" "$PROJECT_ROOT/Packages/UnicodeCore/Sources/UnicodeCore/IDNConverter.swift" "$PROJECT_ROOT/Packages/UnicodeCore/Sources/UnicodeCore/BrailleMappings.swift" "$PROJECT_ROOT/scripts/review-2026-10-13/core-probe/main.swift" -o "$BUILD_DIR/core-probe"
"$BUILD_DIR/core-probe" | tee "$PROJECT_ROOT/data/review-2026-10-13/core-probe/output.txt"
