package httpapi

import (
	"net/http"
	"strconv"

	"badmintonhub/internal/modules/identity"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/moderation"
	"badmintonhub/internal/modules/recommendations"
)

func (routes R1Routes) registerR3(mux *http.ServeMux) {
	mux.Handle("POST /api/v1/matches/{matchID}/participants/{participationID}/attendance", routes.auth(http.HandlerFunc(routes.recordAttendance)))
	mux.Handle("POST /api/v1/matches/{matchID}/reviews", routes.auth(http.HandlerFunc(routes.submitReview)))
	mux.Handle("GET /api/v1/matches/{matchID}/reviews/mine", routes.auth(http.HandlerFunc(routes.myReviewEligibility)))
	mux.Handle("POST /api/v1/admin/attendance/{participationID}/corrections", routes.auth(http.HandlerFunc(routes.correctAttendance)))
	mux.Handle("POST /api/v1/admin/reviews/{reviewID}/corrections", routes.auth(http.HandlerFunc(routes.correctReview)))
	mux.Handle("GET /api/v1/matches/{matchID}/room/messages", routes.auth(http.HandlerFunc(routes.listRoomMessages)))
	mux.Handle("POST /api/v1/matches/{matchID}/room/messages", routes.auth(http.HandlerFunc(routes.sendRoomMessage)))
	mux.Handle("POST /api/v1/moderation/reports", routes.auth(http.HandlerFunc(routes.reportAbuse)))
	mux.Handle("GET /api/v1/me/blocks", routes.auth(http.HandlerFunc(routes.listBlocks)))
	mux.Handle("GET /api/v1/me/moderation/cases", routes.auth(http.HandlerFunc(routes.listMyModerationCases)))
	mux.Handle("PUT /api/v1/me/blocks/{accountID}", routes.auth(http.HandlerFunc(routes.blockAccount)))
	mux.Handle("DELETE /api/v1/me/blocks/{accountID}", routes.auth(http.HandlerFunc(routes.unblockAccount)))
	mux.Handle("GET /api/v1/admin/moderation/cases", routes.auth(http.HandlerFunc(routes.listCases)))
	mux.Handle("GET /api/v1/admin/moderation/cases/{caseID}", routes.auth(http.HandlerFunc(routes.caseDetail)))
	mux.Handle("POST /api/v1/admin/moderation/cases/{caseID}/assign", routes.auth(http.HandlerFunc(routes.assignCase)))
	mux.Handle("POST /api/v1/admin/moderation/cases/{caseID}/decide", routes.auth(http.HandlerFunc(routes.decideCase)))
	mux.Handle("POST /api/v1/moderation/cases/{caseID}/appeal", routes.auth(http.HandlerFunc(routes.appealCase)))
	mux.Handle("GET /api/v1/recommendations/matches", routes.auth(http.HandlerFunc(routes.recommendMatches)))
	mux.Handle("GET /api/v1/admin/metrics/attendance", routes.auth(http.HandlerFunc(routes.attendanceMetrics)))
	mux.Handle("GET /api/v1/admin/metrics/funnel", routes.auth(http.HandlerFunc(routes.funnelMetrics)))
	mux.Handle("POST /api/v1/analytics/events", routes.auth(http.HandlerFunc(routes.recordAnalyticsEvent)))
	mux.Handle("GET /api/v1/me/activity", routes.auth(http.HandlerFunc(routes.myActivity)))
	mux.Handle("GET /api/v1/matches/{matchID}/participants", routes.auth(http.HandlerFunc(routes.listMatchParticipants)))
}

func (routes R1Routes) myActivity(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	limit := 20
	if raw := r.URL.Query().Get("limit"); raw != "" {
		value, e := strconv.Atoi(raw)
		if e != nil || value < 1 || value > 100 {
			WriteError(w, r, http.StatusBadRequest, "validation_failed", "Giới hạn phải từ 1 đến 100.")
			return
		}
		limit = value
	}
	items, e := routes.Matches.Activity(r.Context(), p.AccountID, r.URL.Query().Get("view"), limit)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"items": items})
}
func (routes R1Routes) listMatchParticipants(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	items, e := routes.Matches.Participants(r.Context(), p.AccountID, r.PathValue("matchID"))
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"items": items})
}

