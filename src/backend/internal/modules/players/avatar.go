package players

import (
	"fmt"
	"slices"
)

// AvatarPresets are the only avatars a player can choose (D-27). The value is a
// code the web app draws, never a URL: there are no uploads.
var AvatarPresets = []string{
	"preset:racket", "preset:shuttle", "preset:net", "preset:service-box",
	"preset:flight", "preset:smash", "preset:shoe", "preset:scoreboard",
}

// ErrInvalidAvatar is an ErrInvalidProfile about avatarUrl alone, so the API
// can name the field.
var ErrInvalidAvatar = fmt.Errorf("%w: avatar must be one of the presets", ErrInvalidProfile)

// IsAvatarPreset reports whether value is exactly one of AvatarPresets.
func IsAvatarPreset(value string) bool { return slices.Contains(AvatarPresets, value) }

// avatarPreset hides a stored value that is not a preset, such as a URL saved
// before D-27, so every reader sees a preset or nothing.
func avatarPreset(value *string) *string {
	if value == nil || !IsAvatarPreset(*value) {
		return nil
	}
	preset := *value
	return &preset
}
