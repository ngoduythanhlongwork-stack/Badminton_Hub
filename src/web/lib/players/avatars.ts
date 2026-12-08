/*
 * The drawn avatars (D-27): eight things on a court, never a person, so nobody picks a gender, a skin
 * colour or an age. The API stores the code in `avatarUrl` (owner) and sends it as `avatar` (public);
 * anything else, or nothing, falls back to the initials.
 */

export const AVATAR_PRESETS = [
  { code: "preset:racket", label: "Vợt" },
  { code: "preset:shuttle", label: "Quả cầu" },
  { code: "preset:net", label: "Lưới" },
  { code: "preset:service-box", label: "Ô giao cầu" },
  { code: "preset:flight", label: "Đường cầu" },
  { code: "preset:smash", label: "Cú đập" },
  { code: "preset:shoe", label: "Giày" },
  { code: "preset:scoreboard", label: "Bảng điểm" },
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number]["code"];

/** The preset a stored value names, or null for the initials (unknown codes included, so an old client never breaks). */
export function presetOf(value: string | null | undefined): AvatarPreset | null {
  return AVATAR_PRESETS.find((preset) => preset.code === value)?.code ?? null;
}
