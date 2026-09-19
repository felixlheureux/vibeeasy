package contract

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/testapp"
)

var sharedHarness *testapp.PostgresHarness

func TestMain(m *testing.M) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	harness, err := testapp.StartPostgres(ctx)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Notice: Testcontainers PostgreSQL not available: %v\n", err)
	} else {
		sharedHarness = harness
	}

	exitCode := m.Run()

	if sharedHarness != nil {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cleanupCancel()
		_ = sharedHarness.Close(cleanupCtx)
	}

	os.Exit(exitCode)
}
