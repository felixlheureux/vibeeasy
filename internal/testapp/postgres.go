package testapp

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/pressly/goose/v3"
	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/pgdialect"
	"github.com/uptrace/bun/driver/pgdriver"
)

// PostgresHarness manages a shared PostgreSQL container for integration testing.
type PostgresHarness struct {
	container  *postgres.PostgresContainer
	baseURL    string // e.g., postgres://postgres:postgres@localhost:54321/
	adminDB    *sql.DB
	templateDB string
	mu         sync.Mutex
}

// StartPostgres starts a PostgreSQL 18 container and prepares a fully migrated template database.
func StartPostgres(ctx context.Context) (*PostgresHarness, error) {
	pgContainer, err := postgres.Run(ctx,
		"postgres:18-alpine",
		postgres.WithDatabase("postgres"),
		postgres.WithUsername("postgres"),
		postgres.WithPassword("postgres"),
		postgres.BasicWaitStrategies(),
	)
	if err != nil {
		return nil, fmt.Errorf("start postgres container: %w", err)
	}

	connStr, err := pgContainer.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("get postgres connection string: %w", err)
	}

	// Connect to default admin db "postgres"
	adminConn := pgdriver.NewConnector(pgdriver.WithDSN(connStr))
	adminDB := sql.OpenDB(adminConn)
	if err := adminDB.PingContext(ctx); err != nil {
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("ping admin db: %w", err)
	}

	// Base URL without database name
	parsedURL, err := url.Parse(connStr)
	if err != nil {
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("parse connection string: %w", err)
	}

	var userPart string
	if parsedURL.User != nil {
		userPart = parsedURL.User.String() + "@"
	}
	baseURL := fmt.Sprintf("%s://%s%s/", parsedURL.Scheme, userPart, parsedURL.Host)

	// Create vibeeasy_template
	templateDB := "vibeeasy_template"
	_, err = adminDB.ExecContext(ctx, fmt.Sprintf("DROP DATABASE IF EXISTS %s WITH (FORCE);", templateDB))
	if err != nil {
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("drop existing template db: %w", err)
	}

	_, err = adminDB.ExecContext(ctx, fmt.Sprintf("CREATE DATABASE %s;", templateDB))
	if err != nil {
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("create template db: %w", err)
	}

	// Run Goose migrations on template database
	templateConnStr := fmt.Sprintf("%s%s?sslmode=disable", baseURL, templateDB)
	tempConn := pgdriver.NewConnector(pgdriver.WithDSN(templateConnStr))
	tempDB := sql.OpenDB(tempConn)

	migDir, err := findMigrationsDir()
	if err != nil {
		_ = tempDB.Close()
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("find migrations directory: %w", err)
	}

	if err := goose.SetDialect("postgres"); err != nil {
		_ = tempDB.Close()
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("set goose dialect: %w", err)
	}

	if err := goose.UpContext(ctx, tempDB, migDir); err != nil {
		_ = tempDB.Close()
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("run goose migrations on template db: %w", err)
	}
	_ = tempDB.Close()

	// Disallow connections to template to permit cloning
	_, err = adminDB.ExecContext(ctx, fmt.Sprintf("ALTER DATABASE %s WITH ALLOW_CONNECTIONS false;", templateDB))
	if err != nil {
		_ = adminDB.Close()
		_ = testcontainers.TerminateContainer(pgContainer)
		return nil, fmt.Errorf("disallow connections to template db: %w", err)
	}

	return &PostgresHarness{
		container:  pgContainer,
		baseURL:    baseURL,
		adminDB:    adminDB,
		templateDB: templateDB,
	}, nil
}

// NewTestDatabase clones the pre-migrated template into a fresh, isolated test database.
func (h *PostgresHarness) NewTestDatabase(ctx context.Context) (*bun.DB, string, func(), error) {
	h.mu.Lock()
	defer h.mu.Unlock()

	dbName := "test_" + strings.ReplaceAll(uuid.New().String(), "-", "")[:16]

	_, err := h.adminDB.ExecContext(ctx, fmt.Sprintf("CREATE DATABASE %s TEMPLATE %s;", dbName, h.templateDB))
	if err != nil {
		return nil, "", nil, fmt.Errorf("clone test database from template: %w", err)
	}

	dbURL := fmt.Sprintf("%s%s?sslmode=disable", h.baseURL, dbName)
	conn := pgdriver.NewConnector(
		pgdriver.WithDSN(dbURL),
		pgdriver.WithTimeout(5*time.Second),
	)
	sqldb := sql.OpenDB(conn)
	sqldb.SetMaxOpenConns(20)
	sqldb.SetMaxIdleConns(5)

	bunDB := bun.NewDB(sqldb, pgdialect.New())

	cleanup := func() {
		_ = bunDB.Close()
		dropCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		h.mu.Lock()
		defer h.mu.Unlock()
		_, _ = h.adminDB.ExecContext(dropCtx, fmt.Sprintf("DROP DATABASE IF EXISTS %s WITH (FORCE);", dbName))
	}

	return bunDB, dbURL, cleanup, nil
}

// Close tears down the PostgreSQL container and admin connection.
func (h *PostgresHarness) Close(ctx context.Context) error {
	h.mu.Lock()
	defer h.mu.Unlock()

	if h.adminDB != nil {
		_ = h.adminDB.Close()
	}

	if h.container != nil {
		return testcontainers.TerminateContainer(h.container)
	}

	return nil
}

func findMigrationsDir() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}

	for {
		candidate := filepath.Join(dir, "migrations")
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}

	return "", fmt.Errorf("could not find migrations directory in parent tree")
}
