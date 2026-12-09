package seed

import (
	"context"
	"database/sql"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/testcontainers/testcontainers-go"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
	"github.com/testcontainers/testcontainers-go/wait"

	"backend/internal/infrastructure/database/migrations"
)

// migratedDB starts Postgres and applies the real migrations, so the seed is
// tested against the schema it will meet in development.
func migratedDB(t *testing.T) *sql.DB {
	t.Helper()
	ctx := context.Background()
	container, err := tcpostgres.Run(ctx, "postgres:16",
		tcpostgres.WithDatabase("seed"), tcpostgres.WithUsername("user"), tcpostgres.WithPassword("password"),
		testcontainers.WithWaitStrategy(wait.ForLog("database system is ready to accept connections").WithOccurrence(2).WithStartupTimeout(30*time.Second)),
	)
	if err != nil {
		t.Fatalf("start postgres: %v", err)
	}
	t.Cleanup(func() { _ = container.Terminate(ctx) })

	dsn, err := container.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })

	goose.SetBaseFS(migrations.FS)
	t.Cleanup(func() { goose.SetBaseFS(nil) })
	if err := goose.SetDialect("postgres"); err != nil {
		t.Fatal(err)
	}
	if err := goose.Up(db, "."); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	return db
}

func TestRun_SeedsDemoUsersAndCanRunAgain(t *testing.T) {
	db := migratedDB(t)
	ctx := context.Background()

	for i := 0; i < 2; i++ {
		sum, err := Run(ctx, db)
		if err != nil {
			t.Fatalf("run %d: %v", i+1, err)
		}
		if sum.Users != len(Users) {
			t.Errorf("run %d: seeded %d users, want %d", i+1, sum.Users, len(Users))
		}
	}

	var n int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM users WHERE firebase_uid LIKE 'seed-%'`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != len(Users) {
		t.Errorf("users after two runs = %d, want %d (no duplicates)", n, len(Users))
	}
}

func TestAllowed_RefusesSharedEnvironments(t *testing.T) {
	for env, ok := range map[string]bool{"": true, "local": true, "development": true, "staging": false, "production": false, " Production ": false} {
		if err := Allowed(env); (err == nil) != ok {
			t.Errorf("Allowed(%q) = %v, want allowed=%v", env, err, ok)
		}
	}
}
