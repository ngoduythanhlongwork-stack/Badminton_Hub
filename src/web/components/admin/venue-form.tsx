"use client";

import { LoaderCircle } from "lucide-react";
import { useId } from "react";
import { saveVenue } from "@/app/(app)/admin/actions";
import { SelectField, TextAreaField, TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import { PRICE_SOURCES, PRICE_UNITS, readVenueDraft, TIME_ZONES } from "@/lib/admin/commands";
import type { components } from "@/lib/api/schema";

type Venue = components["schemas"]["Venue"];

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-5 border-t-2 border-court pt-5">
      <legend className="float-left mb-3 w-full font-display text-[1.5rem] leading-none font-bold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

/** "10.7626" → "10,7626", as Vietnamese readers write decimals; both are accepted back. */
function decimal(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value).replace(".", ",");
}

/*
 * The venue editor (plan F10): one form for a new draft and for an existing venue, since the API
 * replaces a venue in full. Grouped as an admin fills it in from a call or a visit: where it is, when it
 * is open and what it has, then the price guidance. What publishing needs is said on the groups that
 * hold it, so a draft can be saved half done and finished later.
 */
export function VenueForm({ venue, areas }: { venue: Venue | null; areas: string[] }) {
  const listId = useId();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    saveVenue,
    (data) => readVenueDraft((name) => String(data.get(name) ?? ""), [], new Date()).errors,
  );
  const lines = (values: string[] | undefined) => (values ?? []).join("\n");

  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="max-w-[44rem] space-y-8">
      <input type="hidden" name="venueId" value={venue?.id ?? ""} />
      {failure && !failure.fieldErrors && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}

      <Group title="Sân ở đâu">
        <TextField label="Tên sân" name="name" defaultValue={venue?.name} maxLength={120} required error={errors.name} />
        <TextField label="Địa chỉ" name="address" defaultValue={venue?.address} maxLength={300} autoComplete="off" error={errors.address} />
        <div className="space-y-2">
          <TextField
            label="Khu vực"
            name="area"
            defaultValue={venue?.area}
            maxLength={120}
            list={listId}
            hint="Người chơi tìm sân và kèo theo đúng tên khu vực này, nên viết giống các sân cùng khu."
            error={errors.area}
          />
          <datalist id={listId}>
            {areas.map((area) => (
              <option key={area} value={area} />
            ))}
          </datalist>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Vĩ độ"
            name="latitude"
            defaultValue={decimal(venue?.latitude)}
            inputMode="decimal"
            hint="Ví dụ 10,7626"
            error={errors.latitude}
          />
          <TextField
            label="Kinh độ"
            name="longitude"
            defaultValue={decimal(venue?.longitude)}
            inputMode="decimal"
            hint="Ví dụ 106,6667"
            error={errors.longitude}
          />
        </div>
        <p className="text-sm leading-relaxed text-ink-muted">
          Cần có để đăng sân. Ứng dụng chưa hiện bản đồ nên người chơi không thấy hai số này. Lấy từ Google Maps: bấm chuột phải vào sân, số
          đầu tiên trong menu là vĩ độ rồi tới kinh độ. Trên điện thoại thì giữ ngón tay trên sân rồi chép hai số.
        </p>
        <SelectField label="Múi giờ" name="timeZone" defaultValue={venue?.timeZone || "Asia/Ho_Chi_Minh"} options={TIME_ZONES} />
      </Group>

      <Group title="Giờ mở cửa và tiện ích">
        <TextAreaField
          label="Giờ mở cửa"
          name="openingHours"
          rows={3}
          defaultValue={lines(venue?.openingHours)}
          hint="Mỗi dòng một khung giờ, ví dụ “05:00–22:00” hoặc “Thứ Bảy, Chủ nhật: 06:00–21:00”."
        />
        <TextAreaField
          label="Các sân"
          name="courts"
          rows={3}
          defaultValue={lines(venue?.courts)}
          hint="Mỗi dòng một sân, như Host sẽ chọn: “Sân 1”, “Sân A”."
        />
        <TextAreaField
          label="Tiện ích"
          name="amenities"
          rows={3}
          defaultValue={lines(venue?.amenities)}
          hint="Mỗi dòng một tiện ích: “Gửi xe”, “Nước uống”."
        />
      </Group>

      <Group title="Giá tham khảo">
        <p className="text-sm leading-relaxed text-ink-muted">
          Không bắt buộc. Người chơi thấy giá này là “Giá tham khảo”, không phải phí kèo.
        </p>
        <TextField
          label="Giá (đồng)"
          name="priceAmount"
          inputMode="numeric"
          defaultValue={venue?.price ? String(venue.price.amountMinor) : ""}
          hint="Để trống nếu chưa biết giá."
          error={errors.priceAmount}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField label="Tính theo" name="priceUnit" defaultValue={venue?.price?.unit ?? "HOUR"} options={PRICE_UNITS} />
          <SelectField label="Nguồn giá" name="priceSource" defaultValue={venue?.price?.sourceKind ?? "VENUE"} options={PRICE_SOURCES} />
        </div>
      </Group>

      <div className="space-y-3 border-t-2 border-ink pt-5">
        <Button type="submit" variant={venue ? "outline" : "primary"} disabled={pending} className="max-sm:w-full">
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {pending ? "Đang lưu…" : venue ? "Lưu thay đổi" : "Lưu nháp"}
        </Button>
        {venue?.status === "PUBLISHED" && (
          <p className="text-sm text-ink-muted">Sân đang đăng: lưu thay đổi cần đủ địa chỉ, khu vực, tọa độ và giờ mở cửa.</p>
        )}
      </div>
      <p role="status" className="sr-only">
        {pending ? "Đang lưu sân." : ""}
      </p>
    </form>
  );
}
