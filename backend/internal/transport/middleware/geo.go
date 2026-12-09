package middleware

import (
	"github.com/gin-gonic/gin"

	"backend/internal/usecase"
)

// GeoLocationKey is the Gin context key under which *domain.GeoLocation is stored.
const GeoLocationKey = "geo_location"

// GeoFromRequest is a best-effort middleware that resolves the request IP to
// geographic metadata and stores it in the Gin context under GeoLocationKey.
// If geolocation fails (private IP, rate-limit, network error), the request
// continues without geo data — handlers must nil-check before reading the key.
//
// The IP is c.ClientIP(), which believes forwarding headers only from the
// engine's trusted proxies (TRUSTED_PROXIES, set in RegisterRoutes) and walks
// X-Forwarded-For from the right, so a client cannot claim another address.
func GeoFromRequest(locator usecase.GeoLocator) gin.HandlerFunc {
	return func(c *gin.Context) {
		if geo, err := locator.Lookup(c.Request.Context(), c.ClientIP()); err == nil {
			c.Set(GeoLocationKey, geo)
		}
		c.Next()
	}
}
