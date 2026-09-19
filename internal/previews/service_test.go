package previews

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

func TestFakeRuntime_GenerationFencing(t *testing.T) {
	ctx := context.Background()
	rt := NewFakeRuntime()

	prvID := uuid.New()
	appID := uuid.New()
	rev1 := uuid.New()
	rev2 := uuid.New()

	// 1. Initial Start at generation 10
	url, err := rt.Start(ctx, StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev1,
		Generation:       10,
		Files:            map[string][]byte{"index.ts": []byte("v1")},
	})
	if err != nil {
		t.Fatalf("unexpected start error: %v", err)
	}
	if url == "" {
		t.Fatal("expected non-empty preview url")
	}

	// 2. Stale command (generation 9) must be rejected/ignored
	_, err = rt.Start(ctx, StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev2,
		Generation:       9,
		Files:            map[string][]byte{"index.ts": []byte("v2")},
	})
	if err != ErrStaleGeneration {
		t.Fatalf("expected ErrStaleGeneration, got: %v", err)
	}

	// 3. Identical retry (generation 10 with same target revision) must be idempotent
	urlRetry, err := rt.Start(ctx, StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev1,
		Generation:       10,
		Files:            map[string][]byte{"index.ts": []byte("v1")},
	})
	if err != nil {
		t.Fatalf("expected idempotent success on equal generation retry, got: %v", err)
	}
	if urlRetry != url {
		t.Fatalf("expected identical url on retry, got: %s", urlRetry)
	}

	// 4. Equal generation (10) but differing command/revision must return conflict error
	_, err = rt.Start(ctx, StartRequest{
		PreviewID:        prvID,
		AppID:            appID,
		TargetRevisionID: rev2,
		Generation:       10,
		Files:            map[string][]byte{"index.ts": []byte("v2")},
	})
	if err != ErrGenerationConflict {
		t.Fatalf("expected ErrGenerationConflict on equal generation with different revision, got: %v", err)
	}

	// 5. Newer generation (11) advances runtime
	err = rt.SyncRevision(ctx, SyncRevisionRequest{
		PreviewID:        prvID,
		TargetRevisionID: rev2,
		Generation:       11,
		Files:            map[string][]byte{"index.ts": []byte("v2")},
	})
	if err != nil {
		t.Fatalf("unexpected sync error: %v", err)
	}

	state, err := rt.Inspect(ctx, prvID)
	if err != nil {
		t.Fatalf("unexpected inspect error: %v", err)
	}
	if state.CurrentRevisionID == nil || *state.CurrentRevisionID != rev2 {
		t.Fatalf("expected current revision to be rev2, got %v", state.CurrentRevisionID)
	}

	// 6. Stop at generation 12
	err = rt.Stop(ctx, StopRequest{
		PreviewID:  prvID,
		Generation: 12,
	})
	if err != nil {
		t.Fatalf("unexpected stop error: %v", err)
	}
	state, _ = rt.Inspect(ctx, prvID)
	if state.Status != StatusStopped {
		t.Fatalf("expected status stopped, got %s", state.Status)
	}

	// 7. Stale restart at generation 11 rejected
	err = rt.Restart(ctx, RestartRequest{
		PreviewID:  prvID,
		Generation: 11,
	})
	if err != ErrStaleGeneration {
		t.Fatalf("expected ErrStaleGeneration for restart, got: %v", err)
	}
}