func (routes R1Routes) listRoomMessages(w http.ResponseWriter, r *http.Request) {
	principal, _ := PrincipalFromContext(r.Context())
	limit, ok := queryInt(r, "limit", 50)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "invalid_filter", "A query filter is invalid.")
		return
	}
	page, err := routes.Communication.List(r.Context(), principal.AccountID, r.PathValue("matchID"), limit, r.URL.Query().Get("cursor"))
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, map[string]any{"items": page.Messages, "nextCursor": page.NextCursor})
}
func (routes R1Routes) sendRoomMessage(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		Body string `json:"body"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	message, err := routes.Communication.Send(r.Context(), principal.AccountID, r.PathValue("matchID"), key, body.Body)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSONStatus(w, http.StatusCreated, message)
}
func (routes R1Routes) reportAbuse(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SubjectType   string `json:"subjectType"`
		SubjectID     string `json:"subjectId"`
		TargetActorID string `json:"targetActorId"`
		Reason        string `json:"reason"`
		Description   string `json:"description"`
		EvidenceRef   string `json:"evidenceRef"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	p, _ := PrincipalFromContext(r.Context())
	c, e := routes.Moderation.Report(r.Context(), moderation.ReportRequest{ReporterID: p.AccountID, SubjectType: body.SubjectType, SubjectID: body.SubjectID, TargetActorID: body.TargetActorID, Reason: body.Reason, Description: body.Description, EvidenceRef: body.EvidenceRef})
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSONStatus(w, http.StatusCreated, c)
}
func (routes R1Routes) listBlocks(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	blocks, e := routes.Moderation.Blocks(r.Context(), p.AccountID)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	items := make([]map[string]any, 0, len(blocks))
	for _, b := range blocks {
		items = append(items, map[string]any{"accountId": b.AccountID, "createdAt": b.CreatedAt})
	}
	writeJSON(w, map[string]any{"items": items})
}
func (routes R1Routes) blockAccount(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if e := routes.Moderation.Block(r.Context(), p.AccountID, r.PathValue("accountID")); e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
func (routes R1Routes) unblockAccount(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if e := routes.Moderation.Unblock(r.Context(), p.AccountID, r.PathValue("accountID")); e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
func (routes R1Routes) listCases(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	limit, ok := pageLimit(w, r)
	if !ok {
		return
	}
	page, e := routes.Moderation.ListCases(r.Context(), r.URL.Query().Get("status"), limit, r.URL.Query().Get("cursor"))
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"items": page.Items, "nextCursor": page.NextCursor})
}
func (routes R1Routes) caseDetail(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	detail, e := routes.Moderation.CaseDetail(r.Context(), r.PathValue("caseID"))
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	audit := make([]map[string]any, 0, len(detail.Audit))
	for _, entry := range detail.Audit {
		audit = append(audit, map[string]any{"actorId": entry.ActorID, "action": entry.Action, "beforeState": entry.BeforeState, "afterState": entry.AfterState, "reason": entry.Reason, "createdAt": entry.CreatedAt})
	}
	writeJSON(w, map[string]any{"case": detail.Case, "audit": audit, "subject": routes.caseSubject(r, detail.Case)})
}

// caseSubject previews the reported subject. A missing subject, or one that
// cannot be read right now, is null: the case itself must still be reviewable.
func (routes R1Routes) caseSubject(r *http.Request, c moderation.Case) any {
	if routes.CaseSubjects == nil {
		return nil
	}
	subject, err := routes.CaseSubjects.CaseSubject(r.Context(), c.SubjectType, c.SubjectID)
	if err != nil {
		routes.logger().Warn("moderation case subject preview unavailable", "request_id", RequestID(r.Context()), "case_id", c.ID, "subject_type", c.SubjectType, "error", err.Error())
		return nil
	}
	return subject
}
func (routes R1Routes) listMyModerationCases(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	limit, ok := pageLimit(w, r)
	if !ok {
		return
	}
	page, e := routes.Moderation.MyCases(r.Context(), p.AccountID, limit, r.URL.Query().Get("cursor"))
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"items": page.Items, "nextCursor": page.NextCursor})
}
func (routes R1Routes) assignCase(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	c, e := routes.Moderation.Assign(r.Context(), r.PathValue("caseID"), p.AccountID)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, c)
}
func (routes R1Routes) decideCase(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	var body struct {
		Decision string `json:"decision"`
		Resolved bool   `json:"resolved"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	c, e := routes.Moderation.Decide(r.Context(), r.PathValue("caseID"), p.AccountID, body.Decision, body.Resolved)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, c)
}
func (routes R1Routes) appealCase(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Reason string `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	p, _ := PrincipalFromContext(r.Context())
	c, e := routes.Moderation.Appeal(r.Context(), r.PathValue("caseID"), p.AccountID, body.Reason)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	// The appellant's own view, never the admin's: a target must not learn who reported them.
	writeJSON(w, moderation.ViewAfterAppeal(c, p.AccountID))
}
func (routes R1Routes) requireAdmin(w http.ResponseWriter, r *http.Request, accountID string) bool {
	ok, e := routes.Identity.HasPermission(r.Context(), identity.PermissionQuery{AccountID: accountID, Permission: identity.PermissionAccountManage, ScopeType: "GLOBAL"})
	if e != nil {
		routes.writeDomainError(w, r, e)
		return false
	}
	if !ok {
		routes.writeDomainError(w, r, matches.ErrForbidden)
		return false
	}
	return true
}
func (routes R1Routes) recommendMatches(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	result, e := routes.Recommendations.Recommend(r.Context(), p.AccountID)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, result)
}
func (routes R1Routes) attendanceMetrics(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	result, e := routes.Measurement.Attendance(r.Context())
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"metricVersion": "D24-V1", "attendance": result})
}
func (routes R1Routes) funnelMetrics(w http.ResponseWriter, r *http.Request) {
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	result, e := routes.Measurement.Funnel(r.Context())
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, map[string]any{"metricVersion": "D24-V1", "funnel": result})
}
func (routes R1Routes) recordAnalyticsEvent(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ClientEventID string `json:"clientEventId"`
		EventType     string `json:"eventType"`
		MatchID       string `json:"matchId"`
		SearchSession string `json:"searchSessionId"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	p, _ := PrincipalFromContext(r.Context())
	e := routes.Measurement.RecordInteraction(r.Context(), recommendations.InteractionEvent{ClientEventID: body.ClientEventID, EventType: body.EventType, ActorID: p.AccountID, MatchID: body.MatchID, SearchSession: body.SearchSession})
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (routes R1Routes) recordAttendance(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		Status matches.ParticipationStatus `json:"status"`
		Reason string                      `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	part, err := routes.Matches.RecordAttendance(r.Context(), principal.AccountID, r.PathValue("matchID"), r.PathValue("participationID"), key, body.Status, body.Reason)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, participationResponse(part))
}

