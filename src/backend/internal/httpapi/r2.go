package httpapi

import (
	"net/http"

	"badmintonhub/internal/modules/notifications"
)

func (routes R1Routes) registerR2(mux *http.ServeMux) {
	mux.Handle("POST /api/v1/participations/{participationID}/cancel", routes.auth(http.HandlerFunc(routes.cancelParticipation)))
	mux.Handle("POST /api/v1/matches/{matchID}/cancel", routes.auth(http.HandlerFunc(routes.cancelMatch)))
	mux.Handle("PATCH /api/v1/matches/{matchID}", routes.auth(http.HandlerFunc(routes.updatePublishedMatch)))
	mux.Handle("GET /api/v1/me/notifications", routes.auth(http.HandlerFunc(routes.listNotifications)))
	mux.Handle("POST /api/v1/notifications/{notificationID}/read", routes.auth(http.HandlerFunc(routes.readNotification)))
	mux.Handle("GET /api/v1/me/notification-preferences", routes.auth(http.HandlerFunc(routes.getNotificationPreferences)))
	mux.Handle("PUT /api/v1/me/notification-preferences", routes.auth(http.HandlerFunc(routes.updateNotificationPreferences)))
}

func (routes R1Routes) getNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	principal, _ := PrincipalFromContext(r.Context())
	enabled, err := routes.Notifications.EmailReminders(r.Context(), principal.AccountID)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, map[string]any{"emailReminders": enabled})
}

func (routes R1Routes) updateNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	var body struct {
		EmailReminders bool `json:"emailReminders"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	if err := routes.Notifications.SetEmailReminders(r.Context(), principal.AccountID, body.EmailReminders); err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, map[string]any{"emailReminders": body.EmailReminders})
}

func (routes R1Routes) updatePublishedMatch(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		Description string  `json:"description"`
		Capacity    int     `json:"capacity"`
		HostContact *string `json:"hostContact"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	item, err := routes.Matches.UpdatePublished(r.Context(), principal.AccountID, r.PathValue("matchID"), key, body.Description, body.Capacity, body.HostContact)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	routes.writeMatch(w, r, http.StatusOK, item, principal.AccountID)
}

func (routes R1Routes) cancelParticipation(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	item, err := routes.Matches.CancelParticipation(r.Context(), principal.AccountID, r.PathValue("participationID"), key, body.Reason)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, participationResponse(item))
}

func (routes R1Routes) cancelMatch(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		Reason string `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	item, err := routes.Matches.CancelMatch(r.Context(), principal.AccountID, r.PathValue("matchID"), key, body.Reason)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	routes.writeMatch(w, r, http.StatusOK, item, principal.AccountID)
}

func (routes R1Routes) listNotifications(w http.ResponseWriter, r *http.Request) {
	principal, _ := PrincipalFromContext(r.Context())
	limit, ok := queryInt(r, "limit", 20)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "invalid_filter", "A query filter is invalid.")
		return
	}
	page, err := routes.Notifications.List(r.Context(), principal.AccountID, limit, r.URL.Query().Get("cursor"))
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	response := make([]map[string]any, 0, len(page.Items))
	for _, item := range page.Items {
		response = append(response, notificationResponse(item))
	}
	writeJSON(w, map[string]any{"items": response, "nextCursor": page.NextCursor})
}

func (routes R1Routes) readNotification(w http.ResponseWriter, r *http.Request) {
	principal, _ := PrincipalFromContext(r.Context())
	item, err := routes.Notifications.MarkRead(r.Context(), principal.AccountID, r.PathValue("notificationID"))
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, notificationResponse(item))
}

func notificationResponse(item notifications.Notification) map[string]any {
	return map[string]any{"id": item.ID, "purpose": item.Purpose, "title": item.Title, "body": item.Body, "actionPath": item.ActionPath, "createdAt": item.ScheduledAt, "readAt": item.ReadAt}
}
