package idempotency

import (
	"context"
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

func (m *mockStore) ReclaimExpired(ctx context.Context, before time.Time) (int64, error) {
	var count int64
	for k, r := range m.records {
		if !r.ExpiresAt.After(before) {
			delete(m.records, k)
			count++
		}
	}
	return count, nil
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
	initialTime := time.Now().UTC()
	clk := clock.NewMock(initialTime)
	store := newMockStore(clk)
	wspID := uuid.New()

	params := Params{
		WorkspaceID:      wspID,
		ActorID:          "usr_123",
		Action:           "deployments.create",
		Key:              "idemp-key-1",
		TargetResourceID: "env_sandbox",
		Payload:          map[string]string{"artifact_id": "art_1"},
		TTL:              24 * time.Hour,
	}

	execCount := 0
	sampleOpID := uuid.New()

	businessLogic := func(ctx context.Context, tx bun.Tx) (Result[sampleResponse], error) {
		execCount++
		return Result[sampleResponse]{
			Value: sampleResponse{
				OperationID: sampleOpID.String(),
				Status:      "started",
			},
			ResultType: "operation",
			ResultID:   sampleOpID,
		}, nil
	}

	// 1. Initial execution through production Execute
	res1, err := Execute(context.Background(), nil, store, clk, params, businessLogic)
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
	res2, err := Execute(context.Background(), nil, store, clk, params, businessLogic)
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
	conflictParams := params
	conflictParams.Payload = map[string]string{"artifact_id": "art_2_different"}
	_, err = Execute(context.Background(), nil, store, clk, conflictParams, businessLogic)
	if err == nil {
		t.Fatal("expected conflict error, got nil")
	}
	var appErr *apperror.Error
	if !errors.As(err, &appErr) || appErr.Code != apperror.CodeIdempotencyConflict {
		t.Errorf("expected CodeIdempotencyConflict, got: %v", err)
	}

	// 4. Advancing clock past TTL -> key expires and business logic executes again
	clk.Advance(25 * time.Hour)
	res3, err := Execute(context.Background(), nil, store, clk, params, businessLogic)
	if err != nil {
		t.Fatalf("execution after expiry failed: %v", err)
	}
	if execCount != 2 {
		t.Errorf("expected execCount 2 after expiration, got %d", execCount)
	}
	if res3.OperationID != sampleOpID.String() {
		t.Errorf("expected op ID %s, got %s", sampleOpID, res3.OperationID)
	}
}
