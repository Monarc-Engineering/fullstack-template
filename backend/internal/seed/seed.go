// Package seed fills a development database with demo data, through the same
// repositories the API uses. Extend Run as your schema grows; keep every step
// idempotent (upserts keyed on stable ids) so `make seed` can run any time.
package seed

import (
	"context"
	"database/sql"
	"fmt"
	"strings"

	"backend/internal/domain"
	"backend/internal/infrastructure/database/postgres"
)

// Users are the demo accounts. Their Firebase UIDs start with "seed-", so they
// never collide with real sign-ins and are easy to find or delete.
var Users = []domain.User{
	{FirebaseUID: "seed-ada", Name: "Ada Lovelace", Email: "ada@example.com"},
	{FirebaseUID: "seed-grace", Name: "Grace Hopper", Email: "grace@example.com"},
	{FirebaseUID: "seed-alan", Name: "Alan Turing", Email: "alan@example.com"},
}

// Summary says what Run wrote.
type Summary struct {
	Users int
}

// Allowed refuses shared environments: seeding is for local and throwaway
// databases only.
func Allowed(env string) error {
	switch strings.ToLower(strings.TrimSpace(env)) {
	case "staging", "production":
		return fmt.Errorf("seed: refusing to run with ENV=%s", strings.TrimSpace(env))
	}
	return nil
}

// Run upserts the demo data. Running it again updates the same rows.
func Run(ctx context.Context, db *sql.DB) (Summary, error) {
	users := postgres.NewUserRepository(db)
	var sum Summary
	for _, u := range Users {
		if _, err := users.Upsert(ctx, &u); err != nil {
			return sum, fmt.Errorf("seed: user %s: %w", u.FirebaseUID, err)
		}
		sum.Users++
	}
	return sum, nil
}
