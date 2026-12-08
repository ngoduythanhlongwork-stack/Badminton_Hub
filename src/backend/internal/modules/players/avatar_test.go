package players

import (
	"context"
	"errors"
	"testing"
	"time"
)

func avatarService(t *testing.T) (*Service, *memoryRepository) {
	t.Helper()
	repository := &memoryRepository{}
	service, err := NewService(repository, fixedClock{time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)}, nil)
	if err != nil {
		t.Fatal(err)
	}
	return service, repository
}

// D-27: an avatar is one of eight drawn presets or nothing. A URL would mean
// uploads and hosting other people's images, which the MVP does not do.
func TestSaveDraftAcceptsOnlyAvatarPresets(t *testing.T) {
	ctx := context.Background()
	for _, preset := range []string{"preset:racket", "preset:shuttle", "preset:net", "preset:service-box", "preset:flight", "preset:smash", "preset:shoe", "preset:scoreboard"} {
		service, _ := avatarService(t)
		value := preset
		profile, err := service.SaveDraft(ctx, "p1", Draft{AvatarURL: &value})
		if err != nil || profile.AvatarURL == nil || *profile.AvatarURL != preset {
			t.Fatalf("%s: profile=%+v err=%v", preset, profile.AvatarURL, err)
		}
	}
	service, _ := avatarService(t)
	if profile, err := service.SaveDraft(ctx, "p1", Draft{}); err != nil || profile.AvatarURL != nil {
		t.Fatalf("no avatar: avatar=%v err=%v", profile.AvatarURL, err)
	}
	for _, rejected := range []string{"https://example.com/me.png", "preset:", "preset:vot", "PRESET:NET", "racket", "preset:net?x=1", "/preset:net"} {
		value := rejected
		_, err := service.SaveDraft(ctx, "p1", Draft{AvatarURL: &value})
		if !errors.Is(err, ErrInvalidAvatar) || !errors.Is(err, ErrInvalidProfile) {
			t.Fatalf("%q: err=%v, want ErrInvalidAvatar wrapping ErrInvalidProfile", rejected, err)
		}
	}
}

// A URL saved before D-27 is not shown to anyone, and the owner gets null back
// so re-saving the form clears it instead of failing validation.
func TestStoredNonPresetAvatarReadsAsNull(t *testing.T) {
	ctx := context.Background()
	service, repository := avatarService(t)
	legacy, name, level := "https://example.com/me.png", "An", SkillIntermediate
	repository.profile = &OwnerProfile{AccountID: "p1", Status: OnboardingComplete, AvatarURL: &legacy, DisplayName: &name, SkillLevel: &level, Version: 1}
	owner, err := service.GetOwnerProfile(ctx, "p1")
	if err != nil || owner.AvatarURL != nil {
		t.Fatalf("owner avatar=%v err=%v", owner.AvatarURL, err)
	}
	public, err := service.GetPublicProfile(ctx, "p1")
	if err != nil || public.Avatar != nil {
		t.Fatalf("public avatar=%v err=%v", public.Avatar, err)
	}
	preset := "preset:smash"
	repository.profile.AvatarURL = &preset
	public, err = service.GetPublicProfile(ctx, "p1")
	if err != nil || public.Avatar == nil || *public.Avatar != preset {
		t.Fatalf("public preset avatar=%v err=%v", public.Avatar, err)
	}
}

// badgesPublic is opt-in, and a draft that leaves it out keeps the choice: the
// profile form saving other fields must not hide badges again.
func TestSaveDraftKeepsBadgesPublicUnlessGiven(t *testing.T) {
	ctx := context.Background()
	service, _ := avatarService(t)
	profile, err := service.SaveDraft(ctx, "p1", Draft{})
	if err != nil || profile.BadgesPublic {
		t.Fatalf("default badgesPublic=%v err=%v", profile.BadgesPublic, err)
	}
	on, off := true, false
	if profile, err = service.SaveDraft(ctx, "p1", Draft{BadgesPublic: &on}); err != nil || !profile.BadgesPublic {
		t.Fatalf("turn on: %v err=%v", profile.BadgesPublic, err)
	}
	if profile, err = service.SaveDraft(ctx, "p1", Draft{}); err != nil || !profile.BadgesPublic {
		t.Fatalf("omitted must keep it on: %v err=%v", profile.BadgesPublic, err)
	}
	if profile, err = service.SaveDraft(ctx, "p1", Draft{BadgesPublic: &off}); err != nil || profile.BadgesPublic {
		t.Fatalf("turn off: %v err=%v", profile.BadgesPublic, err)
	}
}
