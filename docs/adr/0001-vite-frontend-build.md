# ADR 0001: Use Vite for frontend builds

- Status: Accepted
- Date: 2026-12-02

## Context

The frontend moved from CRA/CRACO to Vite. It is a React and TypeScript single-page app, built in CI and served as static files in the production container. The build command runs `tsc --noEmit` before `vite build`.

## Decision

Keep Vite as the frontend development server and production bundler. Use the committed npm lockfile and Node.js 24 for repeatable installs and builds.

## Consequences

- CI runs `npm ci`, lint, formatting, tests, type checking, and the Vite production build.
- The production frontend image serves the generated `dist/` directory with Nginx.
- New frontend tooling must fit the Vite build and be reflected in the lockfile.
