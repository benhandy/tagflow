# ADR 0002: Accept the residual risk from the history rewrite

- Status: Accepted
- Date: 2026-12-02

## Context

The public `main` history was rewritten to remove old environment files, tracked frontend caches, and a seed script containing hardcoded passwords. A previous commit remains reachable by hash, and existing clones or caches may retain it.

## Decision

Do not rewrite `main` again and do not contact GitHub Support about the old commit. Treat its contents as public and every credential in it as burned. Record the residual risk as accepted and rely on rotation and the existing secret-scanning controls.

## Consequences

- The old commit may remain accessible; this repository cannot prove that all copies are gone.
- Rewriting history is not treated as credential rotation or as evidence that no clone exists.
- GitHub validity checks and non-provider pattern scanning are not enabled; do not claim otherwise.
- Current details and the rotation checklist live in [SECURITY.md](../../SECURITY.md).
