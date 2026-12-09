package postgres

import (
	"context"
	"testing"

	"backend/internal/domain"
)

func setupUsersTable(t *testing.T) {
	t.Helper()
	_, err := testDB.Exec(`
		CREATE TABLE IF NOT EXISTS users (
			id           BIGSERIAL    PRIMARY KEY,
			firebase_uid TEXT         UNIQUE,
			name         TEXT         NOT NULL DEFAULT '',
			email        TEXT,
			photo_url    TEXT,
			created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
			updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
		)`)
	if err != nil {
		t.Fatalf("setupUsersTable: %v", err)
	}
	t.Cleanup(func() {
		_, _ = testDB.Exec(`DROP TABLE IF EXISTS users`)
	})
}

func TestUserRepository_Upsert_Create(t *testing.T) {
	setupUsersTable(t)
	repo := NewUserRepository(testDB)

	u := &domain.User{
		FirebaseUID: "uid-001",
		Name:        "Alice",
		Email:       "alice@example.com",
		PhotoURL:    "https://example.com/alice.png",
	}
	got, err := repo.Upsert(context.Background(), u)
	if err != nil {
		t.Fatalf("Upsert() unexpected error: %v", err)
	}
	if got.ID == 0 {
		t.Error("expected non-zero ID after upsert")
	}
	if got.FirebaseUID != u.FirebaseUID {
		t.Errorf("FirebaseUID: got %q, want %q", got.FirebaseUID, u.FirebaseUID)
	}
	if got.Name != u.Name {
		t.Errorf("Name: got %q, want %q", got.Name, u.Name)
	}
	if got.Email != u.Email {
		t.Errorf("Email: got %q, want %q", got.Email, u.Email)
	}
	if got.PhotoURL != u.PhotoURL {
		t.Errorf("PhotoURL: got %q, want %q", got.PhotoURL, u.PhotoURL)
	}
}

func TestUserRepository_Upsert_Update(t *testing.T) {
	setupUsersTable(t)
	repo := NewUserRepository(testDB)

	first := &domain.User{
		FirebaseUID: "uid-002",
		Name:        "Bob",
		Email:       "bob@example.com",
		PhotoURL:    "",
	}
	created, err := repo.Upsert(context.Background(), first)
	if err != nil {
		t.Fatalf("first Upsert() error: %v", err)
	}

	updated := &domain.User{
		FirebaseUID: "uid-002",
		Name:        "Bob Updated",
		Email:       "bob+new@example.com",
		PhotoURL:    "https://example.com/bob.png",
	}
	got, err := repo.Upsert(context.Background(), updated)
	if err != nil {
		t.Fatalf("second Upsert() error: %v", err)
	}
	if got.ID != created.ID {
		t.Errorf("expected same ID on update: got %d, want %d", got.ID, created.ID)
	}
	if got.Name != "Bob Updated" {
		t.Errorf("Name: got %q, want %q", got.Name, "Bob Updated")
	}
	if got.Email != "bob+new@example.com" {
		t.Errorf("Email: got %q, want %q", got.Email, "bob+new@example.com")
	}
}

func TestUserRepository_DeleteByFirebaseUID(t *testing.T) {
	setupUsersTable(t)
	repo := NewUserRepository(testDB)

	u := &domain.User{
		FirebaseUID: "uid-003",
		Name:        "Carol",
		Email:       "carol@example.com",
	}
	if _, err := repo.Upsert(context.Background(), u); err != nil {
		t.Fatalf("Upsert() error: %v", err)
	}

	if err := repo.DeleteByFirebaseUID(context.Background(), "uid-003"); err != nil {
		t.Fatalf("DeleteByFirebaseUID() error: %v", err)
	}

	// Confirm record is gone.
	var count int
	if err := testDB.QueryRow(`SELECT COUNT(*) FROM users WHERE firebase_uid = $1`, "uid-003").Scan(&count); err != nil {
		t.Fatalf("count query error: %v", err)
	}
	if count != 0 {
		t.Errorf("expected 0 rows after delete, got %d", count)
	}
}

func TestUserRepository_CreateIfMissing_CreatesOnSignUp(t *testing.T) {
	setupUsersTable(t)
	u, created, err := NewUserRepository(testDB).CreateIfMissing(context.Background(),
		&domain.User{FirebaseUID: "new-1", Name: "Ada", Email: "ada@example.com", PhotoURL: "https://img/a.png"})
	if err != nil {
		t.Fatalf("CreateIfMissing: %v", err)
	}
	if !created {
		t.Error("created = false for a new user, want true")
	}
	if u.ID == 0 || u.Name != "Ada" || u.Email != "ada@example.com" || u.PhotoURL != "https://img/a.png" {
		t.Errorf("user = %+v", u)
	}
}

func TestUserRepository_CreateIfMissing_LeavesAnExistingUserAlone(t *testing.T) {
	setupUsersTable(t)
	repo := NewUserRepository(testDB)
	ctx := context.Background()

	first, _, err := repo.CreateIfMissing(ctx, &domain.User{FirebaseUID: "new-2", Name: "Countess Lovelace", Email: "ada@example.com", PhotoURL: "https://img/a.png"})
	if err != nil {
		t.Fatal(err)
	}
	// Signing in again, e.g. "Continue with Google" with a different display name.
	again, created, err := repo.CreateIfMissing(ctx, &domain.User{FirebaseUID: "new-2", Name: "Ada L.", Email: "other@example.com"})
	if err != nil {
		t.Fatal(err)
	}
	if created {
		t.Error("created = true for an existing user")
	}
	if again.ID != first.ID || again.Name != "Countess Lovelace" || again.Email != "ada@example.com" || again.PhotoURL != "https://img/a.png" {
		t.Errorf("existing user changed: got %+v, want %+v", again, first)
	}
	if !again.UpdatedAt.Equal(first.UpdatedAt) {
		t.Error("updated_at moved: the existing row must not be written")
	}

	var n int
	if err := testDB.QueryRow(`SELECT count(*) FROM users WHERE firebase_uid = 'new-2'`).Scan(&n); err != nil || n != 1 {
		t.Errorf("rows = %d (err %v), want exactly 1", n, err)
	}
}

func TestUserRepository_CreateIfMissing_ExistingRowWithNullColumns(t *testing.T) {
	// email and photo_url are nullable in the real schema (rows from before
	// they existed); returning such a row must not fail.
	setupUsersTable(t)
	if _, err := testDB.Exec(`INSERT INTO users (firebase_uid, name, email, photo_url) VALUES ('new-3', 'Alan', NULL, NULL)`); err != nil {
		t.Fatal(err)
	}
	u, created, err := NewUserRepository(testDB).CreateIfMissing(context.Background(), &domain.User{FirebaseUID: "new-3", Email: "alan@example.com"})
	if err != nil {
		t.Fatalf("CreateIfMissing: %v", err)
	}
	if created || u.Name != "Alan" || u.Email != "" || u.PhotoURL != "" {
		t.Errorf("got %+v created=%v", u, created)
	}
}
