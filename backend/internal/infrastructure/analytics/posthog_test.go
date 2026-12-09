package analytics

import (
	"errors"
	"testing"

	"github.com/posthog/posthog-go/v2"
)

// fakeClient records what would be sent to PostHog. It replaces the network.
type fakeClient struct {
	posthog.Client
	sent []posthog.Message
	err  error
}

func (f *fakeClient) Enqueue(m posthog.Message) error {
	f.sent = append(f.sent, m)
	return f.err
}

func (f *fakeClient) Close() error { return nil }

func captured(t *testing.T, f *fakeClient) posthog.Capture {
	t.Helper()
	if len(f.sent) != 1 {
		t.Fatalf("sent %d messages, want 1", len(f.sent))
	}
	c, ok := f.sent[0].(posthog.Capture)
	if !ok {
		t.Fatalf("sent %T, want posthog.Capture", f.sent[0])
	}
	return c
}

func TestCapture_Anonymous_IsPersonlessUnderTheServerID(t *testing.T) {
	f := &fakeClient{}
	New(f).Capture("", "account_deleted", map[string]any{"reason": "user_request"})

	c := captured(t, f)
	if c.DistinctId != ServerDistinctID {
		t.Errorf("DistinctId = %q, want %q", c.DistinctId, ServerDistinctID)
	}
	if c.Event != "account_deleted" {
		t.Errorf("Event = %q", c.Event)
	}
	if c.Properties["$process_person_profile"] != false {
		t.Errorf("anonymous events must not create person profiles: %v", c.Properties)
	}
	if c.Properties["reason"] != "user_request" {
		t.Errorf("properties not carried over: %v", c.Properties)
	}
}

func TestCapture_Identified_UsesTheUsersID(t *testing.T) {
	f := &fakeClient{}
	New(f).Capture("firebase-uid-1", "project_created", nil)

	c := captured(t, f)
	if c.DistinctId != "firebase-uid-1" {
		t.Errorf("DistinctId = %q, want the user's id", c.DistinctId)
	}
	if _, set := c.Properties["$process_person_profile"]; set {
		t.Errorf("identified events keep person processing: %v", c.Properties)
	}
}

func TestCapture_EnqueueErrorDoesNotPanic(t *testing.T) {
	f := &fakeClient{err: errors.New("queue full")}
	New(f).Capture("", "account_deleted", nil) // logged, not returned
}

func TestNewPostHog_RequiresTokenAndHost(t *testing.T) {
	if _, err := NewPostHog("", "https://eu.i.posthog.com"); err == nil {
		t.Error("expected an error without a token")
	}
	if _, err := NewPostHog("phc_test", ""); err == nil {
		t.Error("expected an error without a host")
	}
	p, err := NewPostHog("phc_test", "https://eu.i.posthog.com")
	if err != nil {
		t.Fatalf("NewPostHog: %v", err)
	}
	_ = p.Close()
}
