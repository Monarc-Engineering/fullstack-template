package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/internal/domain"
	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

// mockUserRepo satisfies usecase.UserRepository for handler tests.
type mockUserRepo struct {
	upserted  *domain.User
	deleted   string
	upsertErr error
	deleteErr error
	// CreateIfMissing
	existing  *domain.User // returned untouched when set
	created   *domain.User
	createErr error
}

func (m *mockUserRepo) CreateIfMissing(_ context.Context, u *domain.User) (*domain.User, bool, error) {
	if m.createErr != nil {
		return nil, false, m.createErr
	}
	if m.existing != nil {
		return m.existing, false, nil
	}
	out := *u
	out.ID = 7
	m.created = &out
	return &out, true, nil
}

func (m *mockUserRepo) Upsert(_ context.Context, u *domain.User) (*domain.User, error) {
	if m.upsertErr != nil {
		return nil, m.upsertErr
	}
	out := *u
	out.ID = 1
	m.upserted = &out
	return &out, nil
}

func (m *mockUserRepo) DeleteByFirebaseUID(_ context.Context, firebaseUID string) error {
	m.deleted = firebaseUID
	return m.deleteErr
}

func newMeRouter(h *Handler) *gin.Engine {
	r := gin.New()
	injectClaims := func(c *gin.Context) {
		c.Set(middleware.FirebaseClaimsKey, &usecase.FirebaseToken{
			UID:      "uid-test",
			Email:    "test@example.com",
			PhotoURL: "https://example.com/photo.png",
		})
		c.Next()
	}
	r.PATCH("/api/v1/me", injectClaims, h.UpdateMeHandler)
	r.POST("/api/v1/me", injectClaims, h.CreateMeHandler)
	r.DELETE("/api/v1/me", injectClaims, h.DeleteMeHandler)
	return r
}

func TestUpdateMeHandler_Success(t *testing.T) {
	repo := &mockUserRepo{}
	h := &Handler{userRepo: repo}
	r := newMeRouter(h)

	body, _ := json.Marshal(map[string]string{"name": "Alice"})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPatch, "/api/v1/me", bytes.NewReader(body)))

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", w.Code, w.Body.String())
	}
	if repo.upserted == nil {
		t.Fatal("expected Upsert to be called")
	}
	if repo.upserted.Name != "Alice" {
		t.Errorf("Name: got %q, want %q", repo.upserted.Name, "Alice")
	}
	if repo.upserted.FirebaseUID != "uid-test" {
		t.Errorf("FirebaseUID: got %q, want %q", repo.upserted.FirebaseUID, "uid-test")
	}
}

func TestUpdateMeHandler_MissingBody(t *testing.T) {
	repo := &mockUserRepo{}
	h := &Handler{userRepo: repo}
	r := newMeRouter(h)

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPatch, "/api/v1/me", bytes.NewReader([]byte(`{}`)))) // missing required name

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d: %s", w.Code, w.Body.String())
	}
}

func TestUpdateMeHandler_NoClaims(t *testing.T) {
	h := &Handler{userRepo: &mockUserRepo{}}
	r := gin.New()
	r.PATCH("/api/v1/me", h.UpdateMeHandler)

	body, _ := json.Marshal(map[string]string{"name": "Alice"})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPatch, "/api/v1/me", bytes.NewReader(body)))

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func TestDeleteMeHandler_Success(t *testing.T) {
	repo := &mockUserRepo{}
	h := &Handler{userRepo: repo}
	r := newMeRouter(h)

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/api/v1/me", nil))

	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d: %s", w.Code, w.Body.String())
	}
	if repo.deleted != "uid-test" {
		t.Errorf("expected DeleteByFirebaseUID(uid-test), got %q", repo.deleted)
	}
}

// recordingAnalytics is a usecase.Analytics that keeps what was captured.
type recordingAnalytics struct {
	events []capturedEvent
}

type capturedEvent struct {
	distinctID, event string
	props             map[string]any
}

func (r *recordingAnalytics) Capture(distinctID, event string, props map[string]any) {
	r.events = append(r.events, capturedEvent{distinctID, event, props})
}

