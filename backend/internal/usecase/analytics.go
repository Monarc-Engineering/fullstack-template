package usecase

// Analytics records product events (PostHog when configured).
//
// distinctID is the signed-in user's Firebase UID, so server events join the
// same person as the web app's, or "" for an anonymous event that creates no
// person profile. Never put names, email addresses or other personal data in
// props. Capture never fails the caller: delivery is best-effort.
type Analytics interface {
	Capture(distinctID, event string, props map[string]any)
}

// NoAnalytics discards every event. It stands in when analytics is off.
type NoAnalytics struct{}

// Capture does nothing.
func (NoAnalytics) Capture(string, string, map[string]any) {}
