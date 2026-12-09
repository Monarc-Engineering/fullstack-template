package postgres

import (
	"database/sql"
	"fmt"
	"net"
	"net/url"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// DBConfig holds all parameters needed to open a PostgreSQL connection.
type DBConfig struct {
	Host     string
	Port     string
	Database string
	Username string
	Password string
	Schema   string
	SSLMode  string
}

// NewPostgresDB opens a *sql.DB connection using the provided config.
// The caller is responsible for calling db.Close() on shutdown.
func NewPostgresDB(cfg DBConfig) (*sql.DB, error) {
	db, err := sql.Open("pgx", ConnString(cfg))
	if err != nil {
		return nil, fmt.Errorf("postgres: open: %w", err)
	}
	return db, nil
}

// ConnString builds the postgres:// URL for cfg. Credentials are escaped, so
// passwords containing URL delimiters (@ / # ? :) — common in generated
// platform passwords — connect as written.
func ConnString(cfg DBConfig) string {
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
