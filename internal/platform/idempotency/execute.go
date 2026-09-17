package idempotency

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/uptrace/bun"
	"github.com/vibeeasy/platform/internal/apperror"
	"github.com/vibeeasy/platform/internal/platform/clock"
	"github.com/vibeeasy/platform/internal/platform/database"
)

const defaultTTL = 24 * time.Hour

// Params encapsulates the parameters required for an idempotent service action.
type Params struct {
	WorkspaceID      uuid.UUID
	ActorID          string
	Action           string
	Key              string
	TargetResourceID string
	Payload          any
	TTL              time.Duration
}

// Result wraps the value returned by an idempotent mutation along with its identity.
type Result[T any] struct {
	Value      T
	ResultType string
	ResultID   uuid.UUID
}

// Execute coordinates the idempotent execution of a mutating business function.
// It checks for existing idempotency records BEFORE running the business logic.
func Execute[T any](
	ctx context.Context,
	db *bun.DB,
	store Store,
	clk clock.Clock,
	params Params,
	fn func(ctx context.Context, tx bun.Tx) (Result[T], error),
) (T, error) {
	var zero T

	// If no idempotency key was supplied, execute directly inside a transaction
	key := strings.TrimSpace(params.Key)
	if key == "" {
		var res Result[T]
		err := database.RunInTx(ctx, db, func(ctx context.Context, tx bun.Tx) error {
			var err error
			res, err = fn(ctx, tx)
			return err
		})
		if err != nil {
			return zero, err
		}
		return res.Value, nil
	}

	// 1. Compute request fingerprint
	fingerprint, err := ComputeFingerprint(params.TargetResourceID, params.Payload)
	if err != nil {
		return zero, fmt.Errorf("compute idempotency fingerprint: %w", err)
	}

	// 2. Check for an existing idempotency record (Before checking busy flags in caller)
	existing, err := store.Get(ctx, params.WorkspaceID, params.Action, key)
	if err != nil {
		return zero, err
	}

	if existing != nil {
		// Fingerprint must match exactly
		if existing.RequestFingerprint != fingerprint {
			return zero, apperror.New(
				apperror.CodeIdempotencyConflict,
				"idempotency key has already been used with a different request payload",
			)
		}

		// Replay cached outcome
		var cachedValue T
		if len(existing.ResponsePayload) > 0 {
			data := existing.ResponsePayload
			if len(data) > 0 && data[0] == '"' {
				var unescaped string
				if err := json.Unmarshal(data, &unescaped); err == nil {
					data = json.RawMessage(unescaped)
				}
			}
			if err := json.Unmarshal(data, &cachedValue); err != nil {
				return zero, fmt.Errorf("unmarshal cached idempotency payload: %w", err)
			}
		}
		return cachedValue, nil
	}

	// 3. New mutation: execute business logic and commit record atomically
	now := clk.Now()
	ttl := params.TTL
	if ttl <= 0 {
		ttl = defaultTTL
	}

	recordID, err := uuid.NewV7()
	if err != nil {
		return zero, fmt.Errorf("generate idempotency record id: %w", err)
	}

	var finalResult Result[T]
	err = database.RunInTx(ctx, db, func(ctx context.Context, tx bun.Tx) error {
		var err error
		finalResult, err = fn(ctx, tx)
		if err != nil {
			return err
		}

		payloadBytes, err := json.Marshal(finalResult.Value)
		if err != nil {
			return fmt.Errorf("marshal idempotency result payload: %w", err)
		}

		record := &Record{
			ID:                 recordID,
			WorkspaceID:        params.WorkspaceID,
			ActorID:            params.ActorID,
			Action:             params.Action,
			Key:                key,
			RequestFingerprint: fingerprint,
			ResultType:         finalResult.ResultType,
			ResultID:           finalResult.ResultID,
			ResponsePayload:    payloadBytes,
			CreatedAt:          now,
			ExpiresAt:          now.Add(ttl),
		}

		return store.Save(ctx, tx, record)
	})

	if err != nil {
		return zero, err
	}

	return finalResult.Value, nil
}
