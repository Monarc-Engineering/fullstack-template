// Command seed fills the development database with demo data. Rerunning it
// updates the same rows. It refuses to run with ENV=staging or production.
//
//	make seed
package main

import (
	"context"
	"fmt"
	"log"
	"os"

	_ "github.com/joho/godotenv/autoload"

	"backend/internal/infrastructure/database/postgres"
	"backend/internal/seed"
)

func main() {
	if err := seed.Allowed(os.Getenv("ENV")); err != nil {
		log.Fatal(err)
	}

	// Same settings as the API: DATABASE_URL, or the BLUEPRINT_DB_* fields.
	db, err := postgres.NewPostgresDB(postgres.ConfigFromEnv(os.Getenv))
	if err != nil {
		log.Fatalf("seed: database: %v", err)
	}
	defer db.Close()

	sum, err := seed.Run(context.Background(), db)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Printf("Seeded %d demo users.\n", sum.Users)
}
