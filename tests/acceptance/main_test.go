package acceptance

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/vibeeasy/platform/internal/testapp"
)

var sharedHarness *testapp.PostgresHarness

func TestMain(m *testing.M) {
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

// loadTestBoardArtifact loads or builds the requested TestBoard version artifact.
func loadTestBoardArtifact(t *testing.T, version string) []byte {
	t.Helper()

	appDir, err := filepath.Abs(filepath.Join("..", "..", "apps", "testboard"))
	if err != nil {
		t.Fatalf("resolve testboard directory: %v", err)
	}

	artifactPath := filepath.Join(appDir, fmt.Sprintf("testboard-%s.tar.gz", version))

	// If not already built, run build-artifact.sh
	if _, err := os.Stat(artifactPath); os.IsNotExist(err) {
		cmd := exec.Command("./scripts/build-artifact.sh", version)
		cmd.Dir = appDir
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		if err := cmd.Run(); err != nil {
			t.Fatalf("run build-artifact.sh %s failed: %v", version, err)
		}
	}

	data, err := os.ReadFile(artifactPath)
	if err != nil {
		t.Fatalf("failed to read artifact %s: %v", artifactPath, err)
	}

	return data
}
