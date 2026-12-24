"use client";

import { ArrowLeft, CircleCheck, Info, Pause, Play, Target, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from "react";
import { NotFoundPanel } from "@/components/app/not-found-panel";
import { PageTitle } from "@/components/app/page-title";
import { TextField } from "@/components/form/fields";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { Button } from "@/components/ui/button";
import { clock, positionAt, SHORT_CLIP, slotPlace, unpackTracks, type Analysis } from "@/lib/analysis/analysis";
import { distance, playerCount, type Point } from "@/lib/analysis/court";
import { insightsFor, type Insight } from "@/lib/analysis/insights";
import { flightShare, shotAt, unpackShots, type Shot } from "@/lib/analysis/shuttle";
import { analysisStats, type PlayerStats } from "@/lib/analysis/stats";
import { deleteAnalysis, getAnalysis, saveAnalysis } from "@/lib/analysis/store";
import { cn } from "@/lib/utils";
import { CourtSim, type Flight } from "./court-sim";
import { FORMAT_LABEL, madeOn } from "./labels";

/** Seconds of path drawn behind the chosen player. */
const TRAIL_SECONDS = 3;
/** The court shows the latest shot and the one before it: more, and the lines hide the players. */
const FLIGHTS_SHOWN = 2;
const NAME_LIMIT = 30;
/** A player's shots are listed this many at a time. */
const SHOTS_SHOWN = 12;

/** A shot with its two ends on the court: where the hitter stood at the hit, where the receiver stood on arrival. */
type DrawnShot = { shot: Shot; flight: Flight };

const TONES: Record<Insight["tone"], { heading: string; icon: typeof Info; colour: string }> = {
  improve: { heading: "Nên thử", icon: Target, colour: "text-ink" },
  good: { heading: "Điểm tốt", icon: CircleCheck, colour: "text-court" },
  note: { heading: "Lưu ý", icon: Info, colour: "text-ink-muted" },
};

// Made once: the court is drawn again many times a second while it plays, and so is everything that shows a number.
const NUMBERS = [0, 1].map((digits) => new Intl.NumberFormat("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const number = (value: number, digits: 0 | 1 = 0) => NUMBERS[digits].format(value);
const percent = (share: number) => `${Math.round(share * 100)}%`;

function rowsFor(stats: PlayerStats, shots: number | null): [string, string][] {
  return [
    ...(shots === null ? [] : [["Cú đánh nhận ra được", number(shots)] as [string, string]]),
    ["Quãng đường di chuyển", `${number(stats.distance)} m`],
    ["Tốc độ khi di chuyển", `${number(stats.movingSpeed, 1)} m/giây`],
    ["Tốc độ cao nhất", `${number(stats.topSpeed, 1)} m/giây`],
    ["Sát lưới · Giữa sân · Cuối sân", `${percent(stats.depth.front)} · ${percent(stats.depth.middle)} · ${percent(stats.depth.back)}`],
    ["Bên trái · Bên phải của sân mô phỏng", `${percent(stats.lateral.left)} · ${percent(stats.lateral.right)}`],
    ["Diện tích nửa sân đã tới", percent(stats.coverage)],
    ["Nhìn thấy trong video", percent(stats.seen)],
  ];
}

/** The numbered floor tile that stands for a player, as on the court drawing. */
function Tile({ slot, chosen }: { slot: number; chosen: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center border-2 font-display text-xl leading-none font-bold tabular-nums",
        chosen ? "border-court bg-card text-ink" : "border-court-deep bg-court-deep text-court-ink",
      )}
    >
      {slot + 1}
    </span>
  );
}

export function AnalysisViewer({ owner, id }: { owner: string; id: string }) {
  const router = useRouter();
  const [analysis, setAnalysis] = useState<Analysis | null | undefined>(undefined);
  /** The browser's store could not be read or written: said in words, never shown as "not found". */
  const [storeFailed, setStoreFailed] = useState<"open" | "rename" | "delete" | null>(null);
  const [selected, setSelected] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [renamed, setRenamed] = useState(false);
  const [shotsShown, setShotsShown] = useState(SHOTS_SHOWN);
  const detail = useRef<HTMLElement>(null);
  const court = useRef<HTMLElement>(null);

  useEffect(() => {
    let current = true;
    getAnalysis(owner, id).then(
      (found) => current && setAnalysis(found),
      () => current && setStoreFailed("open"),
    );
    return () => {
      current = false;
    };
  }, [owner, id]);

  const derived = useMemo(() => {
    if (!analysis) return null;
    const tracks = unpackTracks(analysis);
    const stats = analysisStats(tracks, analysis.format, analysis.interval);
    // A shot is drawn between two players, so one whose hitter or receiver was never found cannot be shown.
    const shots: DrawnShot[] | null =
      unpackShots(analysis.shots, playerCount(analysis.format))?.flatMap((shot) => {
        const from = positionAt(tracks[shot.from], shot.start, analysis.interval);
        const to = positionAt(tracks[shot.to], shot.end, analysis.interval);
        return from && to ? [{ shot, flight: { from, to } }] : [];
      }) ?? null;
    return { tracks, stats, shots, hits: shots?.map((drawn) => drawn.shot) ?? [] };
  }, [analysis]);
  const ownShots = useMemo(() => derived?.shots?.filter((drawn) => drawn.shot.from === selected) ?? [], [derived, selected]);

  const duration = analysis?.duration ?? 0;
  // Playback stops by itself at the end of the clip: "playing" there only means "was not paused".
  const running = playing && time < duration;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A tab left in the background gets no frames: on return, carry on from where it stopped.
      const elapsed = Math.min((now - last) / 1000, 0.25);
      last = now;
      setTime((value) => Math.min(value + elapsed, duration));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, duration]);

  if (storeFailed === "open") {
    return (
      <FormAlert>
        Trình duyệt không mở được nơi lưu kết quả phân tích. Thử tải lại trang; nếu đang ở chế độ ẩn danh thì mở bằng cửa sổ thường.
      </FormAlert>
    );
  }
  if (analysis === undefined) return <p className="text-[0.9375rem] text-ink-muted">Đang mở phân tích…</p>;
  if (analysis === null || !derived) {
    return (
      <NotFoundPanel title="Không tìm thấy phân tích này" href="/profile/analysis" action="Xem các video đã phân tích">
        Kết quả phân tích chỉ lưu trong trình duyệt đã tạo ra nó. Nếu bạn đổi máy, đổi trình duyệt hoặc đã xóa dữ liệu duyệt web thì kết quả
        không còn.
      </NotFoundPanel>
    );
  }

  const { tracks, stats, shots, hits } = derived;
  const positions = tracks.map((track) => positionAt(track, time, analysis.interval));
  const chosen = stats.players[selected];
  const trail: Point[] = [];
  for (let t = Math.max(0, time - TRAIL_SECONDS); t <= time; t += analysis.interval) {
    const point = positionAt(tracks[selected], t, analysis.interval);
    if (point) trail.push(point);
  }
  const insights = insightsFor(selected, stats, analysis.format);

  // On the court: the latest shots of the last seconds, and the shuttle while the newest of them is in the air.
  const flights: Flight[] = [];
  let shuttle: (Flight & { share: number }) | null = null;
  if (shots) {
    const latest = shotAt(hits, time);
    for (let k = latest; k >= 0 && flights.length < FLIGHTS_SHOWN && time - shots[k].shot.start <= TRAIL_SECONDS; k -= 1) {
      flights.unshift(shots[k].flight);
    }
    if (latest >= 0 && time <= shots[latest].shot.end) shuttle = { ...shots[latest].flight, share: flightShare(shots[latest].shot, time) };
  }

  function choose(slot: number) {
    setSelected(slot);
    setRenamed(false);
    setShotsShown(SHOTS_SHOWN);
  }

  /** Stops on a shot a little after the hit, so the shuttle is seen on its way and not on top of the hitter. */
  function showShot(shot: Shot) {
    setPlaying(false);
    setTime(shot.start + (shot.end - shot.start) * 0.3);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    court.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }

  function togglePlay() {
    if (running) {
      setPlaying(false);
      return;
    }
    if (time >= duration) setTime(0);
    setPlaying(true);
  }

  async function rename(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!analysis) return;
    const typed = String(new FormData(event.currentTarget).get("name") ?? "")
      .trim()
      .slice(0, NAME_LIMIT);
    const names = analysis.names.map((name, slot) => (slot === selected ? typed || `Người ${slot + 1}` : name));
    const next = { ...analysis, names };
    try {
      await saveAnalysis(next);
    } catch {
      setStoreFailed("rename");
      return;
    }
    setStoreFailed(null);
    setAnalysis(next);
    setRenamed(true);
  }

  async function remove() {
    try {
      await deleteAnalysis(owner, id);
    } catch {
      setStoreFailed("delete");
      return;
    }
    router.push("/profile/analysis");
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <TextLink href="/profile/analysis">
          <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
          Các video đã phân tích
        </TextLink>
        <PageTitle className="[overflow-wrap:anywhere]">{analysis.title}</PageTitle>
        <p className="text-[0.9375rem] text-ink-muted">
          {FORMAT_LABEL[analysis.format]} · đã đọc {clock(analysis.duration)} · phân tích ngày {madeOn(analysis.createdAt)}
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
        <section ref={court} aria-labelledby="court-heading" className="scroll-mt-4 space-y-4 lg:sticky lg:top-6">
          <h2 id="court-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
            Sân mô phỏng
          </h2>
          <CourtSim
            positions={positions}
            selected={selected}
            onSelect={choose}
            heat={chosen.heat}
            trail={trail}
            flights={flights}
            shuttle={shuttle}
            className="mx-auto max-h-[70svh] w-auto max-w-full lg:mx-0"
          />
          <p className="text-sm leading-relaxed text-ink-muted">
            Máy quay ở phía dưới hình. Ô sáng là nơi {analysis.names[selected]} đứng nhiều; đường chấm trắng là {TRAIL_SECONDS} giây vừa
            qua.
            {shots && shots.length > 0 && " Đường chấm vàng là cú đánh vừa nhận ra được, nối người đánh với người nhận."}
          </p>
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={togglePlay} className="w-28">
              {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {running ? "Dừng" : "Phát"}
            </Button>
            <input
              type="range"
              min={0}
              max={duration}
              step={analysis.interval}
              value={time}
              onChange={(event) => {
                setPlaying(false);
                setTime(Number(event.target.value));
              }}
              aria-label="Thời điểm trong video"
              aria-valuetext={`${clock(time)} trên ${clock(duration)}`}
              className="h-11 min-w-0 flex-1 accent-court"
            />
            <span className="shrink-0 font-display text-xl font-bold tabular-nums text-ink">
              {clock(time)}
              <span className="text-ink-muted"> / {clock(duration)}</span>
            </span>
          </div>
        </section>

        <div className="space-y-8">
          <section aria-labelledby="players-heading" className="space-y-3">
            <h2 id="players-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
              Thông số từng người
            </h2>
            <p className="text-[0.9375rem] text-ink-muted">Chọn một người để xem số đo và nhận xét của người đó.</p>
            <ul className="border border-border bg-card">
              {stats.players.map((player, slot) => (
                <li key={slot} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    aria-pressed={slot === selected}
                    aria-controls="player-detail"
                    onClick={() => {
                      choose(slot);
                      detail.current?.focus();
                    }}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-floor sm:px-5",
                      slot === selected && "outline-2 -outline-offset-2 outline-court",
                    )}
                  >
                    <Tile slot={slot} chosen={slot === selected} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold [overflow-wrap:anywhere] text-ink">{analysis.names[slot]}</span>
                      <span className="block text-sm text-ink-muted">{slotPlace(slot, analysis.format)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-2xl leading-none font-bold tabular-nums text-ink">
                        {number(player.distance)} m
                      </span>
                      <span className="block text-sm text-ink-muted">đã di chuyển</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section id="player-detail" ref={detail} tabIndex={-1} aria-labelledby="detail-heading" className="space-y-5">
            <div className="flex items-center gap-3">
              <Tile slot={selected} chosen />
              <h2 id="detail-heading" className="font-display text-[1.875rem] leading-none font-bold [overflow-wrap:anywhere] text-ink">
                {analysis.names[selected]}
              </h2>
            </div>
            <dl className="border border-border bg-card">
              {rowsFor(chosen, shots && ownShots.length).map(([term, value]) => (
                <div
                  key={term}
                  className="grid gap-1 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4 sm:px-5"
                >
                  <dt className="text-[0.9375rem] text-ink-muted">{term}</dt>
                  <dd className="text-[0.9375rem] font-semibold tabular-nums text-ink sm:text-right">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-3">
              <h3 className="font-display text-2xl leading-none font-bold text-ink">Nhận xét</h3>
              {analysis.duration < SHORT_CLIP && (
                <p data-testid="short-clip-note" className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink">
                  Video này chỉ dài {clock(analysis.duration)} nên các nhận xét dưới đây chưa đủ căn cứ. Hãy phân tích một đoạn dài từ một
                  phút trở lên để có nhận xét đáng tin hơn.
                </p>
              )}
              <ul className="border border-border bg-card">
                {insights.map((insight) => {
                  const tone = TONES[insight.tone];
                  return (
                    <li key={insight.title} className="flex gap-3 border-b border-border px-4 py-4 last:border-b-0 sm:px-5">
                      <tone.icon className={cn("mt-0.5 size-5 shrink-0", tone.colour)} aria-hidden="true" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-ink-muted">{tone.heading}</p>
                        <p className="font-semibold text-ink">{insight.title}</p>
                        <p className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink">{insight.body}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="max-w-[60ch] text-sm leading-relaxed text-ink-muted">
                Nhận xét chỉ dựa trên vị trí đứng và di chuyển, chưa dùng tới cú đánh hay điểm số. Vị trí ở nửa sân xa máy quay kém chính
                xác hơn nửa sân gần.
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-2xl leading-none font-bold text-ink">Đường cầu</h3>
              {shots === null && (
                <p data-testid="shots-unread" className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink">
                  Phân tích này chưa có đường cầu. Có thể nó được tạo trước khi có phần này, trình duyệt lúc đó không đọc được từng khung
                  hình, hoặc lượt dò đường cầu bị gián đoạn. Thử phân tích lại video; nếu vẫn chưa có thì trình duyệt này chưa dò được đường
                  cầu.
                </p>
              )}
              {shots !== null && ownShots.length === 0 && (
                <p data-testid="shots-none" className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-ink">
                  {shots.length === 0
                    ? "Không nhận ra được cú đánh nào trong video này."
                    : `Chưa nhận ra được cú đánh nào của ${analysis.names[selected]}.`}
                </p>
              )}
              {ownShots.length > 0 && (
                <>
                  <p className="text-[0.9375rem] text-ink-muted">Chọn một cú để xem nó trên sân mô phỏng.</p>
                  <ol className="border border-border bg-card" data-testid="shot-list">
                    {ownShots.slice(0, shotsShown).map(({ shot, flight }) => (
                      <li key={shot.start} className="border-b border-border last:border-b-0">
                        <button
                          type="button"
                          onClick={() => showShot(shot)}
                          className="flex min-h-12 w-full items-center gap-4 px-4 py-2.5 text-left transition-colors hover:bg-floor sm:px-5"
                        >
                          <span className="w-12 shrink-0 font-display text-xl leading-none font-bold tabular-nums text-ink">
                            {clock(shot.start)}
                          </span>
                          {/* On a narrow screen the distance goes under the name: side by side, a long name has no room. */}
                          <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                            <span className="block text-[0.9375rem] [overflow-wrap:anywhere] text-ink">tới {analysis.names[shot.to]}</span>
                            <span className="block text-sm tabular-nums text-ink-muted sm:shrink-0">
                              hai người cách nhau {number(distance(flight.from, flight.to), 1)} m
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                  {ownShots.length > shotsShown && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setShotsShown(shotsShown + SHOTS_SHOWN)}>
                      Xem thêm {Math.min(SHOTS_SHOWN, ownShots.length - shotsShown)} cú
                    </Button>
                  )}
                </>
              )}
              {shots !== null && (
                <p className="max-w-[60ch] text-sm leading-relaxed text-ink-muted">
                  Đường cầu là ước lượng. Máy chỉ ghi một cú khi thấy rõ quả cầu rời người đánh và tới người nhận bên kia lưới, nên thường
                  thiếu hơn một nửa số cú: cú bị người che, bay khỏi khung hình hoặc đánh nhanh sát lưới thì hầu như không ghi được. Đường
                  vẽ nối vị trí hai người, không cho biết cầu bay cao hay thấp.
                </p>
              )}
            </div>

            <form key={selected} onSubmit={rename} className="space-y-3 border-t border-border pt-5">
              <TextField
                label="Tên người này trong video"
                name="name"
                defaultValue={analysis.names[selected]}
                maxLength={NAME_LIMIT}
                autoComplete="off"
                hint="Chỉ lưu trong trình duyệt này."
              />
              <Button type="submit" variant="outline" size="sm">
                Lưu tên
              </Button>
              {renamed && <FormStatus>Đã lưu tên.</FormStatus>}
              {storeFailed === "rename" && <FormAlert>Trình duyệt không lưu được tên mới. Thử lại.</FormAlert>}
            </form>
          </section>

          <section aria-labelledby="delete-heading" className="space-y-3 border-t border-border pt-6">
            <h2 id="delete-heading" className="font-display text-2xl leading-none font-bold text-ink">
              Xóa phân tích
            </h2>
            {confirming ? (
              <div className="space-y-3">
                <p className="text-[0.9375rem] text-ink">Xóa kết quả phân tích này khỏi trình duyệt? Không khôi phục được.</p>
                {storeFailed === "delete" && <FormAlert>Trình duyệt không xóa được kết quả này. Thử lại.</FormAlert>}
                <div className="flex flex-wrap gap-3">
                  <Button type="button" variant="court" size="sm" onClick={remove}>
                    <Trash2 aria-hidden="true" />
                    Xóa hẳn
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(false)}>
                    Giữ lại
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
                <Trash2 aria-hidden="true" />
                Xóa phân tích này
              </Button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
