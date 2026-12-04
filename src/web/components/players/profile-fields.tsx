import { useId } from "react";
import { ChoiceGroup, DateOfBirthField } from "@/components/form/choices";
import { TextField } from "@/components/form/fields";
import { EXPERIENCES, FORMATS, GENDERS, PLAY_STYLES, SKILL_LEVELS, USUAL_PERIODS } from "@/lib/players/labels";
import { AREA_MAX, DISPLAY_NAME_MAX, splitDate, type OwnerProfile } from "@/lib/players/profile";

/*
 * The profile's three groups of questions (PRD E02). Onboarding asks one group per step; the edit
 * page asks all three at once. Field names match lib/players/profile.ts readers.
 */

type Errors = Record<string, string>;

/** After onboarding the date of birth is fixed (D-10): pass it as `lockedDateOfBirth` to show it, in the same place, instead of asking. */
export function AboutFields({ profile, errors, lockedDateOfBirth }: { profile: OwnerProfile; errors: Errors; lockedDateOfBirth?: string }) {
  return (
    <>
      <TextField
        label="Tên hiển thị"
        name="displayName"
        autoComplete="nickname"
        maxLength={DISPLAY_NAME_MAX}
        defaultValue={profile.displayName ?? ""}
        hint={`Tên người chơi khác thấy khi bạn tham gia kèo. Tối đa ${DISPLAY_NAME_MAX} ký tự.`}
        error={errors.displayName}
      />
      {lockedDateOfBirth ? (
        <div className="space-y-1">
          <p className="text-[0.9375rem] font-semibold text-ink">Ngày sinh</p>
          <p className="text-[0.9375rem] text-ink">{lockedDateOfBirth}</p>
          <p className="text-sm text-ink-muted">Đã xác nhận khi hoàn tất hồ sơ nên không đổi được.</p>
        </div>
      ) : (
        <DateOfBirthField
          defaultValue={splitDate(profile.dateOfBirth)}
          hint="Ví dụ 15 / 8 / 1995. Chỉ bạn thấy. Badminton Hub dành cho người từ 18 tuổi; sau khi hoàn tất hồ sơ, ngày sinh không đổi được."
          error={errors.dateOfBirth}
        />
      )}
      <ChoiceGroup
        legend="Giới tính (không bắt buộc)"
        name="gender"
        type="radio"
        columns={2}
        options={GENDERS}
        defaultValue={profile.gender}
        hint="Không hiển thị công khai."
        error={errors.gender}
      />
    </>
  );
}

export function LevelFields({ profile, errors }: { profile: OwnerProfile; errors: Errors }) {
  return (
    <>
      <ChoiceGroup
        legend="Bạn đã chơi cầu lông bao lâu?"
        name="experience"
        type="radio"
        columns={2}
        options={EXPERIENCES}
        defaultValue={profile.experience}
        error={errors.experience}
      />
      <ChoiceGroup
        legend="Trình độ của bạn"
        name="skillLevel"
        type="radio"
        options={SKILL_LEVELS}
        defaultValue={profile.skillLevel}
        hint="Tự đánh giá: chọn mức gần nhất. Sau các kèo, góp ý của người chơi cùng sân sẽ cho bạn biết nếu nên đổi mức."
        error={errors.skillLevel}
      />
    </>
  );
}

export function PlayFields({ profile, errors, areas }: { profile: OwnerProfile; errors: Errors; areas: string[] }) {
  const listId = useId();
  return (
    <>
      <ChoiceGroup
        legend="Bạn thích đánh thể thức nào?"
        name="formats"
        type="checkbox"
        columns={3}
        options={FORMATS}
        defaultValue={profile.preferredFormats}
        hint="Chọn một hoặc nhiều."
        error={errors.formats}
      />
      <ChoiceGroup
        legend="Bạn thích chơi theo kiểu nào?"
        name="styles"
        type="checkbox"
        columns={2}
        options={PLAY_STYLES}
        defaultValue={profile.playStyles}
        hint="Chọn một hoặc nhiều."
        error={errors.styles}
      />
      <ChoiceGroup
        legend="Bạn hay chơi vào buổi nào?"
        name="periods"
        type="checkbox"
        columns={3}
        options={USUAL_PERIODS}
        defaultValue={profile.usualPeriods}
        hint="Theo giờ của sân. Chọn một hoặc nhiều."
        error={errors.periods}
      />
      <TextField
        label="Khu vực bạn hay chơi"
        name="area"
        autoComplete="off"
        maxLength={AREA_MAX}
        list={areas.length > 0 ? listId : undefined}
        defaultValue={profile.regularArea ?? ""}
        hint={
          areas.length > 0
            ? "Gõ để xem gợi ý từ các sân đang có, ví dụ Quận 10. Chọn đúng tên trong gợi ý để kèo ở khu đó được ưu tiên."
            : "Ghi đủ tên quận, huyện, không viết tắt, ví dụ Quận 10 hoặc Thủ Đức, để kèo gần bạn được ưu tiên."
        }
        error={errors.area}
      />
      {areas.length > 0 && (
        <datalist id={listId}>
          {areas.map((area) => (
            <option key={area} value={area} />
          ))}
        </datalist>
      )}
    </>
  );
}
