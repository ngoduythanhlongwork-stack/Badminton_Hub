import { AVATAR_PRESETS, presetOf } from "@/lib/players/avatars";
import type { OwnerProfile } from "@/lib/players/profile";
import { cn } from "@/lib/utils";
import { AvatarArt } from "./avatar-art";
import { PlayerAvatar } from "./player-summary";

/** The tile every choice here shares with ChoiceGroup: white, square, a 2px court edge when chosen. */
const TILE = cn(
  "flex cursor-pointer border bg-card text-ink transition-colors",
  "border-input hover:border-ink-muted has-[:checked]:border-court has-[:checked]:outline-1 has-[:checked]:-outline-offset-2 has-[:checked]:outline-court",
);

/*
 * What others see beside the facts (D-26, D-27): a drawn avatar or the initials, and whether earned
 * badges show on the public profile. Native radios and a checkbox, so the form posts them as is.
 */
export function ShowcaseFields({ profile }: { profile: OwnerProfile }) {
  const chosen = presetOf(profile.avatarUrl) ?? "";
  return (
    <div className="space-y-6">
      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-1 text-[0.9375rem] leading-snug font-semibold text-ink">Hình đại diện</legend>
        <p className="text-sm text-ink-muted">Đồ vật trên sân, không phải ảnh của bạn. Người khác thấy hình này cạnh tên bạn.</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          <label className={cn(TILE, "flex-col items-start gap-2.5 p-3")}>
            <PlayerAvatar name={profile.displayName} size="md" />
            <span className="flex items-center gap-2 text-sm leading-snug font-semibold">
              <input type="radio" name="avatar" value="" defaultChecked={chosen === ""} className="size-5 shrink-0 accent-court" />
              Chữ cái đầu
            </span>
          </label>
          {AVATAR_PRESETS.map((preset) => (
            <label key={preset.code} className={cn(TILE, "flex-col items-start gap-2.5 p-3")}>
              <AvatarArt preset={preset.code} className="block size-14" />
              <span className="flex items-center gap-2 text-sm leading-snug font-semibold">
                <input
                  type="radio"
                  name="avatar"
                  value={preset.code}
                  defaultChecked={chosen === preset.code}
                  className="size-5 shrink-0 accent-court"
                />
                {preset.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className={cn(TILE, "min-h-12 items-start gap-3 px-3.5 py-3")}>
        <input
          type="checkbox"
          name="badgesPublic"
          defaultChecked={profile.badgesPublic}
          aria-describedby="badges-public-description"
          className="mt-0.5 size-5 shrink-0 accent-court"
        />
        <span className="min-w-0">
          <span className="block leading-snug font-semibold">Hiện huy hiệu trên hồ sơ công khai</span>
          <span id="badges-public-description" className="mt-0.5 block text-sm leading-snug text-ink-muted">
            Chỉ hiện huy hiệu bạn đã đạt, không hiện tiến độ. Mặc định tắt.
          </span>
        </span>
      </label>
    </div>
  );
}
