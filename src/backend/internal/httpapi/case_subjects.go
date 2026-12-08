package httpapi

import (
	"context"
	"time"
)

// CaseSubjectResolver summarises what a moderation case points at, for the
// admin case detail. It returns (nil, nil) when the subject no longer exists
// or has nothing to show; the value is one of the *Subject types below.
// cmd/api implements it over each owning module's read contract.
type CaseSubjectResolver interface {
	CaseSubject(ctx context.Context, subjectType, subjectID string) (any, error)
}

// Kind always equals the case's subjectType, so a client can switch on it.

type MessageSubject struct {
	Kind            string    `json:"kind"`
	Body            string    `json:"body"`
	SenderID        string    `json:"senderId"`
	MatchID         string    `json:"matchId"`
	CreatedAt       time.Time `json:"createdAt"`
	ModerationState string    `json:"moderationState"`
}

type MatchSubject struct {
	Kind      string    `json:"kind"`
	Title     string    `json:"title"`
	HostID    string    `json:"hostId"`
	StartAt   time.Time `json:"startAt"`
	Status    string    `json:"status"`
	VenueName string    `json:"venueName"`
}

type UserSubject struct {
	Kind        string `json:"kind"`
	DisplayName string `json:"displayName"`
}

type ReviewSubject struct {
	Kind           string   `json:"kind"`
	MatchID        string   `json:"matchId"`
	ReviewerID     string   `json:"reviewerId"`
	TargetPlayerID string   `json:"targetPlayerId"`
	MatchQuality   int      `json:"matchQuality"`
	HostRating     int      `json:"hostRating"`
	SkillFeedback  string   `json:"skillFeedback"`
	Tags           []string `json:"tags"`
}

type AttendanceSubject struct {
	Kind     string `json:"kind"`
	MatchID  string `json:"matchId"`
	PlayerID string `json:"playerId"`
	Status   string `json:"status"`
}

type PaymentSubject struct {
	Kind        string `json:"kind"`
	Record      string `json:"record"`
	AmountMinor int64  `json:"amountMinor"`
	Currency    string `json:"currency"`
	Status      string `json:"status"`
	MatchID     string `json:"matchId"`
}
