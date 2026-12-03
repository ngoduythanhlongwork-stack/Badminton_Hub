package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func decodeErrorCode(t *testing.T, body []byte) string {
	t.Helper()
	var parsed ErrorBody
	if err := json.Unmarshal(body, &parsed); err != nil {
		t.Fatalf("decode error body %q: %v", body, err)
	}
	return parsed.Error.Code
}

func TestIdempotencyErrorCodeIsLowercase(t *testing.T) {
	routes := R1Routes{}
	handlers := map[string]http.HandlerFunc{
		"sendRoomMessage":   routes.sendRoomMessage,
		"recordAttendance":  routes.recordAttendance,
		"submitReview":      routes.submitReview,
		"correctAttendance": routes.correctAttendance,
		"correctReview":     routes.correctReview,
	}
	for name, handler := range handlers {
		request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{}`))
		response := httptest.NewRecorder()
		handler(response, request)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d", name, response.Code)
		}
		if code := decodeErrorCode(t, response.Body.Bytes()); code != "idempotency_key_required" {
			t.Fatalf("%s: code=%q", name, code)
		}
	}
}

func TestReportRejectsServerOwnedFields(t *testing.T) {
	for _, field := range []string{`"status":"RESOLVED"`, `"assigneeId":"x"`, `"linkedCaseId":"x"`, `"reporterId":"x"`} {
		body := `{"subjectType":"USER","subjectId":"s","reason":"SPAM","description":"d",` + field + `}`
		request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		response := httptest.NewRecorder()
		R1Routes{}.reportAbuse(response, request)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d", field, response.Code)
		}
		if code := decodeErrorCode(t, response.Body.Bytes()); code != "invalid_json" {
			t.Fatalf("%s: code=%q", field, code)
		}
	}
}
