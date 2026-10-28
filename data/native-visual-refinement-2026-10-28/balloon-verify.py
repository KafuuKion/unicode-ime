#!/usr/bin/env python3
"""Compile and run native card-balloon bounds against Web's SVG contain geometry."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import subprocess
import tempfile

root = Path(__file__).resolve().parents[2]
folder = root / "data/native-visual-refinement-2026-10-28"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--module-cache", default=os.environ.get("UNICODE_IME_MODULE_CACHE"), help="Optional existing Swift module cache")
args = parser.parse_args()
scratch = Path(tempfile.mkdtemp(prefix="unicode-ime-balloon-bounds-"))
cache = Path(args.module_cache) if args.module_cache else scratch / "modules"
sdk = subprocess.check_output(["xcrun", "--show-sdk-path"], text=True).strip()
products = ["Shared/SnowArtwork.swift", "Shared/SnowBalloon.swift", "data/native-visual-refinement-2026-10-28/balloon-probe.swift"]
command = ["swiftc", "-target", "arm64-apple-macos26.5", "-sdk", sdk, "-module-cache-path", str(cache), *products, "-o", str(scratch / "probe")]
compiled = subprocess.run(command, cwd=root, capture_output=True, text=True)
(folder / "balloon-compiler.log").write_text(compiled.stdout + compiled.stderr)
if compiled.returncode:
    raise SystemExit(compiled.stdout + compiled.stderr)
result = subprocess.run([str(scratch / "probe"), str(root / "Web/local-art/snow-miku/sweets.json")], cwd=root, capture_output=True, text=True)
if result.returncode:
    raise SystemExit(result.stdout + result.stderr)
report = json.loads(result.stdout)
report["sourceSHA256"] = {path: hashlib.sha256((root / path).read_bytes()).hexdigest() for path in products + ["Web/src/designs/snowMiku/art.ts", "Web/src/designs/snowMiku/scenery.css", "Unicode IME/HostSnowScenery.swift", "data/native-visual-refinement-2026-10-28/balloon-verify.py"]}
local_input = root / "Web/local-art/snow-miku/sweets.json"
report["optionalLocalInput"] = {"path": "Web/local-art/snow-miku/sweets.json", "sha256": hashlib.sha256(local_input.read_bytes()).hexdigest()} if local_input.exists() else None
report["compilerExit"] = compiled.returncode
report["probeExit"] = result.returncode
report["date"] = "2026-10-28"
(folder / "balloon-bounds.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps({key: report[key] for key in ["shapeCount", "caseCount", "localSweetShapesIncluded", "legacyClippedShapes", "allPaintAndRotatedSVGViewportsInsideCanvas"]}, ensure_ascii=False, indent=2))
