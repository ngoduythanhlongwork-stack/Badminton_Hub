//go:build integration

package matches

import (
	"context"
	"testing"
	"time"
)

// Only people who had a place were ever in the match room: someone who asked
// and never got one must not read it afterwards (D-21, CO-01, CO-AC01).
func TestRoomHistoryIsForPeopleWhoHadAPlace(t *testing.T) {
	const player = seatOne
	for name, tc := range map[string]struct {
		approved, hostCancels, canRead bool
	}{
		"asked, then withdrew":            {false, false, false},
		"asked, then the Host cancelled":  {false, true, false},
		"joined, then withdrew":           {true, false, true},
		"joined, then the Host cancelled": {true, true, true},
	} {
		t.Run(name, func(t *testing.T) {
			r := integrationRepo(t)
			ctx := context.Background()
			start := time.Now().UTC().Truncate(time.Second).Add(24 * time.Hour)
			feeMatch(t, r, seatMatch, seatHost, start, JoinApproval)
			p, err := r.Join(ctx, player, seatMatch, "ask", start.Add(-10*time.Hour))
			if err != nil {
				t.Fatal(err)
			}
			if tc.approved {
				if _, err = r.Decide(ctx, seatHost, seatMatch, p.ID, "yes", ParticipationJoined, "", start.Add(-9*time.Hour)); err != nil {
					t.Fatal(err)
				}
			}
			lost := start.Add(-8 * time.Hour)
			if tc.hostCancels {
				_, err = r.CancelMatch(ctx, seatHost, seatMatch, "off", "Sân mất điện", lost)
			} else {
				_, err = r.CancelParticipation(ctx, player, p.ID, "out", "Bận", lost)
			}
			if err != nil {
				t.Fatal(err)
			}
			access, err := r.RoomAccess(ctx, player, seatMatch, start)
			if err != nil || access.CanSend || access.CanRead != tc.canRead {
				t.Fatalf("access=%+v error=%v, want CanRead=%v", access, err, tc.canRead)
			}
			if tc.canRead && (access.ReadThrough == nil || !access.ReadThrough.Equal(lost)) {
				t.Fatalf("read through=%v, want %v", access.ReadThrough, lost)
			}
		})
	}
}
