package httpapi

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ClientIPResolver derives the caller's IP address. X-Forwarded-For is honoured
// only when the TCP peer belongs to a configured trusted proxy range. The zero
// value trusts no proxy.
type ClientIPResolver struct {
	trusted []netip.Prefix
}

// NewClientIPResolver returns a resolver that trusts the given proxy ranges.
func NewClientIPResolver(trusted []netip.Prefix) ClientIPResolver {
	return ClientIPResolver{trusted: append([]netip.Prefix(nil), trusted...)}
}

func (r ClientIPResolver) isTrusted(addr netip.Addr) bool {
	addr = addr.Unmap()
	for _, prefix := range r.trusted {
		if prefix.Contains(addr) {
			return true
		}
	}
	return false
}

// ClientIP returns the peer address, or the right-most untrusted
// X-Forwarded-For entry when the peer is a trusted proxy.
func (r ClientIPResolver) ClientIP(req *http.Request) string {
	host, _, err := net.SplitHostPort(req.RemoteAddr)
	if err != nil {
		host = req.RemoteAddr
	}
	host = strings.TrimSpace(host)
	peer, err := netip.ParseAddr(host)
	if err != nil || !r.isTrusted(peer) {
		return host
	}
	entries := strings.Split(strings.Join(req.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(entries) - 1; i >= 0; i-- {
		candidate, err := netip.ParseAddr(strings.TrimSpace(entries[i]))
		if err != nil {
			return host
		}
		if !r.isTrusted(candidate) {
			return candidate.Unmap().String()
		}
	}
	return host
}
