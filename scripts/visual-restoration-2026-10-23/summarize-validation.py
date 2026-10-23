#!/usr/bin/env python3
"""Summarize recorded browser observations and fingerprint the built assets."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
data = root / 'data/visual-restoration-2026-10-23'
observations = json.loads((data / 'browser-observations.json').read_text())['observations']
by_name = {entry['state']: entry for entry in observations}
accepted_states = ['phone-options-dark', 'phone-options-light-settled', 'phone-320', 'tablet-768', 'desktop-dark-settled', 'desktop-light-final']
geometry = []
for name in accepted_states:
    item = by_name[name]
    checks = {key: item[key] for key in ['noHorizontalOverflow', 'dockAboveShelf', 'dockActionsInOneRow', 'utilityTargets44']}
    assert all(checks.values()), (name, checks)
    geometry.append({'state': name, 'viewport': item['viewport'], **checks})
for name in ['phone-reduced-transparency-final', 'desktop-forced-colors-final']:
    item = by_name[name]
    for selector in ['.editor-card', '.toolbar', '.toolbar .icon-button', '.result-dock', '.action-copy']:
        assert item['materials'][selector]['backdropFilter'] == 'none', (name, selector)
assert by_name['phone-reduced-motion']['materials']['.settings']['transitionDuration'] == '0s'
assert (root / 'Web/src/styles.css').read_bytes() == (root / 'Web/dist/styles.css').read_bytes()
assets = ['styles.css', 'index.html', 'service-worker.js']
summary = {
    'date': '2026-10-23', 'scope': 'Web visual materials', 'passed': True,
    'unitChecks': json.loads((data / 'checks.json').read_text())['commands'],
    'build': {'command': 'npm run --ignore-scripts build', 'workingDirectory': 'Web', 'exitCode': 0, 'log': 'build.log', 'note': 'Skipped prebuild deletion; previous dist was moved to __deprecated before the initial build.'},
    'browser': {'engine': 'Codex in-app Chromium browser', 'geometry': geometry, 'reducedTransparency': 'opaque materials and no blur verified', 'forcedColors': 'opaque system surfaces and no blur verified; final desktop screenshot retained', 'reducedMotion': 'settings transition disabled', 'blurPreference': {'valuesCheckedPx': [0, 14, 42], 'cardMultiplier': 0.8, 'controlMultiplier': 0.6}, 'layers': 'Full Result remains open under Settings; navigation stays above both', 'consoleErrorsOrWarnings': 0},
    'observationNotes': ['phone-dark was captured during the dock entrance scale animation, temporarily reducing its measured 44px target to less than 44px. Settled phone and desktop measurements passed. Intermediate observations are retained.'],
    'staticOnly': ['No-backdrop-filter fallback inspected in source; not a separate unsupported browser runtime.'],
    'notCovered': ['Physical iPhone/PWA visual acceptance', 'Safari/Firefox rendering', 'Native Swift app and keyboard'],
    'builtSHA256': {name: hashlib.sha256((root / 'Web/dist' / name).read_bytes()).hexdigest() for name in assets},
    'remotePushOrDeployment': False,
}
(data / 'validation-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
print('Recorded geometry, accessibility media states and built CSS checks passed.')
