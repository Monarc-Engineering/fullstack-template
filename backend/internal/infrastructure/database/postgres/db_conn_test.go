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

func envFrom(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func TestConfigFromEnv_Fields(t *testing.T) {
	cfg := ConfigFromEnv(envFrom(map[string]string{
		"BLUEPRINT_DB_HOST":     "localhost",
		"BLUEPRINT_DB_PORT":     "5432",
		"BLUEPRINT_DB_DATABASE": "app",
		"BLUEPRINT_DB_USERNAME": "user",
		"BLUEPRINT_DB_PASSWORD": "secret",
	}))
	want := DBConfig{Host: "localhost", Port: "5432", Database: "app", Username: "user", Password: "secret", Schema: "public", SSLMode: "disable"}
	if cfg != want {
		t.Errorf("ConfigFromEnv = %+v, want %+v", cfg, want)
	}
}

func TestConfigFromEnv_DatabaseURL(t *testing.T) {
	const dsn = "postgres://u:p@db.example.com:6543/app"
	cfg := ConfigFromEnv(envFrom(map[string]string{"DATABASE_URL": dsn}))
	if cfg.URL != dsn {
		t.Errorf("URL = %q, want %q", cfg.URL, dsn)
	}
	// The local-development "disable" default must not be forced onto a
	// platform URL: an omitted sslmode keeps the driver's own default.
	if cfg.SSLMode != "" {
		t.Errorf("SSLMode = %q, want empty when DATABASE_URL is set", cfg.SSLMode)
	}
}

func TestConnString_DatabaseURL(t *testing.T) {
	tests := []struct {
		name           string
		cfg            DBConfig
		wantSearchPath string
		wantSSLMode    string
		wantHost       string
	}{
		{
			name:           "adds the schema when the URL has none",
			cfg:            DBConfig{URL: "postgres://u:p@db:5432/app", Schema: "public"},
			wantSearchPath: "public",
			wantHost:       "db:5432",
		},
		{
			name:           "keeps the URL's own search_path and sslmode",
			cfg:            DBConfig{URL: "postgresql://u:p@db/app?sslmode=require&search_path=tenant", Schema: "public", SSLMode: "disable"},
			wantSearchPath: "tenant",
			wantSSLMode:    "require",
			wantHost:       "db",
		},
		{
			name:           "applies an explicit sslmode the URL lacks",
			cfg:            DBConfig{URL: "postgres://u:p@db/app", Schema: "public", SSLMode: "verify-full"},
			wantSearchPath: "public",
			wantSSLMode:    "verify-full",
			wantHost:       "db",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			u, err := url.Parse(ConnString(tc.cfg))
			if err != nil {
				t.Fatalf("unparseable: %v", err)
			}
			if u.Host != tc.wantHost {
				t.Errorf("host = %q, want %q", u.Host, tc.wantHost)
			}
			if got := u.Query().Get("search_path"); got != tc.wantSearchPath {
				t.Errorf("search_path = %q, want %q", got, tc.wantSearchPath)
			}
			if got := u.Query().Get("sslmode"); got != tc.wantSSLMode {
				t.Errorf("sslmode = %q, want %q", got, tc.wantSSLMode)
			}
		})
	}
}

func TestNewPostgresDB_KeepsABurstOfConnectionsWarm(t *testing.T) {
	// sql.Open does not connect, so this needs no database.
	db, err := NewPostgresDB(DBConfig{Host: "localhost", Port: "5432", Database: "x", Username: "u", Password: "p", Schema: "public", SSLMode: "disable"})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if got := db.Stats().MaxOpenConnections; got != MaxOpenConns {
		t.Errorf("MaxOpenConnections = %d, want %d", got, MaxOpenConns)
	}
}
