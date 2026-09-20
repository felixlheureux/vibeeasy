package config

import (
	"fmt"
	"strings"
	"time"

	"github.com/caarlos0/env/v11"
)

const (
	EnvDevelopment = "development"
	EnvStaging     = "staging"
	EnvProduction  = "production"
)

// Config holds all validated configuration for the platform.
type Config struct {
	Environment  string           `env:"ENVIRONMENT" envDefault:"development"`
	Port         int              `env:"PORT" envDefault:"8080"`
	ReadTimeout  time.Duration    `env:"READ_TIMEOUT" envDefault:"15s"`
	WriteTimeout time.Duration    `env:"WRITE_TIMEOUT" envDefault:"30s"`
	Database     DatabaseConfig
	Logging      LoggingConfig
	Cloudflare   CloudflareConfig
	GitHub       GitHubConfig
	AWS          AWSConfig
}

// DatabaseConfig holds PostgreSQL persistence settings.
type DatabaseConfig struct {
	URL          string `env:"DATABASE_URL" envDefault:"postgres://postgres:postgres@localhost:5432/vibeeasy_dev?sslmode=disable"`
	MaxOpenConns int    `env:"DB_MAX_OPEN_CONNS" envDefault:"25"`
	MaxIdleConns int    `env:"DB_MAX_IDLE_CONNS" envDefault:"10"`
}

// LoggingConfig holds log verbosity and output formatting.
type LoggingConfig struct {
	Level  string `env:"LOG_LEVEL" envDefault:"debug"`
	Format string `env:"LOG_FORMAT" envDefault:"text"`
}

// CloudflareConfig holds optional Cloudflare Workers for Platforms and Sandbox Bridge settings.
type CloudflareConfig struct {
	Enabled             bool   `env:"CLOUDFLARE_ENABLED" envDefault:"false"`
	Environment         string `env:"CF_ENV" envDefault:"development"`
	AccountID           string `env:"CLOUDFLARE_ACCOUNT_ID"`
	APIToken            string `env:"CLOUDFLARE_API_TOKEN"`
	SandboxEnabled      bool   `env:"CF_SANDBOX_ENABLED" envDefault:"false"`
	SandboxBridgeURL    string `env:"CF_SANDBOX_BRIDGE_URL"`
	SandboxBridgeToken  string `env:"CF_SANDBOX_BRIDGE_TOKEN"`
	SandboxAccessSecret string `env:"CF_SANDBOX_ACCESS_SECRET"`
}

// GitHubConfig holds managed repository integration settings.
type GitHubConfig struct {
	Enabled        bool   `env:"GITHUB_ENABLED" envDefault:"false"`
	AppID          int64  `env:"GITHUB_APP_ID"`
	PrivateKey     string `env:"GITHUB_APP_PRIVATE_KEY"`
	InstallationID int64  `env:"GITHUB_INSTALLATION_ID"`
	Token           string `env:"GITHUB_TOKEN"`
	Organization    string `env:"GITHUB_ORGANIZATION" envDefault:"vibeeasy"`
	StarterTemplate string `env:"GITHUB_STARTER_TEMPLATE" envDefault:"vibeeasy/starter"`
}

// AWSConfig holds optional AWS SQS and S3 settings.
type AWSConfig struct {
	Enabled         bool   `env:"AWS_ENABLED" envDefault:"false"`
	Environment     string `env:"AWS_ENV" envDefault:"development"`
	Region          string `env:"AWS_REGION" envDefault:"us-east-1"`
	QueueURL        string `env:"AWS_SQS_QUEUE_URL"`
	ArtifactsBucket string `env:"AWS_S3_ARTIFACTS_BUCKET"`
}

// Load parses environment variables into Config and validates required invariants.
func Load() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, fmt.Errorf("parse environment config: %w", err)
	}

	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("validate config: %w", err)
	}

	return cfg, nil
}

