"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type SubmitEvent } from "react";
import { FULL_COURT } from "@/components/landing/court-lines";
import { ChoiceGroup } from "@/components/form/choices";
import { FormAlert } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { clock, defaultNames, MAX_DURATION, MIN_DURATION, packTracks, type Analysis } from "@/lib/analysis/analysis";
import { COURT_CORNERS, COURT_WIDTH, NET_Y, type Format, type Quad } from "@/lib/analysis/court";
import { DetectorUnavailableError, loadDetector, type Detector } from "@/lib/analysis/detector";
import { homography, isUsableQuad, project } from "@/lib/analysis/homography";
import { canReadShots, readClip, readShots, type Progress } from "@/lib/analysis/pipeline";
import { packShots, type Shot } from "@/lib/analysis/shuttle";
import { saveAnalysis } from "@/lib/analysis/store";
import { cn } from "@/lib/utils";

/*
 * A new analysis in three steps on one page: choose the clip, mark the court's four corners on a
 * frame, then wait while the clip is read. The video element is the same one from the second step
 * to the end, and the file never leaves it.
 */

type Step = "pick" | "mark" | "read";
type FrameSize = { width: number; height: number; duration: number };

const STEPS: Record<Step, { number: number; title: string }> = {
  pick: { number: 1, title: "Chọn video" },
  mark: { number: 2, title: "Đánh dấu bốn góc sân" },
  read: { number: 3, title: "Đang phân tích" },
};

const FORMATS = [
  { value: "DOUBLES" as const, label: "Đánh đôi", description: "Bốn người, hai người mỗi bên lưới." },
  { value: "SINGLES" as const, label: "Đánh đơn", description: "Hai người, mỗi người một bên lưới." },
];

/** Where the corner handles start, as shares of the frame: a court filmed from behind the baseline. */
const START_CORNERS: Quad = [
  { x: 0.14, y: 0.9 },
  { x: 0.86, y: 0.9 },
  { x: 0.63, y: 0.32 },
  { x: 0.37, y: 0.32 },
];
const CORNERS = [
  { tag: "Gần · trái", label: "Góc sân gần máy quay, bên trái", below: true },
  { tag: "Gần · phải", label: "Góc sân gần máy quay, bên phải", below: true },
  { tag: "Xa · phải", label: "Góc sân xa máy quay, bên phải", below: false },
  { tag: "Xa · trái", label: "Góc sân xa máy quay, bên trái", below: false },
];

