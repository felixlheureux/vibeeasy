#!/usr/bin/env bash
set -euo pipefail

VERSION="${1:-v1}" # v1, v2, or broken
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DIST_DIR="$APP_DIR/dist"
OUTPUT_DIR="${OUTPUT_DIR:-$APP_DIR}"

echo "==> Building TestBoard ($VERSION)..."

# 1. Clean dist
rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR/worker" "$DIST_DIR/assets" "$DIST_DIR/migrations"

# 2. Build client assets
echo "==> Building client assets..."
(cd "$APP_DIR" && npm run build:client)

# 3. Build worker bundle
echo "==> Building worker bundle..."
if [ "$VERSION" = "broken" ]; then
  cat << 'EOF' > "$DIST_DIR/worker/index.js"
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ status: "healthy" }), {
        headers: { "Content-Type": "application/json" }
      });
    }
    if (url.pathname === "/api/notes" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!body.title || body.title === "") {
        throw new Error("RUNTIME_CRASH: Note title is empty and unhandled null-pointer occurred in notes handler");
      }
    }
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }
};
EOF
else
  (cd "$APP_DIR" && npm run build:server)
fi

# 4. Copy migrations based on version
echo "==> Preparing migrations..."
cp "$APP_DIR/drizzle/0001_initial_notes.sql" "$DIST_DIR/migrations/0001_initial_notes.sql"

if [ "$VERSION" = "v2" ]; then
  cp "$APP_DIR/drizzle/0002_add_completed.sql" "$DIST_DIR/migrations/0002_add_completed.sql"
fi

# 5. Compute sha256 checksums for migrations
compute_sha256() {
  local file="$1"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  else
    sha256sum "$file" | awk '{print $1}'
  fi
}

MIG1_SHA=$(compute_sha256 "$DIST_DIR/migrations/0001_initial_notes.sql")
MIGRATIONS_JSON="[
    {
      \"id\": \"0001_initial_notes\",
      \"path\": \"migrations/0001_initial_notes.sql\",
      \"sha256\": \"$MIG1_SHA\"
    }"

if [ "$VERSION" = "v2" ]; then
  MIG2_SHA=$(compute_sha256 "$DIST_DIR/migrations/0002_add_completed.sql")
  MIGRATIONS_JSON="$MIGRATIONS_JSON,
    {
      \"id\": \"0002_add_completed\",
      \"path\": \"migrations/0002_add_completed.sql\",
      \"sha256\": \"$MIG2_SHA\"
    }"
fi

MIGRATIONS_JSON="$MIGRATIONS_JSON
  ]"

# 6. Generate manifest.json
cat << EOF > "$DIST_DIR/manifest.json"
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
  "migrations": $MIGRATIONS_JSON
}
EOF

# 7. Package tar.gz
ARCHIVE_PATH="$OUTPUT_DIR/testboard-$VERSION.tar.gz"
echo "==> Creating artifact archive: $ARCHIVE_PATH..."
tar -czf "$ARCHIVE_PATH" -C "$DIST_DIR" manifest.json worker assets migrations

echo "==> Done: $ARCHIVE_PATH"
