package firebase

import (
	"context"
	"fmt"

	firebasesdk "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/auth"

	"backend/internal/usecase"
)

// authClientAdapter wraps the Firebase Admin auth.Client and satisfies the
// usecase.FirebaseAdminClient interface without leaking the SDK into the application layer.
type authClientAdapter struct {
	client *auth.Client
}

// NewAuthClient returns a usecase.FirebaseAdminClient from an already-initialised Firebase app.
// Use NewApp to create the app so that the same SDK instance can be shared with other clients
// (e.g. messaging).
func NewAuthClient(ctx context.Context, app *firebasesdk.App) (usecase.FirebaseAdminClient, error) {
	client, err := app.Auth(ctx)
	if err != nil {
		return nil, fmt.Errorf("firebase: init auth client: %w", err)
	}
	return &authClientAdapter{client: client}, nil
}

// VerifyIDToken implements usecase.FirebaseTokenVerifier.
func (a *authClientAdapter) VerifyIDToken(ctx context.Context, idToken string) (*usecase.FirebaseToken, error) {
	tok, err := a.client.VerifyIDToken(ctx, idToken)
	if err != nil {
		return nil, fmt.Errorf("firebase: verify id token: %w", err)
	}
	return toFirebaseToken(tok), nil
}

// VerifySessionCookie implements usecase.FirebaseTokenVerifier. It checks the
// cookie's signature and expiry locally; revocation is not checked per request.
func (a *authClientAdapter) VerifySessionCookie(ctx context.Context, sessionCookie string) (*usecase.FirebaseToken, error) {
	tok, err := a.client.VerifySessionCookie(ctx, sessionCookie)
	if err != nil {
		return nil, fmt.Errorf("firebase: verify session cookie: %w", err)
	}
	return toFirebaseToken(tok), nil
}

func toFirebaseToken(tok *auth.Token) *usecase.FirebaseToken {
	email, _ := tok.Claims["email"].(string)
	name, _ := tok.Claims["name"].(string)
	photoURL, _ := tok.Claims["picture"].(string)
	emailVerified, _ := tok.Claims["email_verified"].(bool)

	return &usecase.FirebaseToken{
		UID:           tok.UID,
		Email:         email,
		Name:          name,
		PhotoURL:      photoURL,
		EmailVerified: emailVerified,
		Claims:        tok.Claims,
	}
}

// GetUserByEmail implements usecase.FirebaseAdminClient.
func (a *authClientAdapter) GetUserByEmail(ctx context.Context, email string) (string, error) {
	user, err := a.client.GetUserByEmail(ctx, email)
	if err != nil {
		return "", fmt.Errorf("firebase: get user by email: %w", err)
	}
	return user.UID, nil
}

// UpdateUserPassword implements usecase.FirebaseAdminClient.
func (a *authClientAdapter) UpdateUserPassword(ctx context.Context, uid, newPassword string) error {
	params := (&auth.UserToUpdate{}).Password(newPassword)
	if _, err := a.client.UpdateUser(ctx, uid, params); err != nil {
		return fmt.Errorf("firebase: update user password: %w", err)
	}
	return nil
}
