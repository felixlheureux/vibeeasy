package cloudflare_test

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/providers/cloudflare"
)

func TestCloudflareNaming_CollisionFree(t *testing.T) {
	// Create two UUIDv7 IDs generated in the same millisecond window
	now := time.Now()
	appID1, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate uuid 1: %v", err)
	}
	appID2, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate uuid 2: %v", err)
	}

	_ = now

	// 1. Verify Database Names are distinct
	dbName1 := cloudflare.DatabaseName(appID1, "sandbox")
	dbName2 := cloudflare.DatabaseName(appID2, "sandbox")
	if dbName1 == dbName2 {
		t.Fatalf("expected distinct database names, got collision: %s == %s", dbName1, dbName2)
	}

	// 2. Verify Script Names are distinct
	scriptName1 := cloudflare.ScriptName(appID1, "sandbox")
	scriptName2 := cloudflare.ScriptName(appID2, "sandbox")
	if scriptName1 == scriptName2 {
		t.Fatalf("expected distinct script names, got collision: %s == %s", scriptName1, scriptName2)
	}

	// 3. Verify length fits within Cloudflare's 64-character limit
	if len(dbName1) > 64 {
		t.Errorf("database name exceeds 64 chars (%d): %s", len(dbName1), dbName1)
	}
	if len(scriptName1) > 64 {
		t.Errorf("script name exceeds 64 chars (%d): %s", len(scriptName1), scriptName1)
	}
}
