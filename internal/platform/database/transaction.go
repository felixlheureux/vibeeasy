package database

import (
	"context"
	"fmt"

	"github.com/uptrace/bun"
)

// RunInTx executes a function within a database transaction, automatically handling
// commit, rollback on error or panic, and error normalization.
func RunInTx(ctx context.Context, db *bun.DB, fn func(ctx context.Context, tx bun.Tx) error) error {
	if db == nil {
		return fn(ctx, bun.Tx{})
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Normalize(fmt.Errorf("begin transaction: %w", err))
	}

	var panicked = true
	defer func() {
		if panicked {
			_ = tx.Rollback()
		}
	}()

	if err := fn(ctx, tx); err != nil {
		panicked = false
		_ = tx.Rollback()
		return Normalize(err)
	}

	panicked = false
	if err := tx.Commit(); err != nil {
		return Normalize(fmt.Errorf("commit transaction: %w", err))
	}

	return nil
}
