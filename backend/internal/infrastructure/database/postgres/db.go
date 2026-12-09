package postgres

import (
	"database/sql"
	"fmt"
	"net"
	"net/url"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// DBConfig holds all parameters needed to open a PostgreSQL connection.
// When URL is set it is used as the connection string and the individual
// fields are ignored, except Schema and SSLMode, which fill in a
// search_path or sslmode the URL does not specify itself.
type DBConfig struct {
	URL      string
	Host     string
	Port     string
	Database string
	Username string
	Password string
	Schema   string
	SSLMode  string
}

// The pool. database/sql keeps only two idle connections by default, so each
// page's burst of requests opened fresh (often TLS) connections to the
// database — several round trips each — and threw them away after. These keep
// a burst's worth warm (from Gigz). Recycling bounds how long a connection
// lives, so a failover or a credential rotation is picked up.
const (
	MaxOpenConns    = 20
	MaxIdleConns    = 20
	ConnMaxIdleTime = 5 * time.Minute
	ConnMaxLifetime = 30 * time.Minute
)

// NewPostgresDB opens a *sql.DB connection using the provided config.
// The caller is responsible for calling db.Close() on shutdown.
func NewPostgresDB(cfg DBConfig) (*sql.DB, error) {
	db, err := sql.Open("pgx", ConnString(cfg))
	if err != nil {
		return nil, fmt.Errorf("postgres: open: %w", err)
	}
	db.SetMaxOpenConns(MaxOpenConns)
	db.SetMaxIdleConns(MaxIdleConns)
	db.SetConnMaxIdleTime(ConnMaxIdleTime)
	db.SetConnMaxLifetime(ConnMaxLifetime)
	return db, nil
}

// ConnString builds the postgres:// URL for cfg. Credentials are escaped, so
// passwords containing URL delimiters (@ / # ? :) — common in generated
// platform passwords — connect as written.
func ConnString(cfg DBConfig) string {
	if cfg.URL != "" {
		return withDefaults(cfg)
	}
	q := url.Values{}
	q.Set("sslmode", cfg.SSLMode)
	q.Set("search_path", cfg.Schema)
	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(cfg.Username, cfg.Password),
		Host:     net.JoinHostPort(cfg.Host, cfg.Port),
		Path:     "/" + cfg.Database,
		RawQuery: q.Encode(),
	}
	return u.String()
}

// withDefaults returns cfg.URL with cfg.Schema and cfg.SSLMode added where the
// URL leaves search_path or sslmode unset. A URL that does not parse is
// returned unchanged so the driver reports the error.
func withDefaults(cfg DBConfig) string {
	u, err := url.Parse(cfg.URL)
	if err != nil {
		return cfg.URL
	}
	q := u.Query()
	if q.Get("search_path") == "" && cfg.Schema != "" {
		q.Set("search_path", cfg.Schema)
	}
	if q.Get("sslmode") == "" && cfg.SSLMode != "" {
		q.Set("sslmode", cfg.SSLMode)
	}
	u.RawQuery = q.Encode()
	return u.String()
}

// ConfigFromEnv reads the database settings shared by the API and the migrate
// CLI. DATABASE_URL, which most hosting platforms inject, takes precedence
// over the BLUEPRINT_DB_* fields. getenv is usually os.Getenv.
//
// BLUEPRINT_DB_SCHEMA defaults to "public". BLUEPRINT_DB_SSLMODE defaults to
// "disable" for the local Docker database only: with DATABASE_URL set, an
// unset sslmode is left to the URL and the driver.
func ConfigFromEnv(getenv func(string) string) DBConfig {
	cfg := DBConfig{
		URL:      getenv("DATABASE_URL"),
		Host:     getenv("BLUEPRINT_DB_HOST"),
		Port:     getenv("BLUEPRINT_DB_PORT"),
		Database: getenv("BLUEPRINT_DB_DATABASE"),
		Username: getenv("BLUEPRINT_DB_USERNAME"),
		Password: getenv("BLUEPRINT_DB_PASSWORD"),
		Schema:   getenv("BLUEPRINT_DB_SCHEMA"),
		SSLMode:  getenv("BLUEPRINT_DB_SSLMODE"),
	}
	if cfg.Schema == "" {
		cfg.Schema = "public"
	}
	if cfg.SSLMode == "" && cfg.URL == "" {
		cfg.SSLMode = "disable"
	}
	return cfg
}
