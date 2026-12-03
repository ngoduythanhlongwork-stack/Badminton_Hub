package cursor

import (
	"encoding/base64"
	"errors"
	"testing"
	"time"
)

func TestRoundTripKeepsNanosecondsAndID(t *testing.T) {
	at := time.Date(2026, 12, 2, 10, 30, 15, 123456789, time.UTC)
	got, id, err := Decode(Encode(at, "abc-123"))
	if err != nil {
		t.Fatal(err)
	}
	if !got.Equal(at) || got.Nanosecond() != 123456789 || id != "abc-123" {
		t.Fatalf("got %v %q", got, id)
	}
}

func TestDecodeRejectsMalformedValues(t *testing.T) {
	for name, value := range map[string]string{
		"not base64":   "%%%",
		"empty":        "",
		"no separator": base64.RawURLEncoding.EncodeToString([]byte("no-separator")),
		"bad time":     base64.RawURLEncoding.EncodeToString([]byte("yesterday|id")),
		"empty id":     base64.RawURLEncoding.EncodeToString([]byte("2026-12-02T10:30:15Z|")),
		"nul id":       base64.RawURLEncoding.EncodeToString([]byte("2026-12-02T10:30:15Z|\x00")),
		"bad utf8 id":  base64.RawURLEncoding.EncodeToString([]byte("2026-12-02T10:30:15Z|\xff")),
	} {
		if _, _, err := Decode(value); !errors.Is(err, ErrInvalid) {
			t.Errorf("%s: err=%v", name, err)
		}
	}
}