const VIDEO_FILE = /\.(mp4|m4v|mov|webm|mkv)$/i;

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function NewAnalysis({ owner }: { owner: string }) {
  const router = useRouter();
  const fileId = useId();
  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<Format>("DOUBLES");
  const [frame, setFrame] = useState<FrameSize | null>(null);
  const [corners, setCorners] = useState<Quad>(START_CORNERS);
  const [markTime, setMarkTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"model" | "reading" | "shots" | "saving">("model");
  /** Shots need a second pass over the clip, in browsers that hand over played frames. */
  const [passes, setPasses] = useState<1 | 2>(1);
  const [progress, setProgress] = useState<Progress | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const running = useRef<AbortController | null>(null);
  const shown = useRef<{ step: Step; error: string | null }>({ step: "pick", error: null });

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => () => running.current?.abort(), []);

  // Each step's heading takes focus, so keyboard and screen-reader users land on the new step.
  useEffect(() => {
    if (shown.current.step === step && shown.current.error === error) return;
    shown.current = { step, error };
    if (error) alert.current?.focus();
    else heading.current?.focus();
  }, [step, error]);

  function backToPick(message: string | null) {
    running.current?.abort();
    setUrl(null);
    setFile(null);
    setChosenName(null);
    setFrame(null);
    setCorners(START_CORNERS);
    setError(message);
    setStep("pick");
  }

  function pick(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const chosen = data.get("video");
    if (!(chosen instanceof File) || chosen.size === 0) {
      setError("Chọn một video trước khi tiếp tục.");
      return;
    }
    if (!chosen.type.startsWith("video/") && !VIDEO_FILE.test(chosen.name)) {
      setError("Tệp này không phải video. Chọn một tệp MP4, MOV hoặc WebM.");
      return;
    }
    setError(null);
    setFormat(data.get("format") === "SINGLES" ? "SINGLES" : "DOUBLES");
    setFile(chosen);
    setUrl(URL.createObjectURL(chosen));
    setStep("mark");
  }

  function opened() {
    const element = video.current;
    if (!element) return;
    if (!Number.isFinite(element.duration) || element.videoWidth === 0) {
      backToPick("Trình duyệt này không đọc được video đó. Thử một tệp MP4 (H.264) hoặc WebM.");
      return;
    }
    if (element.duration < MIN_DURATION) {
      backToPick(`Video ngắn hơn ${MIN_DURATION} giây nên không đủ để phân tích. Chọn một đoạn dài hơn.`);
      return;
    }
    setFrame({ width: element.videoWidth, height: element.videoHeight, duration: element.duration });
    const at = Math.min(element.duration / 2, 5);
    setMarkTime(at);
    element.currentTime = at;
  }

  function place(index: number, x: number, y: number) {
    setCorners((current) => current.map((corner, k) => (k === index ? { x: clamp(x), y: clamp(y) } : corner)) as Quad);
  }

  function dragTo(index: number, event: PointerEvent<HTMLButtonElement>) {
    const box = stage.current?.getBoundingClientRect();
    if (!box || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    place(index, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }

  function nudge(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    // A fine step for lining a corner up exactly; Shift moves ten times as far.
    const size = event.shiftKey ? 0.02 : 0.002;
    place(index, corners[index].x + move[0] * size, corners[index].y + move[1] * size);
  }

  /** Back to marking, on the frame the slider shows: reading leaves the video wherever it stopped. */
  function backToMark(message: string | null) {
    if (video.current) video.current.currentTime = markTime;
    setError(message);
    setStep("mark");
  }

  async function start() {
    const element = video.current;
    if (!element || !frame || !file) return;
    const inPixels = corners.map((corner) => ({ x: corner.x * frame.width, y: corner.y * frame.height })) as Quad;
    if (!isUsableQuad(inPixels)) {
      setError("Bốn điểm đang chéo nhau, đổi chỗ cho nhau hoặc quá sát nhau. Kéo từng điểm về đúng góc sân ghi trên nhãn của nó.");
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setError(null);
    setProgress(null);
    setPhase("model");
    setPasses(canReadShots() ? 2 : 1);
    setStep("read");
    let detector: Detector | null = null;
    try {
      detector = await loadDetector();
      controller.signal.throwIfAborted();
      setPhase("reading");
      const reading = await readClip(element, detector, { format, corners: inPixels, signal: controller.signal, onProgress: setProgress });
      controller.signal.throwIfAborted();
      if (reading.tracks.every((track) => track.seen === 0)) {
        backToMark("Không tìm thấy người chơi nào trong sân đã đánh dấu. Kiểm tra lại bốn góc sân rồi thử lại.");
        return;
      }
      let shots: Shot[] | null = null;
      if (canReadShots()) {
        setProgress({ done: 0, total: reading.duration, boxes: [], positions: [] });
        setPhase("shots");
        try {
          shots = await readShots(element, {
            format,
            people: reading.people,
            signal: controller.signal,
            onProgress: (done, total) => setProgress({ done, total, boxes: [], positions: [] }),
          });
        } catch (problem) {
          controller.signal.throwIfAborted();
          // The players are already read: keep them, and let the result say that shots were not.
          console.error("Reading the shots failed", problem);
        }
        controller.signal.throwIfAborted();
      }
      setPhase("saving");
      const analysis: Analysis = {
        id: newId(),
        owner,
        createdAt: new Date().toISOString(),
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Video",
        format,
        duration: reading.duration,
        interval: reading.interval,
        corners,
        names: defaultNames(format),
        ...packTracks(reading.tracks),
        ...(shots && { shots: packShots(shots) }),
      };
      try {
        await saveAnalysis(analysis);
      } catch (problem) {
        console.error("Saving the analysis failed", problem);
        backToMark(
          "Đã đọc xong video nhưng trình duyệt không lưu được kết quả. Kiểm tra dung lượng trống, hoặc thử ngoài chế độ ẩn danh, rồi phân tích lại.",
        );
        return;
      }
      if (controller.signal.aborted) return;
      router.push(`/profile/analysis/${analysis.id}`);
    } catch (problem) {
      if (controller.signal.aborted) return;
      console.error("Video analysis failed", problem);
      backToMark(
        problem instanceof DetectorUnavailableError
          ? "Chưa tải được bộ nhận diện người chơi nên chưa phân tích được. Kiểm tra kết nối mạng rồi thử lại."
          : "Không đọc được video tới hết. Thử lại, hoặc chọn một video khác.",
      );
    } finally {
      await detector?.release().catch(() => {});
    }
  }

  function stop() {
    running.current?.abort();
    backToMark(null);
  }

  const toFrame = frame
    ? homography(COURT_CORNERS, corners.map((corner) => ({ x: corner.x * frame.width, y: corner.y * frame.height })) as Quad)
    : null;
  // Court lines are kept in centimetres along the court's length first; the net is added to them.
  const lines = toFrame
    ? [...FULL_COURT, [NET_Y * 100, 0, NET_Y * 100, COURT_WIDTH * 100] as const].map(([along1, across1, along2, across2]) => ({
        from: project(toFrame, { x: across1 / 100, y: along1 / 100 }),
        to: project(toFrame, { x: across2 / 100, y: along2 / 100 }),
      }))
    : [];
  const { number, title } = STEPS[step];

  return (
    <div className="max-w-[56rem] space-y-6">
      <div className="space-y-2">
        <p className="text-[0.9375rem] font-semibold text-ink">
          Bước {number} trên 3: {title}
        </p>
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span key={n} className={cn("h-[3px]", n <= number ? "bg-court" : "bg-border")} />
          ))}
        </div>
      </div>
      <h2 ref={heading} tabIndex={-1} className="font-display text-[1.875rem] leading-none font-bold text-ink">
        {title}
      </h2>
      {error && <FormAlert ref={alert}>{error}</FormAlert>}

      {step === "pick" && (
        <form onSubmit={pick} noValidate className="space-y-6">
          <div className="max-w-[40rem] space-y-3 text-[0.9375rem] leading-relaxed text-ink">
            <p>Để đọc được vị trí từng người, video cần:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>quay bằng máy đặt cố định phía sau một đầu sân, cao quá đầu người thì càng tốt;</li>
              <li>thấy trọn cả sân, đủ bốn góc;</li>
              <li>
                dài từ vài chục giây tới {MAX_DURATION / 60} phút (video dài hơn chỉ được đọc {MAX_DURATION / 60} phút đầu).
              </li>
            </ul>
          </div>
          <ChoiceGroup legend="Trận trong video là" name="format" type="radio" options={FORMATS} defaultValue={format} columns={2} />
          <div className="space-y-2">
            <Label htmlFor={fileId}>Video quay trận</Label>
            {/* The browser's own file button is worded in the browser's language; this one is always Vietnamese. */}
            <div className="flex max-w-[40rem] flex-wrap items-center gap-x-4 gap-y-2">
              <input
                id={fileId}
                name="video"
                type="file"
                accept="video/*,.mp4,.mov,.webm,.m4v,.mkv"
                aria-describedby={`${fileId}-hint`}
                onChange={(event) => setChosenName(event.target.files?.[0]?.name ?? null)}
                className="peer sr-only"
              />
              <label
                htmlFor={fileId}
                className="inline-flex h-12 cursor-pointer items-center border-2 border-ink px-4 font-display text-lg font-bold text-ink peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-(--focus) hover:bg-ink/6"
              >
                Chọn tệp video
              </label>
              <span data-testid="chosen-file" className="min-w-0 text-[0.9375rem] break-words text-ink">
                {chosenName ?? "Chưa chọn tệp nào"}
              </span>
            </div>
            <p id={`${fileId}-hint`} className="max-w-[40rem] text-sm text-ink-muted">
              Video được đọc ngay trên máy này và không được tải lên máy chủ.
            </p>
          </div>
          <Button type="submit">Tiếp tục</Button>
        </form>
      )}

      {step !== "pick" && url && (
        <div className="space-y-5">
          {step === "mark" && (
            <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink">
              Kéo bốn điểm vàng vào bốn góc ngoài cùng của sân (đường biên đôi), đúng theo nhãn của từng điểm. Khi các vạch trắng nằm trùng
              lên vạch sân thật trong video là đạt. Có thể dùng phím mũi tên để chỉnh từng chút.
            </p>
          )}
          {step === "read" && (
            <div className="max-w-[40rem] space-y-3">
              <p role="status" className="text-[0.9375rem] leading-relaxed text-ink">
                {phase === "model" && "Đang tải bộ nhận diện người chơi (khoảng 35 MB, lần sau sẽ nhanh hơn)…"}
                {phase === "reading" &&
                  `${passes === 2 ? "Lượt 1 trên 2: tìm người chơi" : "Đang đọc video"}. Giữ trang này mở và đang hiện trên màn hình cho tới khi xong. Mỗi khung trắng là một người đã được nhận ra.`}
                {phase === "shots" &&
                  "Lượt 2 trên 2: dò đường cầu. Video được phát lại một lượt từ đầu, không có tiếng. Vẫn giữ trang này mở và đang hiện trên màn hình."}
                {phase === "saving" && "Đang lưu kết quả…"}
              </p>
              <progress
                aria-label={phase === "shots" ? "Tiến độ dò đường cầu" : "Tiến độ đọc video"}
                max={progress?.total ?? 1}
                value={progress?.done ?? 0}
                className="block h-3 w-full appearance-none bg-border accent-court [&::-moz-progress-bar]:bg-court [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-court"
              />
              <p className="font-display text-xl font-bold tabular-nums text-ink">
                {clock(progress?.done ?? 0)}
                <span className="text-ink-muted"> / {clock(progress?.total ?? Math.min(frame?.duration ?? 0, MAX_DURATION))}</span>
              </p>
            </div>
          )}

          <div
            ref={stage}
            className="relative touch-none bg-ink select-none"
            style={{
              aspectRatio: frame ? `${frame.width} / ${frame.height}` : "16 / 9",
              width: frame ? `min(100%, ${(75 * frame.width) / frame.height}svh)` : "100%",
            }}
          >
            <video
              ref={video}
              src={url}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={opened}
              onError={() => backToPick("Trình duyệt này không đọc được video đó. Thử một tệp MP4 (H.264) hoặc WebM.")}
              className="block size-full"
            />
            {frame && (
              <svg
                viewBox={`0 0 ${frame.width} ${frame.height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
                className="pointer-events-none absolute inset-0 size-full"
              >
                {step === "mark" &&
                  // Ink under white: the lines must show on a pale floor and on a dark one.
                  [
                    { stroke: "var(--ink)", width: 5 },
                    { stroke: "var(--line)", width: 2 },
                  ].map((pass) =>
                    lines.map((line, index) => (
                      <line
                        key={`${pass.stroke}-${index}`}
                        x1={line.from.x}
                        y1={line.from.y}
                        x2={line.to.x}
                        y2={line.to.y}
                        stroke={pass.stroke}
                        strokeWidth={pass.width}
                        vectorEffect="non-scaling-stroke"
                      />
                    )),
                  )}
                {step === "read" &&
                  progress?.boxes.map((box, index) => (
                    <rect
                      key={index}
                      x={box.x}
                      y={box.y}
                      width={box.width}
                      height={box.height}
                      fill="none"
                      stroke="var(--line)"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
              </svg>
            )}
            {frame &&
              step === "mark" &&
              CORNERS.map((corner, index) => (
                <button
                  key={corner.tag}
                  type="button"
                  aria-label={`${corner.label}. Dùng phím mũi tên để di chuyển.`}
                  onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                  onPointerMove={(event) => dragTo(index, event)}
                  onKeyDown={(event) => nudge(index, event)}
                  className="absolute flex size-11 -translate-1/2 cursor-grab items-center justify-center [--focus:var(--shuttle)] active:cursor-grabbing"
                  style={{ left: `${corners[index].x * 100}%`, top: `${corners[index].y * 100}%` }}
                >
                  <span className="size-4 border-2 border-ink bg-shuttle" />
                  <span
                    className={cn(
                      "pointer-events-none absolute left-1/2 -translate-x-1/2 bg-card px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ink",
                      corner.below ? "top-full -mt-2" : "bottom-full -mb-2",
                    )}
                  >
                    {corner.tag}
                  </span>
                </button>
              ))}
          </div>

          {step === "mark" && !frame && <p className="text-[0.9375rem] text-ink-muted">Đang mở video…</p>}
          {step === "mark" && frame && (
            <>
              <div className="max-w-[40rem] space-y-2">
                <Label htmlFor={`${fileId}-time`}>Khung hình đang xem</Label>
                <div className="flex items-center gap-3">
                  <input
                    id={`${fileId}-time`}
                    type="range"
                    min={0}
                    max={frame.duration}
                    step={0.1}
                    value={markTime}
                    onChange={(event) => {
                      const at = Number(event.target.value);
                      setMarkTime(at);
                      if (video.current) video.current.currentTime = at;
                    }}
                    aria-valuetext={`${clock(markTime)} trên ${clock(frame.duration)}`}
                    aria-describedby={`${fileId}-time-hint`}
                    className="h-11 min-w-0 flex-1 accent-court"
                  />
                  <span className="shrink-0 font-display text-xl font-bold tabular-nums text-ink">{clock(markTime)}</span>
                </div>
                <p id={`${fileId}-time-hint`} className="text-sm text-ink-muted">
                  Chọn một lúc không ai đứng che góc sân.
                  {frame.duration > MAX_DURATION &&
                    ` Video dài ${clock(frame.duration)}; bản thử nghiệm đọc ${MAX_DURATION / 60} phút đầu.`}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={start}>
                  Bắt đầu phân tích
                </Button>
                <Button type="button" variant="outline" onClick={() => backToPick(null)}>
                  Chọn video khác
                </Button>
              </div>
            </>
          )}
          {step === "read" && phase !== "saving" && (
            <Button type="button" variant="outline" onClick={stop}>
              Dừng lại
            </Button>
          )}
        </div>
      )}

      <p className="border-t border-border pt-5">
        <TextLink href="/profile/analysis">
          <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
          Các video đã phân tích
        </TextLink>
      </p>
    </div>
  );
}
