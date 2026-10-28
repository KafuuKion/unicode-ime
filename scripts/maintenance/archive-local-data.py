#!/usr/bin/env python3
"""Move legacy local evidence into tested ZIP archives; restore a file on demand."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[2]
ARCHIVES = Path("__deprecated/storage-2026-10-28")
REPORT = Path("data/maintenance-2026-10-28/archive-manifest.json")


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def inventory(paths: list[Path]) -> list[dict]:
    files = []
    for path in paths:
        source = ROOT / path
        for item in sorted(source.rglob("*") if source.is_dir() else [source]):
            if item.is_file() and not item.is_symlink():
                files.append({"path": str(item.relative_to(ROOT)), "bytes": item.stat().st_size, "sha256": digest(item.read_bytes())})
    return files


def plan() -> dict:
    raw = subprocess.check_output(["git", "ls-files", "--others", "--exclude-standard", "-z", "--", "data"], cwd=ROOT)
    groups = {
        "legacy-web-tests.zip": [Path("Web/.test-dist")],
        "legacy-ai-logs.zip": [p.relative_to(ROOT) for p in sorted((ROOT / ".git/ai/working_logs").glob("old-*")) if (p / ".archived_at").exists() and (p / ".committed_as").exists()],
        "raw-evidence.zip": [Path(p.decode()) for p in raw.split(b"\0") if p and not p.startswith(b"data/maintenance-2026-10-28/") and not p.startswith(b"data/platform-parity-2026-10-28/")],
    }
    return {"baseline": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(), "groups": [{"archive": str(ARCHIVES / name), "sources": [str(p) for p in paths], "files": inventory(paths)} for name, paths in groups.items()]}


def archive(manifest: dict) -> None:
    # ZIP's move mode first validates the completed archive (-T), then moves its sources.
    # Every file remains recoverable under its original project-relative path.
    for group in manifest["groups"]:
        target = ROOT / group["archive"]
        if target.exists():
            raise SystemExit(f"Refusing to overwrite {group['archive']}")
        target.parent.mkdir(parents=True, exist_ok=True)
        if not group["files"]:
            continue
        subprocess.run(["zip", "-q", "-r", "-T", "-m", str(target), *group["sources"]], cwd=ROOT, check=True)
        with zipfile.ZipFile(target) as source:
            assert source.testzip() is None
            for item in group["files"]:
                assert digest(source.read(item["path"])) == item["sha256"], item["path"]
        group["archiveBytes"] = target.stat().st_size
        group["archiveSHA256"] = digest(target.read_bytes())
        group["verified"] = True
        (ROOT / REPORT).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


def restore(member: str) -> None:
    manifest = json.loads((ROOT / REPORT).read_text())
    for group in manifest["groups"]:
        entry = next((item for item in group["files"] if item["path"] == member), None)
        if entry:
            target = ROOT / member
            if target.exists():
                raise SystemExit("Refusing to overwrite an existing file")
            with zipfile.ZipFile(ROOT / group["archive"]) as source:
                data = source.read(member)
            assert digest(data) == entry["sha256"]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            print(f"Restored {member}")
            return
    raise SystemExit("File is not in the archive manifest")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--plan", action="store_true")
    mode.add_argument("--archive", action="store_true")
    mode.add_argument("--restore", metavar="PROJECT_RELATIVE_FILE")
    args = parser.parse_args()
    if args.restore:
        restore(args.restore)
    elif args.plan:
        if (ROOT / REPORT).exists():
            previous = json.loads((ROOT / REPORT).read_text())
            if any(group.get("verified") for group in previous.get("groups", [])):
                raise SystemExit("A verified archive manifest already exists; refusing to replace its recovery map")
        data = plan()
        (ROOT / REPORT).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / REPORT).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
        print(json.dumps([{ "archive": g["archive"], "files": len(g["files"]), "sourceBytes": sum(f["bytes"] for f in g["files"]) } for g in data["groups"]], indent=2))
    else:
        archive(json.loads((ROOT / REPORT).read_text()))
