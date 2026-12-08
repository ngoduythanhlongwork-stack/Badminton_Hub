package main

import (
	"context"
	"errors"
	"fmt"

	"badmintonhub/internal/httpapi"
	"badmintonhub/internal/modules/communication"
	"badmintonhub/internal/modules/matches"
	"badmintonhub/internal/modules/payments"
	"badmintonhub/internal/modules/players"
)

// The read contracts the admin case preview uses, one per owning module.
type (
	messageSubjects interface {
		MessageSummary(context.Context, string) (communication.MessageSummary, error)
	}
	matchSubjects interface {
		MatchSubject(context.Context, string) (matches.Match, error)
		ReviewSubject(context.Context, string) (matches.Review, error)
		ParticipationSubject(context.Context, string) (matches.Participation, error)
	}
	userSubjects interface {
		GetPublicProfile(context.Context, string) (players.PublicProfile, error)
	}
	paymentSubjects interface {
		PaymentSubject(context.Context, string) (payments.PaymentSummary, error)
	}
)

// caseSubjects resolves a moderation case's subject through the module that
// owns it; moderation never reads those tables. A missing record is (nil, nil).
type caseSubjects struct {
	messages messageSubjects
	matches  matchSubjects
	users    userSubjects
	payments paymentSubjects
}

var _ httpapi.CaseSubjectResolver = caseSubjects{}

func (c caseSubjects) CaseSubject(ctx context.Context, subjectType, subjectID string) (any, error) {
	subject, err := c.resolve(ctx, subjectType, subjectID)
	if errors.Is(err, communication.ErrNotFound) || errors.Is(err, matches.ErrNotFound) || errors.Is(err, players.ErrNotFound) || errors.Is(err, payments.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("resolving %s case subject: %w", subjectType, err)
	}
	return subject, nil
}

func (c caseSubjects) resolve(ctx context.Context, subjectType, subjectID string) (any, error) {
	switch subjectType {
	case "MESSAGE":
		m, err := c.messages.MessageSummary(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		return httpapi.MessageSubject{Kind: subjectType, Body: m.Body, SenderID: m.SenderID, MatchID: m.MatchID, CreatedAt: m.CreatedAt, ModerationState: m.ModerationState}, nil
	case "MATCH":
		m, err := c.matches.MatchSubject(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		return httpapi.MatchSubject{Kind: subjectType, Title: m.Title, HostID: m.HostID, StartAt: m.StartAt, Status: string(m.Status), VenueName: m.Venue.Name}, nil
	case "USER":
		p, err := c.users.GetPublicProfile(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		return httpapi.UserSubject{Kind: subjectType, DisplayName: p.DisplayName}, nil
	case "REVIEW":
		v, err := c.matches.ReviewSubject(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		tags := v.Tags
		if tags == nil {
			tags = []string{}
		}
		return httpapi.ReviewSubject{Kind: subjectType, MatchID: v.MatchID, ReviewerID: v.ReviewerID, TargetPlayerID: v.TargetPlayerID, MatchQuality: v.MatchQuality, HostRating: v.HostRating, SkillFeedback: v.SkillFeedback, Tags: tags}, nil
	case "ATTENDANCE":
		p, err := c.matches.ParticipationSubject(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		return httpapi.AttendanceSubject{Kind: subjectType, MatchID: p.MatchID, PlayerID: p.PlayerID, Status: string(p.Status)}, nil
	case "PAYMENT":
		p, err := c.payments.PaymentSubject(ctx, subjectID)
		if err != nil {
			return nil, err
		}
		return httpapi.PaymentSubject{Kind: subjectType, Record: p.Record, AmountMinor: p.AmountMinor, Currency: p.Currency, Status: p.Status, MatchID: p.MatchID}, nil
	default:
		return nil, nil
	}
}
