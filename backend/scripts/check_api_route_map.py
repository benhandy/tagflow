"""Fail when a live API route is missing from docs/api-route-map.md."""

import re
from pathlib import Path

from main import app

root = Path(__file__).resolve().parents[2]
route_map = (root / "docs" / "api-route-map.md").read_text()
documented = {
    (method, path)
    for method, path in re.findall(
        r"`(GET|POST|PUT|PATCH|DELETE) (/api/[^`]*)`", route_map
    )
}
actual = {
    (method.upper(), path)
    for path, operations in app.openapi()["paths"].items()
    if path.startswith("/api/")
    for method in operations
    if method.upper() in {"GET", "POST", "PUT", "PATCH", "DELETE"}
}

missing = sorted(actual - documented)
stale = sorted(documented - actual)
if missing or stale:
    for method, path in missing:
        print(f"Missing from docs/api-route-map.md: {method} {path}")
    for method, path in stale:
        print(f"No longer in the API: {method} {path}")
    raise SystemExit(1)

print(f"API route map is current ({len(actual)} routes).")
