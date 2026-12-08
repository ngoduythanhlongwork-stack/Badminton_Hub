package httpapi

import (
	"context"
	"errors"
	"net/http"
	"time"

	"badmintonhub/internal/modules/players"
)

// BadgeReader serves play badges (D-26). cmd/api implements it over the
// Matches play history and the Players profile, so neither module reads the
// other's tables.
type BadgeReader interface {
	// OwnBadges returns all four badges, earned or not, for the owner.
	OwnBadges(ctx context.Context, accountID string) ([]players.Badge, error)
	// PublicBadges returns the earned badges another person may see: none
	// unless the owner opted in. An unknown or unfinished profile is
	// players.ErrNotFound, as on GET /players/{playerID}.
	PublicBadges(ctx context.Context, playerID string) ([]players.Badge, error)
}

type badgeResponse struct {
	Code     players.BadgeCode `json:"code"`
	Earned   bool              `json:"earned"`
	Progress int               `json:"progress"`
	Target   int               `json:"target"`
	EarnedAt *time.Time        `json:"earnedAt"`
}

func badgeListResponse(badges []players.Badge) map[string]any {
	items := make([]badgeResponse, 0, len(badges))
	for _, badge := range badges {
		items = append(items, badgeResponse{Code: badge.Code, Earned: badge.Earned, Progress: badge.Progress, Target: badge.Target, EarnedAt: badge.EarnedAt})
	}
	return map[string]any{"items": items}
}

var errBadgesUnavailable = errors.New("badge reader is not configured")

func (routes R1Routes) myBadges(w http.ResponseWriter, r *http.Request) {
	if routes.Badges == nil {
		routes.writeDomainError(w, r, errBadgesUnavailable)
		return
	}
	principal, _ := PrincipalFromContext(r.Context())
	badges, err := routes.Badges.OwnBadges(r.Context(), principal.AccountID)
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, badgeListResponse(badges))
}

func (routes R1Routes) publicPlayerBadges(w http.ResponseWriter, r *http.Request) {
	if routes.Badges == nil {
		routes.writeDomainError(w, r, errBadgesUnavailable)
		return
	}
	badges, err := routes.Badges.PublicBadges(r.Context(), r.PathValue("playerID"))
	if err != nil {
		routes.writeDomainError(w, r, err)
		return
	}
	writeJSON(w, badgeListResponse(badges))
}
