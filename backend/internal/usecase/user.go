package usecase

import (
	"context"

	"backend/internal/domain"
)

// UserRepository persists user profile data.
type UserRepository interface {
	Upsert(ctx context.Context, u *domain.User) (*domain.User, error)
	// CreateIfMissing creates the user's row on sign-up — and on any sign-in,
	// since "Continue with Google" can't tell the two apart. An existing row
	// is returned untouched; created reports whether this call made it.
	CreateIfMissing(ctx context.Context, u *domain.User) (user *domain.User, created bool, err error)
	DeleteByFirebaseUID(ctx context.Context, firebaseUID string) error
}
