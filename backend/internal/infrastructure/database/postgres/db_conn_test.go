package postgres

import (
	"net/url"
	"testing"
)

func TestConnString_EscapesCredentials(t *testing.T) {
	// Generated platform passwords often contain URL delimiters.
	cfg := DBConfig{
		Host:     "db.internal",
		Port:     "5432",
		Database: "app",
		Username: "app@tenant",
		Password: "p@ss/w#rd?x:y%z",
		Schema:   "public",
		SSLMode:  "require",
	}

	u, err := url.Parse(ConnString(cfg))
	if err != nil {
		t.Fatalf("ConnString produced an unparseable URL: %v", err)
	}
	if got := u.User.Username(); got != cfg.Username {
		t.Errorf("username = %q, want %q", got, cfg.Username)
	}
	if got, _ := u.User.Password(); got != cfg.Password {
		t.Errorf("password = %q, want %q", got, cfg.Password)
	}
	if u.Host != "db.internal:5432" {
		t.Errorf("host = %q, want db.internal:5432", u.Host)
	}
	if u.Path != "/app" {
		t.Errorf("path = %q, want /app", u.Path)
	}
	q := u.Query()
	if q.Get("sslmode") != "require" {
		t.Errorf("sslmode = %q, want require", q.Get("sslmode"))
	}
	if q.Get("search_path") != "public" {
		t.Errorf("search_path = %q, want public", q.Get("search_path"))
	}
}
