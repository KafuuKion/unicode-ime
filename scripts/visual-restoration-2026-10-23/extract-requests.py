#!/usr/bin/env python3
"""Extract the project's original visual requests without copying a full private chat."""
import argparse
import hashlib
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('source', type=Path, help='Original project Kiro messages.jsonl')
parser.add_argument('--output', type=Path, default=Path('data/visual-restoration-2026-10-23/original-visual-requests.json'))
args = parser.parse_args()
selected = {4915, 5690, 6636, 6845, 7260, 7517, 7693, 8071, 8374, 8744, 8911, 9010, 9128}
raw = args.source.read_bytes()
requests = []
# Split only LF: Python splitlines() also treats Unicode separators inside JSON strings as newlines.
for number, line in enumerate(raw.split(b'\n'), 1):
    if number not in selected:
        continue
    item = json.loads(line)
    assert item['payload']['type'] == 'user', number
    requests.append({'line': number, 'messageId': item['id'], 'timestampUTC': item['timestamp'], 'text': item['payload']['content']})
assert len(requests) == len(selected)
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps({'sourceKind': 'original-project-Kiro-user-messages', 'sourceSessionId': 'sess_cc2188c0-5a5e-432e-aa34-3acc89534a35', 'sourceSHA256': hashlib.sha256(raw).hexdigest(), 'requests': requests}, ensure_ascii=False, indent=2) + '\n')
