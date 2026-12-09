// Package analytics sends server-side product events to PostHog.
//
// Product events only: errors and logs go to Sentry. No GeoIP lookup is made
// from the server's address, and anonymous events create no person profile.
package analytics

import (
	"errors"
	"log/slog"

	"github.com/posthog/posthog-go/v2"

	"backend/internal/usecase"
)

// ServerDistinctID is the distinct id anonymous server events are sent under.
// PostHog needs one on every event; a fixed one keeps events countable
// without tying them to a person.
const ServerDistinctID = "backend"

// PostHog implements usecase.Analytics.
type PostHog struct {
	client posthog.Client
}

var _ usecase.Analytics = (*PostHog)(nil)

// NewPostHog builds the single PostHog client for the process. The SDK batches
// events on a background goroutine: create it once, share it, and Close it on
// shutdown so queued events are sent.
func NewPostHog(token, host string) (*PostHog, error) {
	if token == "" || host == "" {
		return nil, errors.New("analytics: posthog needs a project token and a host")
	}
	disableGeoIP := true
	client, err := posthog.NewWithConfig(token, posthog.Config{
		Endpoint:     host,
		DisableGeoIP: &disableGeoIP,
	})
	if err != nil {
		return nil, err
	}
	return New(client), nil
}

// New wraps an existing client (tests pass a fake).
func New(client posthog.Client) *PostHog {
	return &PostHog{client: client}
}

// Capture queues an event. An empty distinctID sends it anonymously under
// ServerDistinctID with person processing off. Enqueue errors are logged,
// never returned.
func (p *PostHog) Capture(distinctID, event string, props map[string]any) {
	properties := posthog.NewProperties()
	for k, v := range props {
		properties.Set(k, v)
	}
	if distinctID == "" {
		distinctID = ServerDistinctID
		properties.Set("$process_person_profile", false)
	}
	if err := p.client.Enqueue(posthog.Capture{DistinctId: distinctID, Event: event, Properties: properties}); err != nil {
		slog.Warn("analytics: posthog capture failed", "event", event, "error", err)
	}
}

// Close sends queued events and stops the client.
func (p *PostHog) Close() error {
	return p.client.Close()
}
