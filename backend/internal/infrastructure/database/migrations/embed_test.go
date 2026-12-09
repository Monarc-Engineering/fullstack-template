package migrations

import (
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

// Every .sql file in this directory must be compiled into FS, or the migrate
// binary in the production image would silently skip it.
func TestFS_EmbedsEveryMigration(t *testing.T) {
	onDisk, err := filepath.Glob("*.sql")
	if err != nil {
		t.Fatal(err)
	}
	if len(onDisk) == 0 {
		t.Fatal("no .sql migrations found on disk")
	}
	embedded, err := fs.Glob(FS, "*.sql")
	if err != nil {
		t.Fatal(err)
	}
	slices.Sort(onDisk)
	slices.Sort(embedded)
	if !slices.Equal(onDisk, embedded) {
		t.Errorf("embedded %v, on disk %v", embedded, onDisk)
	}
	for _, name := range onDisk {
		want, _ := os.ReadFile(name)
		got, _ := fs.ReadFile(FS, name)
		if string(got) != string(want) {
			t.Errorf("%s: embedded content differs from disk", name)
		}
	}
}
