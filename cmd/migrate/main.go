package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"os"

	"github.com/pressly/goose/v3"
	"github.com/uptrace/bun/driver/pgdriver"
	"github.com/vibeeasy/platform/internal/platform/config"
	"github.com/vibeeasy/platform/internal/platform/database"
	"github.com/vibeeasy/platform/internal/platform/logging"
)

const migrationsDir = "migrations"

func main() {
	flag.Usage = func() {
		fmt.Fprintf(os.Stderr, "Usage: migrate [options] <command> [args...]\n\n")
		fmt.Fprintf(os.Stderr, "Commands:\n")
		fmt.Fprintf(os.Stderr, "  up                   Migrate the DB to the most recent version available\n")
		fmt.Fprintf(os.Stderr, "  up-by-one            Migrate the DB up by 1\n")
		fmt.Fprintf(os.Stderr, "  down                 Roll back the version by 1\n")
		fmt.Fprintf(os.Stderr, "  status               Dump the migration status for the current DB\n")
		fmt.Fprintf(os.Stderr, "  version              Print the current version of the database\n")
		fmt.Fprintf(os.Stderr, "  create <name> [sql]  Create a new migration file with name\n")
		fmt.Fprintf(os.Stderr, "  seed                 Seed initial development data (dev only)\n")
	}

	flag.Parse()
	args := flag.Args()

	if len(args) == 0 {
		flag.Usage()
		os.Exit(1)
	}

	command := args[0]
	cmdArgs := args[1:]

	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to load configuration: %v\n", err)
		os.Exit(1)
	}

	logger := logging.NewLogger(cfg.Logging.Level, cfg.Logging.Format, os.Stdout)

	if command == "seed" {
		if !cfg.IsDevelopment() {
			logger.Error("seed command is only allowed in development environment", "environment", cfg.Environment)
			os.Exit(1)
		}
		bunDB, err := database.Connect(cfg.Database)
		if err != nil {
			logger.Error("failed to connect to database for seeding", "error", err)
			os.Exit(1)
		}
		defer bunDB.Close()

		if err := database.SeedDevData(context.Background(), bunDB); err != nil {
			logger.Error("failed to seed development data", "error", err)
			os.Exit(1)
		}
		logger.Info("development database seeded successfully")
		return
	}

	if err := goose.SetDialect("postgres"); err != nil {
		logger.Error("failed to set goose dialect", "error", err)
		os.Exit(1)
	}

	// Commands like "create" do not require a live DB connection
	if command == "create" {
		if len(cmdArgs) == 0 {
			fmt.Fprintf(os.Stderr, "migration name required: migrate create <name> [sql|go]\n")
			os.Exit(1)
		}
		migrationType := "sql"
		if len(cmdArgs) > 1 {
			migrationType = cmdArgs[1]
		}
		if err := goose.Create(nil, migrationsDir, cmdArgs[0], migrationType); err != nil {
			logger.Error("failed to create migration", "error", err)
			os.Exit(1)
		}
		logger.Info("migration created successfully", "name", cmdArgs[0])
		return
	}

	// Connect to database for schema operations
	pgconn := pgdriver.NewConnector(pgdriver.WithDSN(cfg.Database.URL))
	db := sql.OpenDB(pgconn)
	defer db.Close()

	if err := goose.RunContext(context.Background(), command, db, migrationsDir, cmdArgs...); err != nil {
		logger.Error("migration command failed", "command", command, "error", err)
		os.Exit(1)
	}
}
