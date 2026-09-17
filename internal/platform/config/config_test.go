package config

import (
	"os"
	"testing"
)

func TestLoad_Defaults(t *testing.T) {
	// Clear any polluting env vars
	os.Unsetenv("ENVIRONMENT")
	os.Unsetenv("PORT")
	os.Unsetenv("CLOUDFLARE_ENABLED")
	os.Unsetenv("AWS_ENABLED")
	os.Unsetenv("LOG_LEVEL")
	os.Unsetenv("LOG_FORMAT")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected Load() to succeed with defaults, got error: %v", err)
	}

	if cfg.Environment != EnvDevelopment {
		t.Errorf("expected Environment '%s', got '%s'", EnvDevelopment, cfg.Environment)
	}

	if cfg.Port != 8080 {
		t.Errorf("expected Port 8080, got %d", cfg.Port)
	}

	if cfg.Logging.Level != "debug" {
		t.Errorf("expected Logging.Level 'debug', got '%s'", cfg.Logging.Level)
	}

	if cfg.Logging.Format != "text" {
		t.Errorf("expected Logging.Format 'text', got '%s'", cfg.Logging.Format)
	}

	if cfg.Cloudflare.Enabled {
		t.Error("expected Cloudflare.Enabled to be false by default")
	}

	if cfg.AWS.Enabled {
		t.Error("expected AWS.Enabled to be false by default")
	}
}

func TestLoad_SafetyGuards(t *testing.T) {
	t.Run("fails when CF_ENV=production in development", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "development")
		t.Setenv("CLOUDFLARE_ENABLED", "true")
		t.Setenv("CF_ENV", "production")
		t.Setenv("CLOUDFLARE_ACCOUNT_ID", "acc_123")
		t.Setenv("CLOUDFLARE_API_TOKEN", "token_123")

		_, err := Load()
		if err == nil {
			t.Fatal("expected error when CF_ENV is production in development, got nil")
		}
	})

	t.Run("fails when AWS_ENV=production in development", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "development")
		t.Setenv("AWS_ENABLED", "true")
		t.Setenv("AWS_ENV", "production")
		t.Setenv("AWS_REGION", "us-east-1")

		_, err := Load()
		if err == nil {
			t.Fatal("expected error when AWS_ENV is production in development, got nil")
		}
	})

	t.Run("succeeds when CF_ENV=development in development", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "development")
		t.Setenv("CLOUDFLARE_ENABLED", "true")
		t.Setenv("CF_ENV", "development")
		t.Setenv("CLOUDFLARE_ACCOUNT_ID", "acc_123")
		t.Setenv("CLOUDFLARE_API_TOKEN", "token_123")

		cfg, err := Load()
		if err != nil {
			t.Fatalf("expected valid dev config, got error: %v", err)
		}
		if !cfg.Cloudflare.Enabled {
			t.Error("expected Cloudflare.Enabled to be true")
		}
	})
}

func TestLoad_ValidationErrors(t *testing.T) {
	t.Run("invalid environment", func(t *testing.T) {
		t.Setenv("ENVIRONMENT", "invalid_env")
		_, err := Load()
		if err == nil {
			t.Fatal("expected error for invalid environment, got nil")
		}
	})

	t.Run("invalid log level", func(t *testing.T) {
		t.Setenv("LOG_LEVEL", "superverbose")
		_, err := Load()
		if err == nil {
			t.Fatal("expected error for invalid log level, got nil")
		}
	})

	t.Run("invalid log format", func(t *testing.T) {
		t.Setenv("LOG_FORMAT", "yaml")
		_, err := Load()
		if err == nil {
			t.Fatal("expected error for invalid log format, got nil")
		}
	})
}
