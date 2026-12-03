// Package cursor encodes opaque keyset-pagination cursors made of a timestamp
// and an identifier. Modules translate ErrInvalid into their own invalid-input
// error so callers never see this package's sentinel.
package cursor

import (
	"encoding/base64"
	"errors"
	"strings"
	"time"
	"unicode/utf8"
)

var ErrInvalid = errors.New("cursor: invalid")

// Encode returns base64url (no padding) of RFC3339Nano(at) + "|" + id.
func Encode(at time.Time, id string) string {
	return base64.RawURLEncoding.EncodeToString([]byte(at.UTC().Format(time.RFC3339Nano) + "|" + id))
}

// Decode reverses Encode. Any malformed value yields ErrInvalid.
func Decode(value string) (time.Time, string, error) {
	if value == "" {
		return time.Time{}, "", ErrInvalid
	}
	raw, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		return time.Time{}, "", ErrInvalid
	}
	stamp, id, found := strings.Cut(string(raw), "|")
	if !found || id == "" || !utf8.ValidString(id) || strings.ContainsRune(id, 0) {
		return time.Time{}, "", ErrInvalid
	}
	at, err := time.Parse(time.RFC3339Nano, stamp)
	if err != nil {
		return time.Time{}, "", ErrInvalid
	}
	return at.UTC(), id, nil
}
