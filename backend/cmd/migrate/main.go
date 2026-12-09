package main

import (
	"context"
	"fmt"
	"log"
	"os"

	_ "github.com/joho/godotenv/autoload"
	"github.com/pressly/goose/v3"

	"backend/internal/infrastructure/database/migrations"
	"backend/internal/infrastructure/database/postgres"
)

// migrationsDir is where `create` writes new files, relative to backend/.
// Every other command reads the copies embedded in this binary.
const migrationsDir = "internal/infrastructure/database/migrations"

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: migrate <command> [args]")
		fmt.Fprintln(os.Stderr, "commands: up, up-by-one, down, down-to <version>, reset, status, version, create <name>")
		os.Exit(1)
	}

	if err := goose.SetDialect("postgres"); err != nil {
		log.Fatalf("migrate: set dialect: %v", err)
	}

	command, args := os.Args[1], os.Args[2:]

	// create only touches the filesystem — connect to DB is not needed
	if command == "create" {
		if len(args) == 0 {
			log.Fatal("migrate create: name is required (e.g. make migrate-create name=add_users)")
		}
		if err := goose.Create(nil, migrationsDir, args[0], "sql"); err != nil {
			log.Fatalf("migrate create: %v", err)
		}
		return
	}

	// Same settings as the API: DATABASE_URL, or the BLUEPRINT_DB_* fields.
	db, err := postgres.NewPostgresDB(postgres.ConfigFromEnv(os.Getenv))
	if err != nil {
		log.Fatalf("migrate: database: %v", err)
	}
	defer db.Close()

	goose.SetBaseFS(migrations.FS)
	if err := goose.RunContext(context.Background(), command, db, ".", args...); err != nil {
		log.Fatalf("migrate %s: %v", command, err)
	}
}
