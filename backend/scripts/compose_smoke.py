"""Verify Compose startup, sign-in, and synthetic project access."""

import json
import os
from urllib.parse import urlencode
from urllib.request import Request, urlopen

base_url = "http://127.0.0.1:8000"
with urlopen(f"{base_url}/health/ready", timeout=5) as response:
    if response.status != 200 or json.load(response).get("status") != "ready":
        raise SystemExit("The API did not report ready after Compose startup.")

login = Request(
    f"{base_url}/api/v1/auth/token",
    data=urlencode(
        {
            "username": "annotator@tagflow.ai",
            "password": os.environ["TAGFLOW_SEED_ANNOTATOR_PASSWORD"],
        }
    ).encode(),
    headers={"Content-Type": "application/x-www-form-urlencoded"},
)
with urlopen(login, timeout=5) as response:
    token = json.load(response)["access_token"]

projects = Request(
    f"{base_url}/api/projects",
    headers={"Authorization": f"Bearer {token}"},
)
with urlopen(projects, timeout=5) as response:
    project_list = json.load(response)

if not any(project["name"] == "Sample Project" for project in project_list):
    raise SystemExit("The seeded Sample Project was not available after sign-in.")

print("Compose smoke test passed: app started, signed in, and loaded sample project.")
