package cloudflare_test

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
	loadDotEnvIfNeeded()

	if os.Getenv("VIBEEASY_CLOUD_TESTS") != "true" {
		os.Exit(m.Run())
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	harness, err := testapp.StartPostgres(ctx)
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to start Testcontainers PostgreSQL: %v\n", err)
		os.Exit(1)
	}
	sharedHarness = harness

	exitCode := m.Run()

	cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cleanupCancel()
	_ = sharedHarness.Close(cleanupCtx)

	os.Exit(exitCode)
}
