# Security policy

## Reporting a vulnerability

Please report security issues privately through [GitHub's private vulnerability reporting form](https://github.com/benhandy/tagflow/security/advisories/new). Do not open a public issue for an unpatched vulnerability. Include the affected version, reproduction steps, and impact. The project maintainer will acknowledge the report and coordinate a fix.

## Current security controls

- The repository is public, with secret scanning and push protection enabled.
- Private vulnerability reporting is enabled.
- Dependabot vulnerability alerts and security updates are enabled; weekly dependency update pull requests are configured and checked by CI.
- `main` requires passing `frontend` and `backend` CI checks, with strict up-to-date checks and conversation resolution enabled.
- The moderate `pytest` alert for GHSA-6w46-j5rx-g56g was fixed by upgrading to the patched release in PR #3.
- Runtime dependencies are installed from a hashed Python lockfile; frontend installs use the committed npm lockfile.
- The backend requires a generated signing key and protects data routes with authentication.
- AI annotation is optional; manual annotations do not need an OpenAI key.

Null-owner projects remain visible to all authenticated users for backward compatibility with pre-ownership seed data. New projects always set created_by to the authenticated creator. Null-owner rows are not backfilled automatically because their rightful owner cannot be inferred safely.

## Compensating controls for old history

Assume every credential that appeared in the reachable old commit is burned. Use this rotation checklist wherever a value could have been used:

- Revoke the exposed OpenAI key; replace any database password on every database that may have accepted it.
- Replace the JWT signing key on every running app; invalidate sessions signed with the previous key.
- Reset or remove seed accounts if the old seed script ran against a shared or deployed database.
- Review authentication and provider usage logs for activity after exposure; record when no such service or logs exist.
- Keep old values out of templates and deployments. Gitleaks scans staged changes and pull requests; GitHub secret scanning and push protection remain enabled.

**Accepted risk:** the old commit remains reachable by hash, and existing clones or caches may retain it. We will not contact GitHub Support. Treat the old tree as public; these controls reduce future exposure but cannot purge it or prove that no clone exists.

## Public history status (checked 2026-12-02)

The public branch history was rewritten to remove old environment files, tracked frontend caches, and a seed script that held passwords. A previously exposed commit remains accessible by its hash. GitHub currently shows no tags or forks and zero secret-scanning alerts. The maintenance pull requests are merged into the protected `main` branch; retained topic branches point only to those same post-rewrite commits. The maintainer has chosen not to ask GitHub Support to remove the old commit.

Treat every value that appeared in the old history as burned. History rewriting does not revoke credentials or erase existing clones and caches. The checks completed locally found:

- The current backend refuses to start without a generated signing key; the local key is rotated. Tests verify that tokens signed with a different key fail validation. No active Tagflow deployment or deployment environment was identified, so no production signing key or token set was available for direct verification.
- No local PostgreSQL role matches the old configured database user. No active Tagflow database service or alternate deployment was identified, so the old password could not be tested against an external database.
- The local OpenAI setting is a placeholder, not a provider key. No live Tagflow service or provider key was identified.
- The current seed script has no default passwords and requires two explicit values. No GitHub Actions secrets or repository deployment environments were configured, and no evidence that the old seed passwords were deployed was found.
- No active app, database, or OpenAI deployment was identified, so provider authentication and usage logs were not available to review.

GitHub's optional validity checks and non-provider pattern scanning are not enabled in the current repository settings. They would not replace rotation of custom values such as JWT keys and database passwords. Do not claim that the old history is fully purged; keep treating its contents as public and monitor any service that later receives credentials.

The stale commit object is not present in this local checkout, so its tree could not be independently scanned here for private customer or employer material. That content check remains unverified; the public commit should be treated as potentially containing anything that was in the old tree.
