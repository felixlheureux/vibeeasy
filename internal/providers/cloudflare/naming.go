package cloudflare

import (
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/vibeeasy/platform/internal/platform/id"
)

// DatabaseName returns the deterministic Cloudflare D1 database name for an app and environment.
func DatabaseName(appID uuid.UUID, envName string) string {
	cleanEnv := strings.ToLower(strings.TrimSpace(envName))
	if cleanEnv == "" {
		cleanEnv = "sandbox"
	}
	return fmt.Sprintf("d1_vibeeasy_%s_%s", id.Encode(appID), cleanEnv)
}

// ScriptName returns the deterministic Cloudflare Worker script name for an app and environment.
func ScriptName(appID uuid.UUID, envName string) string {
	cleanEnv := strings.ToLower(strings.TrimSpace(envName))
	if cleanEnv == "" {
		cleanEnv = "sandbox"
	}
	return fmt.Sprintf("app_%s_%s", id.Encode(appID), cleanEnv)
}
