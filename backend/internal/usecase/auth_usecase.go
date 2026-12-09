package usecase

import "context"

// FirebaseToken holds the verified claims extracted from a Firebase ID token.
type FirebaseToken struct {
	UID      string `json:"uid"`
	Email    string `json:"email"`
	Name     string `json:"name"`
	PhotoURL string `json:"photoUrl"`
	// EmailVerified is Firebase's email_verified claim. Google sign-ins arrive
	// verified; email/password accounts only after the verification link.
	EmailVerified bool           `json:"emailVerified"`
	Claims        map[string]any `json:"claims"`
}

// FirebaseTokenVerifier verifies the two kinds of Firebase credential the API
// accepts as a bearer token: an ID token (mobile app, browser calls) and a
// session cookie (the web app's server, calling on the signed-in user's behalf).
type FirebaseTokenVerifier interface {
	VerifyIDToken(ctx context.Context, idToken string) (*FirebaseToken, error)
	VerifySessionCookie(ctx context.Context, sessionCookie string) (*FirebaseToken, error)
}

// FirebaseAdminClient extends FirebaseTokenVerifier with Firebase user-management operations.
type FirebaseAdminClient interface {
	FirebaseTokenVerifier
	GetUserByEmail(ctx context.Context, email string) (string, error)
	UpdateUserPassword(ctx context.Context, uid, newPassword string) error
}
