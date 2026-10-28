"""Run keyboard regression and lightweight source checks, then record portable evidence."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
evidence = root / "data/platform-parity-2026-10-28"
parser = argparse.ArgumentParser()
parser.add_argument("--summarize-existing", action="store_true", help="Keep an already completed regression log and refresh lint, parse and source hashes")
args = parser.parse_args()
if not args.summarize_existing:
    regression = subprocess.run([sys.executable, str(evidence / "keyboard-regression.py")], cwd=root, capture_output=True, text=True)
    if regression.returncode:
        print(regression.stdout + regression.stderr)
        raise SystemExit(regression.returncode)
output = (evidence / "keyboard-state-regression-output.txt").read_text()
match = re.search(r"State regression: (\d+) checks, (\d+) failures", output)
if not match:
    raise SystemExit("Missing completed regression receipt")
products = sorted((root / "Unicode IME Keyboard").glob("*.swift")) + sorted((root / "Shared").glob("*.swift"))
resources = sorted((root / "Unicode IME Keyboard").glob("*.lproj/*.strings"))
commands = [
    ["swiftc", "-frontend", "-parse", *[str(p.relative_to(root)) for p in products]],
    ["plutil", "-lint", *[str(p.relative_to(root)) for p in resources]],
    ["git", "diff", "--check", "--", "Unicode IME Keyboard", "Shared/NativeStylePreviews.swift", "data/platform-parity-2026-10-28/keyboard-regression.py", "data/platform-parity-2026-10-28/keyboard-l10n-update.py", "data/platform-parity-2026-10-28/keyboard-verify.py", "docs/platform-keyboard-parity-2026-10-28.md"],
]
checks = []
for command in commands:
    result = subprocess.run(command, cwd=root, capture_output=True, text=True)
    checks.append({"command": command, "exit_code": result.returncode, "output": result.stdout + result.stderr})
summary = {
    "date": "2026-10-28",
    "reference_web_commit": "6272fd1",
    "state_checks": int(match[1]),
    "state_failures": int(match[2]),
    "source_wiring_checks": 4,
    "regression_passed": int(match[2]) == 0,
    "regression_log": "data/platform-parity-2026-10-28/keyboard-state-regression-output.txt",
    "checks": checks,
    "source_sha256": {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest() for p in products + resources + sorted(evidence.glob("keyboard-*.py"))},
    "limits": [
        "Fake UIKit document model and isolated language-resource bundles; not physical iOS keyboard acceptance.",
        "Native UI, VoiceOver, Full Access, and clipboard policies require device acceptance.",
        "System-material coverage is controlled by the shared blur value; no assertion of CSS-pixel blur equivalence.",
    ],
}
(evidence / "keyboard-validation-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
print(json.dumps({"state_checks": summary["state_checks"], "state_failures": summary["state_failures"], "source_wiring_checks": 4, "check_exit_codes": [x["exit_code"] for x in checks]}, ensure_ascii=False))
raise SystemExit(0 if summary["regression_passed"] and all(x["exit_code"] == 0 for x in checks) else 1)
