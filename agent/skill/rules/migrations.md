# Database Migration Rules for VibeEasy Applications

VibeEasy customer applications use Cloudflare D1 (SQLite) managed through Drizzle ORM or raw SQL migrations. Schema evolution must follow strict zero-data-loss guidelines.

## 1. Migration Ledger Invariant

VibeEasy automatically manages customer migrations during the deployment workflow:
- Applied migrations are permanently recorded in the D1 table `_vibeeasy_migrations`:
  ```sql
  CREATE TABLE IF NOT EXISTS _vibeeasy_migrations (
    migration_id TEXT PRIMARY KEY,
    checksum TEXT NOT NULL,
    artifact_id TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );
  ```
- Migrations are applied in alphabetical/numerical file order.
- Already applied migrations are skipped idempotently.

---

## 2. Destructive Drift Detection

If a previously executed migration file is edited such that its SHA-256 checksum changes:
```text
Destructive drift detected for migration "0001_initial_notes": 
ledger checksum de6e59... does not match artifact checksum a8f21c...
```
The deployment will fail immediately with `MIGRATION_FAILED`.

**Never edit previously released migration files.** Always create a new sequential migration file to alter tables, add columns, or rename columns.

---

## 3. Non-Destructive Schema Evolution Patterns

SQLite has specific constraints on schema modifications. Follow these patterns:

### Adding Columns (Safe)
Always provide a `DEFAULT` value for `NOT NULL` columns when adding to an existing table:
```sql
-- 0002_add_completed.sql
ALTER TABLE notes ADD COLUMN completed INTEGER NOT NULL DEFAULT 0;
```

### Adding Indexes (Safe)
```sql
-- 0003_add_index.sql
CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at);
```

### Renaming or Removing Columns (Expand-Contract Pattern)
Do not drop columns directly in production if active code depends on them.
1. Deploy v1: Add new column, update code to write to both columns.
2. Deploy v2: Backfill data from old column to new column.
3. Deploy v3: Remove dependency on old column.

---

## 4. Checksum Verification Checklist Before Packaging

1. Place each migration SQL file under `migrations/` within the artifact.
2. Calculate the exact SHA-256 checksum for each file:
   ```bash
   shasum -a 256 migrations/*.sql
   ```
3. Record each migration entry in `manifest.json`:
   ```json
   {
     "id": "0002_add_completed",
     "path": "migrations/0002_add_completed.sql",
     "sha256": "4bbddea50df5b594801b08d8c8f9675ccaaf5d8be79e98dd219b004c244a5596"
   }
   ```
4. Verify checksum matches the file bytes in the `.tar.gz` archive.
