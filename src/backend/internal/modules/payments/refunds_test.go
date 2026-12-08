package payments

import "testing"

// The web decides which refund actions to offer from the role: the Host
// (PAYEE) reports the money as sent, the player (PAYER) confirms or disputes.
// Swapping the two would let the wrong side act on someone else's money.
func TestRefundRoleForFollowsTheCallersSide(t *testing.T) {
	refund := Refund{PayerID: "player", PayeeID: "host"}
	for _, tc := range []struct {
		caller, want string
	}{
		{"player", RefundRolePayer},
		{"host", RefundRolePayee},
		{"stranger", ""},
		{"", ""},
	} {
		if got := refund.RoleFor(tc.caller); got != tc.want {
			t.Errorf("RoleFor(%q)=%q, want %q", tc.caller, got, tc.want)
		}
	}
	if RefundRolePayer != "PAYER" || RefundRolePayee != "PAYEE" {
		t.Fatalf("roles are part of the API contract: %q %q", RefundRolePayer, RefundRolePayee)
	}
}