func (routes R1Routes) submitReview(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	var body struct {
		TargetPlayerID string   `json:"targetPlayerId"`
		MatchQuality   int      `json:"matchQuality"`
		HostRating     int      `json:"hostRating"`
		Tags           []string `json:"tags"`
		SkillFeedback  string   `json:"skillFeedback"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	review, err := routes.Matches.SubmitReview(r.Context(), principal.AccountID, r.PathValue("matchID"), body.TargetPlayerID, key, body.MatchQuality, body.HostRating, body.Tags, body.SkillFeedback)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSONStatus(w, http.StatusCreated, review)
}

func (routes R1Routes) myReviewEligibility(w http.ResponseWriter, r *http.Request) {
	principal, _ := PrincipalFromContext(r.Context())
	eligibility, err := routes.Matches.ReviewEligibility(r.Context(), principal.AccountID, r.PathValue("matchID"))
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, eligibility)
}

func (routes R1Routes) correctAttendance(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	allowed, err := routes.Identity.HasPermission(r.Context(), identity.PermissionQuery{AccountID: principal.AccountID, Permission: identity.PermissionAccountManage, ScopeType: "GLOBAL"})
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	if !allowed {
		routes.writeDomainError(w, r, matches.ErrForbidden)
		return
	}
	var body struct {
		CaseID string                      `json:"caseId"`
		Status matches.ParticipationStatus `json:"status"`
		Reason string                      `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	if err = routes.Moderation.AuthorizeOwnerAction(r.Context(), body.CaseID, principal.AccountID, "ATTENDANCE", r.PathValue("participationID")); err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	part, err := routes.Matches.CorrectAttendance(r.Context(), principal.AccountID, r.PathValue("participationID"), body.CaseID, key, body.Status, body.Reason)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	if err = routes.Moderation.ResolveOwnerAction(r.Context(), body.CaseID, principal.AccountID, "attendance corrected"); err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, participationResponse(part))
}

func (routes R1Routes) correctReview(w http.ResponseWriter, r *http.Request) {
	key, ok := idempotencyKey(r)
	if !ok {
		WriteError(w, r, http.StatusBadRequest, "idempotency_key_required", "A valid Idempotency-Key header is required.")
		return
	}
	p, _ := PrincipalFromContext(r.Context())
	if !routes.requireAdmin(w, r, p.AccountID) {
		return
	}
	var body struct {
		CaseID        string   `json:"caseId"`
		MatchQuality  int      `json:"matchQuality"`
		HostRating    int      `json:"hostRating"`
		Tags          []string `json:"tags"`
		SkillFeedback string   `json:"skillFeedback"`
		Reason        string   `json:"reason"`
	}
	if !DecodeJSON(w, r, &body) {
		return
	}
	reviewID := r.PathValue("reviewID")
	if e := routes.Moderation.AuthorizeOwnerAction(r.Context(), body.CaseID, p.AccountID, "REVIEW", reviewID); e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	review, e := routes.Matches.CorrectReview(r.Context(), p.AccountID, reviewID, body.CaseID, key, body.MatchQuality, body.HostRating, body.Tags, body.SkillFeedback, body.Reason)
	if e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	if e = routes.Moderation.ResolveOwnerAction(r.Context(), body.CaseID, p.AccountID, "review corrected"); e != nil {
		routes.writeDomainError(w, r, e)
		return
	}
	writeJSON(w, review)
}
