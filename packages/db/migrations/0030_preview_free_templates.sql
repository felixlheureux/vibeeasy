-- Preview-free template publication. Task 513 must verify exact saved artifacts
-- in R2 and preserve bootstrap-only consumers before applying this migration.
-- No Project/source/checkpoint rewrite or deletion. All guards and catalog writes
-- share the migrator transaction; provider work is never done inside it.
LOCK TABLE "projects", "project_templates", "project_template_versions",
  "development_checkpoints", "development_source_backups", "development_db_snapshots"
  IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM projects p
    JOIN project_template_versions v ON v.id = p.template_version_id
    WHERE v.id IN ('01995b6f-0000-7000-8000-000000000004',
      '01995b6f-0000-7000-8000-000000000006', '01995b6f-0000-7000-8000-000000000008')
      AND NOT EXISTS (
      SELECT 1 FROM development_checkpoints c
      JOIN development_source_backups b ON b.id = c.source_backup_id AND b.project_id = p.id
      LEFT JOIN development_db_snapshots d ON d.id = c.snapshot_id AND d.project_id = p.id
      WHERE c.id = p.current_development_checkpoint_id AND c.project_id = p.id
        AND c.status = 'ready'
        AND (c.snapshot_id IS NULL OR d.status = 'ready')
    )
  ) THEN
    RAISE EXCEPTION 'Preview-free template cutover requires preserved source for every active or archived Project';
  END IF;
  IF (SELECT source_ref FROM project_template_versions WHERE id = '01995b6f-0000-7000-8000-000000000004' AND template_key = 'app' AND version = '1') IS DISTINCT FROM 'app/1/sha256:3b02ebd05a03590e9a078101bea2aee77e1918e779fa6828aa94318c96d3142e' THEN
    RAISE EXCEPTION 'Preview-free template cutover requires exact prior app descriptor';
  END IF;
  IF (SELECT source_ref FROM project_template_versions WHERE id = '01995b6f-0000-7000-8000-000000000006' AND template_key = 'basic' AND version = '1') IS DISTINCT FROM 'basic/1/sha256:a939eda0eef180d237640f8be218771638a34f4e8e38c895fea1177ed5ad5e7d' THEN
    RAISE EXCEPTION 'Preview-free template cutover requires exact prior basic descriptor';
  END IF;
  IF (SELECT source_ref FROM project_template_versions WHERE id = '01995b6f-0000-7000-8000-000000000008' AND template_key = 'game' AND version = '1') IS DISTINCT FROM 'game/1/sha256:95ecdca17c8a6222a4936c84e7dc442a5396f90f58291bcaf98e83ba7e6e1190' THEN
    RAISE EXCEPTION 'Preview-free template cutover requires exact prior game descriptor';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "project_template_versions" DISABLE TRIGGER "project_template_versions_immutable";
--> statement-breakpoint
UPDATE project_template_versions SET source_ref = 'app/1/sha256:ccc721fd2252f1efd731198bc99c5c4a0980e7ba6c8b306374c0f39d22b8523d'
WHERE id = '01995b6f-0000-7000-8000-000000000004' AND template_key = 'app' AND version = '1';
--> statement-breakpoint
UPDATE project_template_versions SET source_ref = 'basic/1/sha256:40523c122a2302f8bf795ec9e40975e087bba79e96c439cda591d0a74f97c867'
WHERE id = '01995b6f-0000-7000-8000-000000000006' AND template_key = 'basic' AND version = '1';
--> statement-breakpoint
UPDATE project_template_versions SET source_ref = 'game/1/sha256:1f5b806a7c74844cc046a259955a5d20f68d4fc5f95476b6e1289c5bba4c9eb5'
WHERE id = '01995b6f-0000-7000-8000-000000000008' AND template_key = 'game' AND version = '1';
--> statement-breakpoint
ALTER TABLE "project_template_versions" ENABLE TRIGGER "project_template_versions_immutable";
