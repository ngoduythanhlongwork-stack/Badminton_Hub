"use client";

import { CircleAlert, MapPin } from "lucide-react";
import { useId, type ReactNode } from "react";
import { createDraft, updateDraft, updatePublished } from "@/app/(app)/matches/hosting-actions";
import { ChoiceGroup } from "@/components/form/choices";
import { SelectField, TextAreaField, TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import {
  CAPACITY_MAX,
  CAPACITY_MIN,
  INSTRUCTIONS_MAX,
  readDraft,
  readPublishedUpdate,
  RECIPIENT_MAX,
  TEXT_MAX,
  TITLE_MAX,
} from "@/lib/matches/authoring";
import { FORMATS, PLAY_STYLES, SKILL_LEVELS, type Option } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

export type FormVenue = { id: string; name: string; address: string; area: string; timeZone: string; courts: string[] };

export type DraftValues = {
  title: string;
  description: string;
  format: string;
  style: string;
  court: string;
  date: string;
  startTime: string;
  endTime: string;
  minLevel: string;
  maxLevel: string;
  capacity: string;
  joinMode: string;
  hostPlays: boolean;
  rules: string;
  courtAttested: boolean;
  /** Money (F8), in đồng as typed; "" or "0" is free. */
  fee: string;
  deposit: string;
  paymentRecipient: string;
  paymentInstructions: string;
};

export const EMPTY_DRAFT: DraftValues = {
  title: "",
  description: "",
  format: "",
  style: "",
  court: "",
  date: "",
  startTime: "",
  endTime: "",
  minLevel: "1",
  maxLevel: String(SKILL_LEVELS.length),
  capacity: "",
  joinMode: "INSTANT",
  hostPlays: true,
  rules: "",
  courtAttested: false,
  fee: "0",
  deposit: "0",
  paymentRecipient: "",
  paymentInstructions: "",
};

/** Written for the Host: what each way of joining means for the people who ask (backend Join). */
const JOIN_MODES: Option<"INSTANT" | "APPROVAL_REQUIRED">[] = [
  { value: "INSTANT", label: "Vào ngay", description: "Người chơi trong khoảng trình độ trên vào thẳng khi còn chỗ." },
  {
    value: "APPROVAL_REQUIRED",
    label: "Host duyệt",
    description: "Bạn xem hồ sơ rồi nhận hoặc từ chối từng người, kể cả người ngoài khoảng trình độ.",
  },
];

const LEVELS = SKILL_LEVELS.map((level, index) => ({ value: String(index + 1), label: level.label }));
const VIETNAM = "Asia/Ho_Chi_Minh";

/*
 * Drawing up a match (plan F7, shape: one form, then a review page). A new match and a draft take
 * every field and save as a draft (POST / PUT); nothing is public until the Host publishes from the
 * management page. Times are typed in the venue's clock. Fields are uncontrolled and checked in the
 * browser first, then again on the server, so what the Host typed survives an error.
 */
export function DraftForm({
  venue,
  values,
  matchId,
  changeVenueHref,
  today,
}: {
  venue: FormVenue;
  values: DraftValues;
  /** Absent for a new match. */
  matchId?: string;
  changeVenueHref: string;
  /** The venue's date today, the earliest a match can be. */
  today: string;
}) {
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    matchId ? updateDraft : createDraft,
    (data) => readDraft(data, venue.timeZone, new Date()).errors,
  );
  const zone = venue.timeZone === VIETNAM ? "giờ Việt Nam" : venue.timeZone;

  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate aria-label="Thông tin kèo" className="space-y-8">
      {matchId && <input type="hidden" name="matchId" value={matchId} />}
      <input type="hidden" name="venueId" value={venue.id} />
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}

      {/* The venue first: it was chosen a step before, and "Đổi sân" leaves the page, so nothing typed is lost (critique F4). */}
      <Group title="Sân và giờ">
        <div className="flex flex-col gap-3 border border-border p-4 sm:flex-row sm:items-start sm:justify-between">
          <p className="flex min-w-0 gap-2.5">
            <MapPin className="mt-0.5 size-5 shrink-0 text-court" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block font-semibold [overflow-wrap:anywhere] text-ink">{venue.name}</span>
              <span className="block text-sm leading-snug [overflow-wrap:anywhere] text-ink-muted">
                {venue.address} · {venue.area}
              </span>
            </span>
          </p>
          <TextLink href={changeVenueHref} className="shrink-0 text-[0.9375rem]">
            Đổi sân
          </TextLink>
        </div>
        {errors.venueId && <FieldProblem>{errors.venueId}</FieldProblem>}
        {venue.courts.length > 0 && (
          <SelectField
            label="Số sân"
            name="court"
            defaultValue={values.court}
            options={[{ value: "", label: "Chưa chốt số sân" }, ...venue.courts.map((court) => ({ value: court, label: court }))]}
            hint="Người chơi thấy số sân trong thông tin kèo."
            error={errors.court}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <TextField label="Ngày" name="date" type="date" min={today} defaultValue={values.date} error={errors.date} />
          <TextField label="Bắt đầu" name="startTime" type="time" step={300} defaultValue={values.startTime} error={errors.startTime} />
          <TextField label="Kết thúc" name="endTime" type="time" step={300} defaultValue={values.endTime} error={errors.endTime} />
        </div>
        <p className="text-sm text-ink-muted">Giờ tại sân ({zone}).</p>
        <Check
          name="courtAttested"
          defaultChecked={values.courtAttested}
          label="Tôi đã đặt sân này ngoài Badminton Hub cho đúng ngày giờ trên"
          error={errors.courtAttested}
        >
          Badminton Hub không đặt sân hộ. Người chơi sẽ thấy dòng &ldquo;Host tự xác nhận đã có sân&rdquo;.
        </Check>
      </Group>

      <Group title="Kèo">
        <TextField label="Tên kèo" name="title" defaultValue={values.title} maxLength={TITLE_MAX} error={errors.title} />
        <ChoiceGroup
          legend="Thể thức"
          name="format"
          type="radio"
          options={FORMATS}
          defaultValue={values.format}
          error={errors.format}
          columns={3}
        />
        <ChoiceGroup
          legend="Kiểu chơi"
          name="style"
          type="radio"
          options={PLAY_STYLES}
          defaultValue={values.style}
          error={errors.style}
          columns={2}
        />
        <TextAreaField
          label="Mô tả"
          name="description"
          defaultValue={values.description}
          maxLength={TEXT_MAX}
          hint="Kèo dành cho ai, chơi thế nào, mang gì theo."
          error={errors.description}
        />
      </Group>

      <Group title="Người chơi">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Trình độ từ" name="minLevel" defaultValue={values.minLevel} options={LEVELS} error={errors.minLevel} />
          <SelectField label="Trình độ đến" name="maxLevel" defaultValue={values.maxLevel} options={LEVELS} error={errors.maxLevel} />
        </div>
        <div className="sm:max-w-[16rem]">
          <TextField
            label="Số người tối đa"
            name="capacity"
            type="number"
            inputMode="numeric"
            min={CAPACITY_MIN}
            max={CAPACITY_MAX}
            defaultValue={values.capacity}
            hint="Tính cả bạn nếu bạn chơi."
            error={errors.capacity}
          />
        </div>
        <ChoiceGroup
          legend="Cách tham gia"
          name="joinMode"
          type="radio"
          options={JOIN_MODES}
          defaultValue={values.joinMode}
          error={errors.joinMode}
          columns={2}
        />
        <Check name="hostPlays" defaultChecked={values.hostPlays} label="Tôi cũng chơi trong kèo này">
          Bạn giữ một chỗ trong số người tối đa ngay khi đăng kèo.
        </Check>
      </Group>

      <Group title="Phí và chuyển khoản">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Phí mỗi người"
            name="fee"
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            defaultValue={values.fee}
            hint="Số đồng mỗi người trả. Để 0 nếu kèo miễn phí."
            error={errors.fee}
          />
          <TextField
            label="Tiền cọc khi tham gia"
            name="deposit"
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            defaultValue={values.deposit}
            hint="Phần phí chuyển ngay khi tham gia; chỗ được giữ 30 phút để chuyển. Để 0 nếu chỉ thu phí trước giờ chơi."
            error={errors.deposit}
          />
        </div>
        <TextField
          label="Tài khoản nhận tiền"
          name="paymentRecipient"
          maxLength={RECIPIENT_MAX}
          autoComplete="off"
          defaultValue={values.paymentRecipient}
          hint="Ngân hàng, số tài khoản và tên chủ tài khoản. Chỉ người đã tham gia kèo thấy."
          error={errors.paymentRecipient}
        />
        <TextAreaField
          label="Hướng dẫn chuyển khoản"
          name="paymentInstructions"
          rows={3}
          maxLength={INSTRUCTIONS_MAX}
          defaultValue={values.paymentInstructions}
          hint="Nội dung chuyển khoản cần ghi, và bạn xác nhận tiền vào lúc nào."
          error={errors.paymentInstructions}
        />
        <p className="text-sm leading-relaxed text-pretty text-ink-muted">
          Người chơi chuyển khoản thẳng cho bạn, ngoài Badminton Hub. Bạn xác nhận từng khoản nhận được; sau khi đăng, phí và cọc không đổi được.
        </p>
      </Group>

      <Group title="Luật kèo">
        <TextAreaField
          label="Luật kèo"
          name="rules"
          defaultValue={values.rules}
          maxLength={TEXT_MAX}
          hint="Giờ có mặt, cách xoay cặp, cầu ai mang, chia tiền sân thế nào."
          error={errors.rules}
        />
      </Group>

      <div className="space-y-3 border-t-2 border-ink pt-5">
        <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
          Lưu nháp chưa đăng kèo: bạn xem lại kèo như người chơi sẽ thấy, rồi mới đăng.
        </p>
        <Button type="submit" disabled={pending} className="max-sm:w-full sm:min-w-48">
          {pending ? "Đang lưu…" : "Lưu nháp"}
        </Button>
      </div>
    </form>
  );
}

