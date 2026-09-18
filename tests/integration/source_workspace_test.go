package integration

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/platform/id"
	"github.com/vibeeasy/platform/internal/testapp"
)

func TestIntegration_SourceWorkspaceLifecycle(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	app, err := testapp.NewApp(ctx, sharedHarness)
	if err != nil {
		t.Fatalf("failed to bootstrap test app: %v", err)
	}
	defer app.Drain()

	client := app.ClientAs(testapp.DevAdminActor())

	// 1. Create test application
	appName := fmt.Sprintf("Source App %d", time.Now().UnixNano()%1000000)
	appRes := client.PostJSON(t, "/v1/apps", map[string]any{
		"name": appName,
		"slug": fmt.Sprintf("source-app-%d", time.Now().UnixNano()%1000000),
	})
	appRes.RequireStatus(t, http.StatusCreated)

	var appData struct {
		ID string `json:"id"`
	}
	appRes.Decode(t, &appData)
	appID := appData.ID

	// 2. Query initial source workspace (should be auto-created with nil head)
	wsRes := client.Get(t, fmt.Sprintf("/v1/sources/%s", appID))
	wsRes.RequireStatus(t, http.StatusOK)

	var wsData struct {
		ID             string  `json:"id"`
		AppID          string  `json:"app_id"`
		HeadRevisionID *string `json:"head_revision_id"`
	}
	wsRes.Decode(t, &wsData)

	if !strings.HasPrefix(wsData.ID, string(id.PrefixSource)) {
		t.Fatalf("expected workspace ID to have prefix %s, got %s", id.PrefixSource, wsData.ID)
	}
	if wsData.HeadRevisionID != nil {
		t.Fatalf("expected initial head_revision_id to be nil, got %v", *wsData.HeadRevisionID)
	}

	// 3. Commit initial revision (rev_1)
	idempKey1 := fmt.Sprintf("idemp_rev1_%d", time.Now().UnixNano())
	rev1Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message": "Initial project files",
		"operations": []map[string]any{
			{
				"type":    "create",
				"path":    "package.json",
				"content": `{"name": "test-app", "version": "1.0.0"}`,
			},
			{
				"type":    "create",
				"path":    "src/index.ts",
				"content": `console.log("hello world");`,
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKey1,
	})
	rev1Res.RequireStatus(t, http.StatusCreated)

	var rev1Data struct {
		RevisionID string `json:"revision_id"`
		TreeDigest string `json:"tree_digest"`
	}
	rev1Res.Decode(t, &rev1Data)
	rev1ID := rev1Data.RevisionID

	if !strings.HasPrefix(rev1ID, string(id.PrefixRevision)) {
		t.Fatalf("expected revision ID to have prefix %s, got %s", id.PrefixRevision, rev1ID)
	}

	// 4. Test Idempotency replay with identical payload
	idempReplayRes := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message": "Initial project files",
		"operations": []map[string]any{
			{
				"type":    "create",
				"path":    "package.json",
				"content": `{"name": "test-app", "version": "1.0.0"}`,
			},
			{
				"type":    "create",
				"path":    "src/index.ts",
				"content": `console.log("hello world");`,
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKey1,
	})
	idempReplayRes.RequireStatus(t, http.StatusCreated)
	var replayData struct {
		RevisionID string `json:"revision_id"`
	}
	idempReplayRes.Decode(t, &replayData)
	if replayData.RevisionID != rev1ID {
		t.Fatalf("expected idempotency replay to return original revision %s, got %s", rev1ID, replayData.RevisionID)
	}

	// 5. Test Idempotency mismatch error (422)
	idempMismatchRes := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"message": "Different payload reusing key",
		"operations": []map[string]any{
			{"type": "create", "path": "different.ts", "content": "foo"},
		},
	}, map[string]string{
		"Idempotency-Key": idempKey1,
	})
	idempMismatchRes.RequireStatus(t, http.StatusUnprocessableEntity)

	// 6. Test source.read and source.list
	readRes := client.Get(t, fmt.Sprintf("/v1/sources/%s/revisions/%s/files?path=src/index.ts", appID, rev1ID))
	readRes.RequireStatus(t, http.StatusOK)

	var readData struct {
		Path    string `json:"path"`
		Content string `json:"content"`
	}
	readRes.Decode(t, &readData)
	if readData.Content != `console.log("hello world");` {
		t.Fatalf("unexpected content: %s", readData.Content)
	}

	listRes := client.Get(t, fmt.Sprintf("/v1/sources/%s/revisions/%s/files", appID, rev1ID))
	listRes.RequireStatus(t, http.StatusOK)

	var listData struct {
		Files []struct {
			Path string `json:"path"`
		} `json:"files"`
	}
	listRes.Decode(t, &listData)
	if len(listData.Files) != 2 {
		t.Fatalf("expected 2 files in revision 1, got %d", len(listData.Files))
	}

	// 7. Test source.search
	searchRes := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/revisions/%s/search", appID, rev1ID), map[string]any{
		"query": "hello",
	})
	searchRes.RequireStatus(t, http.StatusOK)

	var searchData struct {
		Matches []struct {
			File string `json:"file"`
			Line int    `json:"line"`
		} `json:"matches"`
	}
	searchRes.Decode(t, &searchData)
	if len(searchData.Matches) != 1 || searchData.Matches[0].File != "src/index.ts" {
		t.Fatalf("expected 1 match in src/index.ts, got %v", searchData.Matches)
	}

	// 8. Commit rev_2 from Agent A (advances head to rev_2)
	idempKey2 := fmt.Sprintf("idemp_rev2_%d", time.Now().UnixNano())
	rev2Res := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"base_revision_id": rev1ID,
		"message":          "Agent A adds note service",
		"operations": []map[string]any{
			{
				"type":    "create",
				"path":    "src/notes.ts",
				"content": "export const notes = [];",
			},
		},
	}, map[string]string{
		"Idempotency-Key": idempKey2,
	})
	rev2Res.RequireStatus(t, http.StatusCreated)

	var rev2Data struct {
		RevisionID string `json:"revision_id"`
	}
	rev2Res.Decode(t, &rev2Data)
	rev2ID := rev2Data.RevisionID

	// 9. Test Optimistic Concurrency Conflict: Agent B attempts to mutate base rev1
	idempKeyConflict := fmt.Sprintf("idemp_conflict_%d", time.Now().UnixNano())
	conflictRes := client.PostJSON(t, fmt.Sprintf("/v1/sources/%s/changesets", appID), map[string]any{
		"base_revision_id": rev1ID, // Stale base! Head is now rev2
		"message":          "Agent B stale mutation",
		"operations": []map[string]any{
			{"type": "create", "path": "src/stale.ts", "content": "stale"},
		},
	}, map[string]string{
		"Idempotency-Key": idempKeyConflict,
	})
	conflictRes.RequireStatus(t, http.StatusConflict)

	// 10. Test Diff between rev1 and rev2
	diffRes := client.Get(t, fmt.Sprintf("/v1/sources/%s/diff?from=%s&to=%s", appID, rev1ID, rev2ID))
	diffRes.RequireStatus(t, http.StatusOK)

	var diffData struct {
		Files []struct {
			Path   string `json:"path"`
			Status string `json:"status"`
		} `json:"files"`
	}
	diffRes.Decode(t, &diffData)
	if len(diffData.Files) != 1 || diffData.Files[0].Path != "src/notes.ts" || diffData.Files[0].Status != "added" {
		t.Fatalf("unexpected diff result: %v", diffData.Files)
	}

	// 11. Test History
	historyRes := client.Get(t, fmt.Sprintf("/v1/sources/%s/revisions", appID))
	historyRes.RequireStatus(t, http.StatusOK)

	var historyData struct {
		Revisions []struct {
			ID string `json:"id"`
		} `json:"revisions"`
	}
	historyRes.Decode(t, &historyData)
	if len(historyData.Revisions) != 2 {
		t.Fatalf("expected 2 revisions in history, got %d", len(historyData.Revisions))
	}

	// 12. Test Invariant: source edit != execution.
	// Flushing outbox events should NOT start any deployment or worker execution
	published, err := app.FlushOutbox(ctx)
	if err != nil {
		t.Fatalf("failed to flush outbox: %v", err)
	}
	if published < 2 {
		t.Fatalf("expected at least 2 source.revision_created outbox events published, got %d", published)
	}
}
