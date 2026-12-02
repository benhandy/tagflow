# ADR 0003: Assume exposed secrets are burned

- Status: Accepted
- Date: 2026-12-02

## Context

Tagflow's public history contained credential-like values before the history rewrite. A removed value may still exist in a cached commit, clone, log, or deployment configuration.

## Decision

When a credential is exposed, treat it as compromised regardless of whether it still appears in the current tree. Revoke or replace it at the service that accepts it, update every relevant environment or secret store, and invalidate sessions or accounts that depend on it.

For Tagflow, the checklist covers OpenAI keys, database credentials, JWT signing keys, and seed accounts. If no service or deployment exists to rotate against, record that limitation instead of claiming the credential was verified dead.

## Consequences

- Remove the exposed value from active configuration and replace it with an environment-supplied value.
- Invalidate tokens signed with an old JWT key and reset seed accounts if they may have been used.
- Review provider and authentication logs when those services and logs exist.
- Secret scanning helps catch later commits but does not replace revocation or prove that an exposed value is invalid.
- Keep the operational checklist in [SECURITY.md](../../SECURITY.md).
