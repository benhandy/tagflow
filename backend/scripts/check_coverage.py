"""Report the initial coverage target as a warning without failing CI."""

import json
from pathlib import Path

SOFT_TARGET = 20.0
coverage_file = Path("coverage.json")
if not coverage_file.exists():
    raise SystemExit("Coverage report is missing; run pytest with --cov-report=json.")

percent = json.loads(coverage_file.read_text())["totals"]["percent_covered"]
print(f"Backend coverage: {percent:.1f}% (informational target: {SOFT_TARGET:.0f}%)")
if percent < SOFT_TARGET:
    print(f"::warning::Coverage is below the soft {SOFT_TARGET:.0f}% target.")
