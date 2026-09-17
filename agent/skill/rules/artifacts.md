# Artifact Packaging and Manifest Contract

This document defines the requirements for packaging customer applications for deployment to the VibeEasy platform.

## 1. Directory Structure of an Artifact

An artifact archive is a gzip-compressed tar file (`.tar.gz`) with the following root layout:

```text
artifact.tar.gz
├── manifest.json         # REQUIRED: Root deployment contract
├── worker/
│   └── index.js          # REQUIRED: JavaScript/Wasm Cloudflare Worker entrypoint
├── assets/               # OPTIONAL: Static client assets directory
│   ├── index.html
│   └── assets/
│       ├── index.js
│       └── index.css
└── migrations/           # OPTIONAL: SQL migrations directory
    ├── 0001_initial.sql
    └── 0002_update.sql
```

---

## 2. Manifest Schema (`manifest.json`)

The manifest defines runtime configuration, entrypoint, static assets, logical resource bindings, and migration definitions.

```json
{
  "manifest_version": 1,
  "runtime": "cloudflare-worker",
  "entrypoint": "worker/index.js",
  "assets": {
    "directory": "assets"
  },
  "bindings": [
    {
      "name": "DB",
      "type": "d1",
      "logical_resource": "primary_database"
    }
  ],
  "migrations": [
    {
      "id": "0001_initial",
      "path": "migrations/0001_initial.sql",
      "sha256": "de6e59c0a168970be051dc472ac0ac3fb73866005842b768400461725c3d7fa1"
    }
  ]
}
```

### Schema Rules & Validation:
- `manifest_version`: Must be integer `1`.
- `runtime`: Must be `"cloudflare-worker"`.
- `entrypoint`: Relative path to bundled script (e.g. `"worker/index.js"`). The referenced file must exist within the archive.
- `assets.directory`: Optional relative path to static client build directory.
- `bindings`: Array of required environment bindings.
  - `name`: Variable exposed on Worker environment (e.g. `env.DB`).
  - `type`: Platform capability type (`"d1"`, `"r2"`, `"kv"`, etc.).
  - `logical_resource`: Must be a logical identifier like `"primary_database"`. **Never hardcode concrete Cloudflare or AWS UUIDs.** VibeEasy dynamically resolves logical resources to the target environment's provisioned infrastructure.
- `migrations`: Array of migration definitions.
  - `id`: Unique identifier (e.g. `"0001_initial"`).
  - `path`: Relative path inside archive.
  - `sha256`: 64-character lowercase hexadecimal hash of the file contents.

---

## 3. Content Addressing & Deduplication

When an artifact is uploaded:
1. VibeEasy computes the SHA-256 hash of the entire `.tar.gz` archive.
2. If an identical artifact hash already exists in `ready` state for the workspace, the existing artifact record is returned immediately without duplicate storage or redundant re-inspection.
3. Once validated, the artifact status is marked `ready` and can be deployed to any environment within the owning workspace.