/** A published match keeps its time, place and rules: players joined for those. Only description and capacity change. */
export function PublishedForm({
  matchId,
  description,
  capacity,
  occupied,
}: {
  matchId: string;
  description: string;
  capacity: number;
  occupied: number;
}) {
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    updatePublished,
    (data) => readPublishedUpdate(data, occupied).errors,
  );
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate aria-label="Thông tin kèo" className="max-w-[40rem] space-y-6">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="key" value={key} />
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
        Kèo đã đăng chỉ sửa được mô tả và số chỗ. Muốn đổi giờ, sân hay trình độ, hãy hủy kèo này rồi tạo kèo mới để người chơi được báo.
      </p>
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <TextAreaField label="Mô tả" name="description" defaultValue={description} maxLength={TEXT_MAX} error={errors.description} />
      <div className="sm:max-w-[16rem]">
        <TextField
          label="Số người tối đa"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={Math.max(CAPACITY_MIN, occupied)}
          max={CAPACITY_MAX}
          defaultValue={String(capacity)}
          hint={`Đang có ${occupied} người giữ chỗ, tính cả bạn nếu bạn chơi.`}
          error={errors.capacity}
        />
      </div>
      <Button type="submit" disabled={pending} className="max-sm:w-full sm:min-w-48">
        {pending ? "Đang lưu…" : "Lưu thay đổi"}
      </Button>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-5">
      <h2 id={id} className="font-display text-[1.5rem] leading-none font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

function FieldProblem({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-sm font-medium text-destructive">
      <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

/** A checkbox tile like the choice tiles: the whole tile is the tap target, the note is read after the name. */
function Check({
  name,
  label,
  defaultChecked,
  error,
  children,
}: {
  name: string;
  label: string;
  defaultChecked: boolean;
  error?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label
        className={cn(
          "flex cursor-pointer items-start gap-3 border bg-card px-3.5 py-3 text-ink transition-colors",
          error ? "border-2 border-destructive" : "border-input hover:border-ink-muted has-[:checked]:border-court",
        )}
      >
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-labelledby={`${id}-label`}
          aria-describedby={[`${id}-note`, error && `${id}-error`].filter(Boolean).join(" ")}
          className="mt-0.5 size-5 shrink-0 accent-court"
        />
        <span className="min-w-0">
          <span id={`${id}-label`} className="block leading-snug font-semibold">
            {label}
          </span>
          <span id={`${id}-note`} className="mt-0.5 block text-sm leading-snug text-ink-muted">
            {children}
          </span>
        </span>
      </label>
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