func TestDeleteMeHandler_CapturesAccountDeletedAnonymously(t *testing.T) {
	analytics := &recordingAnalytics{}
	h := (&Handler{userRepo: &mockUserRepo{}}).WithAnalytics(analytics)
	r := newMeRouter(h)

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/api/v1/me", nil))

	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", w.Code)
	}
	if len(analytics.events) != 1 || analytics.events[0].event != "account_deleted" {
		t.Fatalf("captured %+v, want one account_deleted", analytics.events)
	}
	// The account is gone: the event must not point back at the person.
	if analytics.events[0].distinctID != "" {
		t.Errorf("distinctID = %q, want anonymous", analytics.events[0].distinctID)
	}
}

func TestDeleteMeHandler_NoAnalyticsConfigured(t *testing.T) {
	// A Handler without WithAnalytics must still work (analytics off).
	r := newMeRouter(&Handler{userRepo: &mockUserRepo{}})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/api/v1/me", nil))
	if w.Code != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", w.Code)
	}
}

func TestDeleteMeHandler_NoClaims(t *testing.T) {
	h := &Handler{userRepo: &mockUserRepo{}}
	r := gin.New()
	r.DELETE("/api/v1/me", h.DeleteMeHandler)

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/api/v1/me", nil))

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}

func postMe(r *gin.Engine, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/me", strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestCreateMeHandler_CreatesTheUserOnSignUp(t *testing.T) {
	repo := &mockUserRepo{}
	analytics := &recordingAnalytics{}
	r := newMeRouter((&Handler{userRepo: repo}).WithAnalytics(analytics))

	w := postMe(r, "")
	if w.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201: %s", w.Code, w.Body.String())
	}
	if repo.created == nil || repo.created.FirebaseUID != "uid-test" || repo.created.Email != "test@example.com" || repo.created.PhotoURL != "https://example.com/photo.png" {
		t.Errorf("created = %+v, want the verified claims", repo.created)
	}
	if len(analytics.events) != 1 || analytics.events[0].event != "signed_up" || analytics.events[0].distinctID != "uid-test" {
		t.Errorf("analytics = %+v, want one signed_up for uid-test", analytics.events)
	}
}

func TestCreateMeHandler_UsesTheNameFromTheBodyWhenTheTokenHasNone(t *testing.T) {
	// Android registration: the cached token predates the display name.
	repo := &mockUserRepo{}
	r := newMeRouter(&Handler{userRepo: repo})

	if w := postMe(r, `{"name":"Ada Lovelace"}`); w.Code != http.StatusCreated {
		t.Fatalf("status = %d", w.Code)
	}
	if repo.created.Name != "Ada Lovelace" {
		t.Errorf("Name = %q", repo.created.Name)
	}
}

func TestCreateMeHandler_LeavesAnExistingUserAlone(t *testing.T) {
	existing := &domain.User{ID: 3, FirebaseUID: "uid-test", Name: "Chosen name"}
	analytics := &recordingAnalytics{}
	r := newMeRouter((&Handler{userRepo: &mockUserRepo{existing: existing}}).WithAnalytics(analytics))

	w := postMe(r, `{"name":"Other"}`)
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	if !strings.Contains(w.Body.String(), `"Chosen name"`) {
		t.Errorf("body = %s, want the stored user", w.Body.String())
	}
	if len(analytics.events) != 0 {
		t.Errorf("analytics = %+v, want nothing for a returning user", analytics.events)
	}
}

func TestCreateMeHandler_RejectsMalformedJSON(t *testing.T) {
	r := newMeRouter(&Handler{userRepo: &mockUserRepo{}})
	if w := postMe(r, `{"name":`); w.Code != http.StatusBadRequest {
		t.Errorf("status = %d, want 400", w.Code)
	}
}

func TestCreateMeHandler_RepositoryError(t *testing.T) {
	r := newMeRouter(&Handler{userRepo: &mockUserRepo{createErr: errors.New("db down")}})
	if w := postMe(r, ""); w.Code != http.StatusInternalServerError {
		t.Errorf("status = %d, want 500", w.Code)
	}
}

func TestCreateMeHandler_NoClaims(t *testing.T) {
	r := gin.New()
	h := &Handler{userRepo: &mockUserRepo{}}
	r.POST("/api/v1/me", h.CreateMeHandler)
	if w := postMe(r, ""); w.Code != http.StatusUnauthorized {
		t.Errorf("status = %d, want 401", w.Code)
	}
}
