#!/usr/bin/env python3
"""Recheck retained project archives against their original recovery manifest."""
import hashlib
import json
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parents[2]
manifest = json.loads((root / "data/maintenance-2026-10-28/archive-manifest.json").read_text())
results = []
for group in manifest["groups"]:
    path = root / group["archive"]
    assert hashlib.sha256(path.read_bytes()).hexdigest() == group["archiveSHA256"]
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        for item in group["files"]:
            content = archive.read(item["path"])
            assert len(content) == item["bytes"]
            assert hashlib.sha256(content).hexdigest() == item["sha256"], item["path"]
    results.append({"archive": group["archive"], "files": len(group["files"]), "passed": True})
result = {"archives": results, "files": sum(item["files"] for item in results), "passed": True}
(root / "data/maintenance-2026-10-28/archive-integrity-final.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
