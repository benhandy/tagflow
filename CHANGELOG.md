# Changelog

All notable changes to Tagflow are documented here. This project follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Repository releases
will use Semantic Versioning tags in the form `vMAJOR.MINOR.PATCH`.

## [Unreleased]

## [0.1.0] - 2026-12-02

This is an early pre-1.0.0 release; interfaces may change as the project evolves.

### Added

- Add liveness and readiness endpoints, structured JSON logs, and request IDs.
- Add a consistent API error response and protect batch AI annotation with input
  validation and rate limiting.
- Add production Docker Compose images and a synthetic-data onboarding path.
- Add CI coverage reporting, an API route-map consistency check, and pull request
  secret scanning.
- Add architecture decision records for the frontend migration, secret rotation,
  and the accepted residual risk from the old Git commit.

### Changed

- Migrate the frontend from CRA/CRACO to Vite and update React, React Router, and
  Axios.
- Validate required configuration at startup and allow manual annotation with no
  AI provider key configured.
- Expand contributor setup guidance and add Make targets for common tasks.

### Security

- Add a local secret-scan pre-commit hook and document credential rotation and
  compensating controls for the rewritten Git history.
- Return safe API errors without exposing stack traces or submitted values.
