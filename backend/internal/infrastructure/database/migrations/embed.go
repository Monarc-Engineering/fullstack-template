// Package migrations holds the goose SQL migrations and compiles them into
// the binaries that import it, so cmd/migrate runs from any directory —
// including a container image that ships only the binary.
package migrations

import "embed"

// FS holds every *.sql migration in this directory.
//
//go:embed *.sql
var FS embed.FS
