package httpapi

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"testing"
)

func TestClientIP(t *testing.T) {
	trusted := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	cases := []struct {
		name, remote, forwarded, want string
		trusted                       []netip.Prefix
	}{
		{"no trusted proxy ignores header", "203.0.113.10:4321", "198.51.100.7", "203.0.113.10", nil},
		{"trusted proxy uses forwarded client", "10.0.0.9:5000", "198.51.100.7", "198.51.100.7", trusted},
		{"rightmost untrusted beats spoofed entry", "10.0.0.9:5000", "1.2.3.4, 198.51.100.7, 10.0.0.5", "198.51.100.7", trusted},
		{"untrusted remote ignores header", "203.0.113.10:4321", "198.51.100.7", "203.0.113.10", trusted},
		{"malformed header falls back", "10.0.0.9:5000", "not-an-ip", "10.0.0.9", trusted},
		{"all entries trusted falls back", "10.0.0.9:5000", "10.0.0.5", "10.0.0.9", trusted},
	}
	for _, c := range cases {
		request := httptest.NewRequest(http.MethodPost, "/", nil)
		request.RemoteAddr = c.remote
		request.Header.Set("X-Forwarded-For", c.forwarded)
		if got := NewClientIPResolver(c.trusted).ClientIP(request); got != c.want {
			t.Errorf("%s: got %q want %q", c.name, got, c.want)
		}
	}
}