// Validate ensures configuration safety rules and invariants are upheld.
func (c *Config) Validate() error {
	switch c.Environment {
	case EnvDevelopment, EnvStaging, EnvProduction:
		// valid
	default:
		return fmt.Errorf("invalid ENVIRONMENT '%s': must be one of [%s, %s, %s]",
			c.Environment, EnvDevelopment, EnvStaging, EnvProduction)
	}

	// In development, protect against accidental production provider credentials
	if c.Environment == EnvDevelopment {
		if c.Cloudflare.Enabled && strings.EqualFold(c.Cloudflare.Environment, EnvProduction) {
			return fmt.Errorf("safety guard: CF_ENV cannot be 'production' when ENVIRONMENT is 'development'")
		}
		if c.AWS.Enabled && strings.EqualFold(c.AWS.Environment, EnvProduction) {
			return fmt.Errorf("safety guard: AWS_ENV cannot be 'production' when ENVIRONMENT is 'development'")
		}
	}

	// Validate Cloudflare when enabled
	if c.Cloudflare.Enabled {
		if strings.TrimSpace(c.Cloudflare.AccountID) == "" {
			return fmt.Errorf("CLOUDFLARE_ACCOUNT_ID is required when CLOUDFLARE_ENABLED is true")
		}
		if strings.TrimSpace(c.Cloudflare.APIToken) == "" {
			return fmt.Errorf("CLOUDFLARE_API_TOKEN is required when CLOUDFLARE_ENABLED is true")
		}
	}
	if c.Cloudflare.SandboxEnabled {
		if strings.TrimSpace(c.Cloudflare.SandboxBridgeURL) == "" {
			return fmt.Errorf("CF_SANDBOX_BRIDGE_URL is required when CF_SANDBOX_ENABLED is true")
		}
		if strings.TrimSpace(c.Cloudflare.SandboxBridgeToken) == "" {
			return fmt.Errorf("CF_SANDBOX_BRIDGE_TOKEN is required when CF_SANDBOX_ENABLED is true")
		}
	}

	// Validate GitHub when enabled
	if c.GitHub.Enabled {
		if c.GitHub.Token == "" && (c.GitHub.AppID == 0 || c.GitHub.PrivateKey == "" || c.GitHub.InstallationID == 0) {
			return fmt.Errorf("GITHUB_TOKEN or (GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_INSTALLATION_ID) required when GITHUB_ENABLED is true")
		}
	}

	// In production, Sandbox and GitHub MUST be enabled and configured
	if c.IsProduction() {
		if !c.Cloudflare.SandboxEnabled {
			return fmt.Errorf("CF_SANDBOX_ENABLED must be true in production")
		}
		if !c.GitHub.Enabled {
			return fmt.Errorf("GITHUB_ENABLED must be true in production")
		}
		if strings.TrimSpace(c.Cloudflare.SandboxAccessSecret) == "" {
			return fmt.Errorf("CF_SANDBOX_ACCESS_SECRET is required in production")
		}
	}

	// Validate AWS when enabled
	if c.AWS.Enabled {
		if strings.TrimSpace(c.AWS.Region) == "" {
			return fmt.Errorf("AWS_REGION is required when AWS_ENABLED is true")
		}
	}

	// Validate Log Format
	switch strings.ToLower(c.Logging.Format) {
	case "text", "json":
		// valid
	default:
		return fmt.Errorf("invalid LOG_FORMAT '%s': must be 'text' or 'json'", c.Logging.Format)
	}

	// Validate Log Level
	switch strings.ToLower(c.Logging.Level) {
	case "debug", "info", "warn", "error":
		// valid
	default:
		return fmt.Errorf("invalid LOG_LEVEL '%s': must be 'debug', 'info', 'warn', or 'error'", c.Logging.Level)
	}

	return nil
}

// IsProduction returns true if running in production mode.
func (c *Config) IsProduction() bool {
	return c.Environment == EnvProduction
}

// IsDevelopment returns true if running in local development mode.
func (c *Config) IsDevelopment() bool {
	return c.Environment == EnvDevelopment
}
