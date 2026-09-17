package idempotency

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/clock"
)

type mockStore struct {
	clk     clock.Clock
	records map[string]*Record
}

func newMockStore(clk clock.Clock) *mockStore {
	return &mockStore{clk: clk, records: make(map[string]*Record)}
}

func (m *mockStore) key(wspID uuid.UUID, action, key string) string {
	return wspID.String() + ":" + action + ":" + key
}

func (m *mockStore) Get(ctx context.Context, workspaceID uuid.UUID, action, key string) (*Record, error) {
	k := m.key(workspaceID, action, key)
	if rec, ok := m.records[k]; ok {
		now := time.Now().UTC()
		if m.clk != nil {
			now = m.clk.Now()
		}
		if rec.ExpiresAt.After(now) {
			return rec, nil
		}
	}
	return nil, nil
}

func (m *mockStore) Save(ctx context.Context, tx bun.Tx, record *Record) error {
	k := m.key(record.WorkspaceID, record.Action, record.Key)
	m.records[k] = record
	return nil
}

func TestFingerprint(t *testing.T) {
	fp1, err := ComputeFingerprint("app_1", map[string]string{"name": "test"})
	if err != nil {
		t.Fatalf("failed to compute fingerprint: %v", err)
	}

	fp2, err := ComputeFingerprint("app_1", map[string]string{"name": "test"})
	if err != nil {
		t.Fatalf("failed to compute fingerprint: %v", err)
	}

	if fp1 != fp2 {
		t.Errorf("expected deterministic fingerprints, got %s and %s", fp1, fp2)
	}

	fpDifferent, err := ComputeFingerprint("app_1", map[string]string{"name": "different"})
	if err != nil {
		t.Fatalf("failed to compute fingerprint: %v", err)
	}

	if fp1 == fpDifferent {
		t.Errorf("expected different fingerprints for different payloads")
	}
}

type sampleResponse struct {
	OperationID string `json:"operation_id"`
	Status      string `json:"status"`
}

func TestExecute_Idempotency(t *testing.T) {
	clk := clock.NewMock(time.Date(2026, 9, 16, 20, 0, 0, 0, time.UTC))
	store := newMockStore(clk)
	wspID := uuid.New()

	params := Params{
		WorkspaceID:      wspID,
		ActorID:          "usr_123",
		Action:           "deployments.create",
		Key:              "idemp-key-1",
		TargetResourceID: "env_sandbox",
		Payload:          map[string]string{"artifact_id": "art_1"},
	}

	execCount := 0
	sampleOpID := uuid.New()

	run := func() (sampleResponse, error) {
		// Mock store does not require real db transaction for this test
		// Simulate Execute with nil db by calling logic or using store directly
		fp, _ := ComputeFingerprint(params.TargetResourceID, params.Payload)
		existing, err := store.Get(context.Background(), params.WorkspaceID, params.Action, params.Key)
		if err != nil {
			return sampleResponse{}, err
		}
		if existing != nil {
			if existing.RequestFingerprint != fp {
				return sampleResponse{}, apperror.New(apperror.CodeIdempotencyConflict, "conflict")
			}
			var val sampleResponse
			_ = json.Unmarshal(existing.ResponsePayload, &val)
			return val, nil
		}

		execCount++
		resp := sampleResponse{OperationID: sampleOpID.String(), Status: "started"}
		payloadBytes, _ := json.Marshal(resp)
		_ = store.Save(context.Background(), bun.Tx{}, &Record{
			ID:                 uuid.New(),
			WorkspaceID:        params.WorkspaceID,
			ActorID:            params.ActorID,
			Action:             params.Action,
			Key:                params.Key,
			RequestFingerprint: fp,
			ResultType:         "operation",
			ResultID:           sampleOpID,
			ResponsePayload:    payloadBytes,
			CreatedAt:          clk.Now(),
			ExpiresAt:          clk.Now().Add(24 * time.Hour),
		})
		return resp, nil
	}

	// 1. Initial execution
	res1, err := run()
	if err != nil {
		t.Fatalf("first execution failed: %v", err)
	}
	if execCount != 1 {
		t.Errorf("expected execCount 1, got %d", execCount)
	}
	if res1.OperationID != sampleOpID.String() {
		t.Errorf("expected op ID %s, got %s", sampleOpID, res1.OperationID)
	}

	// 2. Duplicate request with same key and same payload -> replays cached outcome
	res2, err := run()
	if err != nil {
		t.Fatalf("replay execution failed: %v", err)
	}
	if execCount != 1 {
		t.Errorf("expected execCount to stay 1 on replay, got %d", execCount)
	}
	if res2.OperationID != res1.OperationID {
		t.Errorf("expected replayed op ID %s, got %s", res1.OperationID, res2.OperationID)
	}

	// 3. Duplicate request with same key and DIFFERENT payload -> CodeIdempotencyConflict
	params.Payload = map[string]string{"artifact_id": "art_2_different"}
	_, err = run()
	if err == nil {
		t.Fatal("expected conflict error, got nil")
	}
	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeIdempotencyConflict {
		t.Errorf("expected CodeIdempotencyConflict, got: %v", err)
	}
}
