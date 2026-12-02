# Database migrations

Apply checked-in schema changes to a fresh database from the `backend` directory:

```bash
alembic upgrade head
```

Create a new revision with `alembic revision --autogenerate -m "describe the change"`, then review the generated operations before committing. Never regenerate or delete applied revisions. The old migration reset helper has been removed because deleting migration history can make an existing database unsafe to upgrade.

For a database that already contains Tagflow tables, take a backup and compare its schema with the baseline before stamping or upgrading it. Do not run the fresh-install migration against an existing database without that review.
