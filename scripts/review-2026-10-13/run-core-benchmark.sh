#!/bin/bash
set -euo pipefail
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUILD_DIR="$(mktemp -d /tmp/unicode-ime-core-benchmark.XXXXXX)"
mkdir -p "$PROJECT_ROOT/data/review-2026-10-13"
swiftc -O -module-cache-path "$BUILD_DIR/module-cache" "$PROJECT_ROOT"/Packages/UnicodeCore/Sources/UnicodeCore/*.swift "$PROJECT_ROOT/scripts/review-2026-10-13/core-benchmark/main.swift" -o "$BUILD_DIR/core-benchmark"
"$BUILD_DIR/core-benchmark" | tee "$PROJECT_ROOT/data/review-2026-10-13/core-benchmark.txt"
