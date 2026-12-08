package httpapi

import (
	"testing"

	"badmintonhub/internal/modules/matches"
)

// Payment instructions name the Host's bank account. Only the Host needs them
// on the match (to edit a draft and review it); players get them from their own
// payment obligations once they join, and guests never get them.
func TestMatchResponseForShowsPaymentInstructionOnlyToTheHost(t *testing.T) {
	match := matches.Match{ID: "match", HostID: "host", PaymentRecipient: "Nguyễn Văn A", PaymentInstructions: "VCB 0123456789", PaymentInstructionVersion: 2}
	hostView := matchResponseFor(match, "host")
	instruction, ok := hostView["paymentInstruction"].(map[string]any)
	if !ok || instruction["recipient"] != "Nguyễn Văn A" || instruction["instructions"] != "VCB 0123456789" || instruction["version"] != 2 {
		t.Fatalf("host paymentInstruction=%v", hostView["paymentInstruction"])
	}
	for _, viewer := range []string{"", "player"} {
		if value, present := matchResponseFor(match, viewer)["paymentInstruction"]; present {
			t.Errorf("viewer %q saw paymentInstruction %v", viewer, value)
		}
	}
	if value, present := matchResponse(match)["paymentInstruction"]; present {
		t.Errorf("viewer-free (list) response carried paymentInstruction %v", value)
	}
	free := matches.Match{ID: "free", HostID: "host", PaymentInstructionVersion: 1}
	if value, present := matchResponseFor(free, "host")["paymentInstruction"]; present {
		t.Errorf("match without recipient or instructions carried paymentInstruction %v", value)
	}
}
