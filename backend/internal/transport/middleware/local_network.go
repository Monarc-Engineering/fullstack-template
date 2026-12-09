package middleware

import (
	"net"
	"net/http"

	"github.com/gin-gonic/gin"
)

// PrivateNetworks is the default set of trusted proxies: loopback plus the
// RFC 1918 and IPv6 unique-local ranges that platform load balancers (Railway,
// Render, Fly, Kubernetes ingress, a local nginx) connect from.
var PrivateNetworks = []string{
	"127.0.0.0/8",
	"::1/128",
	"10.0.0.0/8",
	"172.16.0.0/12",
	"192.168.0.0/16",
	"fc00::/7",
}

// LocalNetworkOnly rejects requests that originate outside loopback or RFC 1918
// private address space. Use this to restrict internal-only endpoints (e.g.
// /metrics, /debug/pprof) from being reachable by external clients in production.
//
// Uses RemoteAddr (the TCP peer address) rather than c.ClientIP() to prevent
// X-Forwarded-For spoofing — an external caller cannot forge their RemoteAddr.
func LocalNetworkOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		// RemoteAddr is "host:port"; strip the port before parsing.
		host, _, err := net.SplitHostPort(c.Request.RemoteAddr)
		if err != nil {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}
		ip := net.ParseIP(host)
		if ip == nil || (!ip.IsLoopback() && !ip.IsPrivate()) {
			c.AbortWithStatus(http.StatusForbidden)
			return
		}
		c.Next()
	}
}
