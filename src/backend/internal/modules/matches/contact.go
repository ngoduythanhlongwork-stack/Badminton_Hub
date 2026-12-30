package matches

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

const (
	hostContactMaxRunes = 200
	// A player can still reach the Host for this long after the match ends.
	hostContactReadable = 7 * 24 * time.Hour
	// Then the contact is erased.
	hostContactKept = 30 * 24 * time.Hour
	// Each join request reveals one contact, so requests are capped per account
	// to keep an account from collecting them.
	maxJoinRequests   = 20
	joinRequestWindow = 24 * time.Hour
)

// cleanHostContact trims a contact and requires one line of 1 to 200 characters.
func cleanHostContact(raw string) (string, error) {
	contact := strings.TrimSpace(raw)
	multiline := strings.ContainsFunc(contact, func(r rune) bool {
		return unicode.IsControl(r) || r == '\u2028' || r == '\u2029'
	})
	if contact == "" || multiline || utf8.RuneCountInString(contact) > hostContactMaxRunes {
		return "", fmt.Errorf("%w: host contact must be one line of 1 to %d characters", ErrInvalid, hostContactMaxRunes)
	}
	return contact, nil
}

// HostContact returns the Host's contact for a match when the viewer may read
// it (MA-BR12) and "" otherwise. Match never carries the contact, so this is
// the only way out of the module for it.
func (s Service) HostContact(ctx context.Context, viewerID, matchID string) (string, error) {
	return s.repo.HostContact(ctx, viewerID, matchID, s.now().UTC())
}

// PurgeHostContacts erases the contacts of matches that ended over 30 days ago.
func (s Service) PurgeHostContacts(ctx context.Context) (int, error) {
	repo, ok := s.repo.(R2Repository)
	if !ok {
		return 0, ErrInvalid
	}
	return repo.PurgeHostContacts(ctx, s.now().UTC())
}

func (r *PostgresRepository) HostContact(ctx context.Context, viewerID, matchID string, now time.Time) (string, error) {
	if viewerID == "" {
		return "", nil
	}
	var contact string
	var isHost, cancelledByHost bool
	var startAt, endAt time.Time
	var status ParticipationStatus
	// CancelMatch stamps the match and everyone still in it with one time, which
	// tells them apart from a player who had already withdrawn.
	err := r.pool.QueryRow(ctx, `SELECT m.host_contact,m.host_id=$2,m.start_at,m.end_at,coalesce(p.status,''),
	coalesce(m.status='CANCELLED' AND p.status='CANCELLED' AND p.updated_at=m.cancelled_at,false)
FROM matches.matches m LEFT JOIN LATERAL (
	SELECT status,updated_at FROM matches.participations WHERE match_id=m.id AND player_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1
) p ON true WHERE m.id=$1`, matchID, viewerID).Scan(&contact, &isHost, &startAt, &endAt, &status, &cancelledByHost)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("reading host contact: %w", err)
	}
	if isHost {
		return contact, nil
	}
	readable := false
	switch status {
	case ParticipationRequested:
		readable = now.Before(startAt)
	case ParticipationJoined, ParticipationCheckedIn, ParticipationCompleted, ParticipationNoShow, ParticipationUnknown:
		readable = !now.After(endAt.Add(hostContactReadable))
	case ParticipationCancelled:
		readable = cancelledByHost && !now.After(endAt.Add(hostContactReadable))
	}
	if !readable {
		return "", nil
	}
	return contact, nil
}

func (r *PostgresRepository) PurgeHostContacts(ctx context.Context, now time.Time) (int, error) {
	var purged int
	// The edit log goes too: its fingerprint is derived from the contact.
	err := r.pool.QueryRow(ctx, `WITH purged AS (
	UPDATE matches.matches SET host_contact='' WHERE host_contact<>'' AND end_at<$1 RETURNING id
), forgotten AS (
	DELETE FROM matches.command_results WHERE action='update-published' AND resource_id IN (SELECT id FROM purged)
) SELECT count(*) FROM purged`, now.Add(-hostContactKept)).Scan(&purged)
	if err != nil {
		return 0, fmt.Errorf("purging host contacts: %w", err)
	}
	return purged, nil
}

// checkRequestLimit refuses a join once the player has asked 20 times in 24
// hours, whatever became of those requests. It takes the lock reserve uses, so
// two requests sent together cannot both take the last one.
func checkRequestLimit(ctx context.Context, tx pgx.Tx, player string, now time.Time) error {
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, player); err != nil {
		return fmt.Errorf("locking player requests: %w", err)
	}
	var recent int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM matches.participations p JOIN matches.matches m ON m.id=p.match_id
WHERE p.player_id=$1 AND m.host_id<>$1 AND p.created_at>$2`, player, now.Add(-joinRequestWindow)).Scan(&recent); err != nil {
		return fmt.Errorf("counting join requests: %w", err)
	}
	if recent >= maxJoinRequests {
		return ErrTooManyRequests
	}
	return nil
}

// updateFingerprint identifies one published-match edit. The contact goes in as
// a hash so the command log does not hold a phone number in clear.
func updateFingerprint(matchID string, capacity int, description string, contact *string) string {
	fingerprint := fmt.Sprintf("%s:%d:%s", matchID, capacity, description)
	if contact == nil {
		return fingerprint
	}
	sum := sha256.Sum256([]byte(matchID + ":" + *contact))
	return fingerprint + ":contact:" + hex.EncodeToString(sum[:])
}
