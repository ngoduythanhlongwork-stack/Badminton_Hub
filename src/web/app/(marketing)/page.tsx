import { ArrowRight, Check, Clock, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Mascot } from "@/components/app/mascot";
import { CourtLines, Net } from "@/components/landing/court-lines";
import { demoRoster, featuredMatch, otherMatches, type DemoRosterEntry } from "@/components/landing/demo-matches";
import { GameClip } from "@/components/landing/game-clip";
import styles from "@/components/landing/landing.module.css";
import { ExplainedMatchTile, MatchTile } from "@/components/landing/match-tile";
import { ProductFilm } from "@/components/landing/product-film";
import { ShuttleMark, Wordmark } from "@/components/landing/shuttle-mark";
import { cn } from "@/lib/utils";

const onCourt = "[--focus:var(--shuttle)]";
/** Text set on the court covers the paint lines beneath it, as a painted logo does. */
const paintOver = "relative lg:w-fit lg:bg-court lg:pr-3";

function PrimaryAction({ className }: { className?: string }) {
  return (
    <Link
      href="/matches"
      className={cn(
        "inline-flex h-12 items-center gap-2 bg-shuttle px-5 font-display text-xl font-bold text-shuttle-ink transition-[background-color,transform] duration-150 hover:bg-shuttle-hover active:translate-y-px",
        className,
      )}
    >
      Tìm kèo
      <ArrowRight className="size-5" aria-hidden="true" />
    </Link>
  );
}

function SecondaryAction({ className }: { className?: string }) {
  return (
    <Link
      href="/register"
      className={cn(
        "inline-flex h-12 items-center border-2 border-line px-5 font-display text-xl font-bold text-court-ink transition-[background-color,transform] duration-150 hover:bg-court-ink/12 active:translate-y-px",
        className,
      )}
    >
      Đăng ký
    </Link>
  );
}

function Hero() {
  return (
    <section className={cn("bg-court text-court-ink", onCourt)}>
      <header className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-4 py-4 sm:px-8">
        <Link href="/" aria-label="Badminton Hub, trang chủ" className="shrink-0 text-court-ink">
          <Wordmark className="text-xl whitespace-nowrap sm:text-2xl" />
        </Link>
        <nav aria-label="Chính" className="flex items-center gap-1 text-[0.9375rem] font-semibold whitespace-nowrap">
          <Link href="/matches" className="hidden px-3 py-2 underline-offset-4 hover:underline sm:inline-block">
            Tìm kèo
          </Link>
          <Link href="/login" className="px-3 py-2 underline-offset-4 hover:underline">
            Đăng nhập
          </Link>
        </nav>
      </header>

      <div className="mx-auto max-w-[84rem] px-4 pb-8 sm:px-8 lg:pb-10">
        {/*
          Below lg the court stands in portrait: the promise's half, the net, then the half with the games.
          From lg it lies landscape and the same blocks are placed into its zones through subgrid.
        */}
        <div className="relative lg:grid lg:aspect-[1340/610] lg:grid-cols-[76fr_396fr_198fr_198fr_396fr_76fr] lg:grid-rows-[46fr_259fr_259fr_46fr]">
          <CourtLines variant="full" className={cn("hidden lg:block", styles.paintAcross)} />
          <Net orientation="vertical" className="hidden lg:block" />

          <div className="relative mx-auto max-w-[34rem] lg:col-[2/4] lg:row-[2/4] lg:mx-0 lg:grid lg:max-w-none lg:grid-cols-subgrid lg:grid-rows-subgrid">
            <CourtLines variant="half" className={cn("lg:hidden", styles.paintDown)} />
            <div className="relative pt-[16%] pb-[12%] lg:contents">
              {/* Spans exactly between the singles sidelines (46/610 of the width), so crossing lines end at a sideline. */}
              <div className="mx-[calc(46/610*100%+1px)] bg-court px-[4%] py-3 lg:contents">
                <h1 className={cn(paintOver, "max-w-[16ch] font-display text-[2.625rem] leading-[0.98] font-bold sm:text-6xl lg:col-[1/3] lg:mx-7 lg:mb-[3px] lg:max-w-none lg:self-end lg:pb-6 lg:text-[clamp(2.75rem,4.4vw,5rem)]")}>
                  Muốn đánh cầu — luôn có kèo phù hợp.
                </h1>
                <div className={cn(paintOver, "mt-4 lg:col-[1/3] lg:mx-7 lg:mt-[3px] lg:self-start lg:pt-6 xl:col-[1/2]")}>
                  <p className="max-w-[34ch] text-lg leading-snug text-court-muted">
                    Kèo cầu lông phong trào ở TP.HCM, lọc theo trình độ, khu vực và giờ bạn chơi. Mỗi gợi ý nói rõ vì sao.
                  </p>
                  <PrimaryAction className="mt-6" />
                  <p className="mt-3 text-[0.9375rem] text-court-muted">
                    Chưa có tài khoản?{" "}
                    <Link href="/register" className="font-semibold text-court-ink underline underline-offset-4 hover:decoration-2">
                      Đăng ký
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative mx-auto max-w-[34rem] lg:col-[4/6] lg:row-[1/4] lg:mx-0 lg:grid lg:max-w-none lg:grid-rows-subgrid">
            <CourtLines variant="half" flip className={cn("lg:hidden", styles.paintDown)} />
            <Net orientation="horizontal" className="top-0 -translate-y-1/2 lg:hidden" />
            <p className="relative flex items-center justify-center px-[10%] pt-[14%] lg:justify-start lg:px-7 lg:pt-0">
              <span className="bg-court px-2 text-[0.8125rem] font-medium text-court-muted">Ví dụ minh họa · kèo tối nay quanh bạn</span>
            </p>
            <div className="relative px-[8%] pt-4 pb-[16%] lg:row-[2/4] lg:content-start lg:px-7 lg:pt-6 lg:pb-0">
              <MatchTile match={featuredMatch} featured />
              <div className="mt-4 hidden grid-cols-2 gap-4 sm:grid lg:hidden xl:grid">
                {otherMatches.map((match) => (
                  <MatchTile key={match.id} match={match} />
                ))}
              </div>
            </div>
          </div>

          <svg
            viewBox="0 0 1340 610"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
            className={cn("pointer-events-none absolute inset-0 hidden size-full text-shuttle xl:block", styles.flight)}
          >
            <path
              d="M 274 466 C 430 476, 570 380, 694 320"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="2 9"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className={cn("pointer-events-none absolute hidden size-8 -translate-x-1/2 -translate-y-1/2 text-court-ink xl:block", styles.landing)}
            style={{ left: "51.8%", top: "52.5%" }}
            aria-hidden="true"
          >
            <ShuttleMark className="size-8 rotate-[-135deg]" />
          </span>
        </div>
      </div>
    </section>
  );
}

function Film() {
  return (
    <section aria-labelledby="film-title" className="mx-auto max-w-[84rem] px-4 pt-20 sm:px-8 lg:pt-28">
      <ProductFilm
        heading={
          <h2 id="film-title" className="font-display text-4xl leading-none font-bold text-balance text-ink sm:text-5xl">
            Rủ mãi không đủ người?
          </h2>
        }
      >
        <PrimaryAction className="mt-3" />
        <p className="mt-4 text-sm text-ink-muted">Kèo và tên người chơi trong phim là ví dụ minh họa.</p>
      </ProductFilm>
    </section>
  );
}

const reasonExplanations: Record<string, string> = {
  "Cùng trình độ": "Kèo dành cho trình độ Trung bình, đúng mức bạn tự đánh giá khi bắt đầu.",
  "Cách 1,5 km": "Tính từ khu vực bạn chọn, để biết mất bao lâu chạy xe tới sân.",
  "Đúng giờ bạn hay chơi": "Bạn hay chơi buổi tối trong tuần, nên kèo 19:00 được đưa lên trước.",
};

function Reasons() {
  return (
    <section aria-labelledby="reasons-title" className="mx-auto grid max-w-[84rem] items-start gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[4fr_7fr] lg:gap-16 lg:py-28">
      <div>
        <h2 id="reasons-title" className="font-display text-4xl leading-none font-bold text-ink sm:text-5xl">
          Mỗi gợi ý đều nói vì sao
        </h2>
        <p className="mt-5 max-w-[40ch] text-lg leading-relaxed text-ink-muted">
          Không có con số phần trăm khó hiểu. Kèo được lọc theo trình độ, khu vực và giờ chơi trước, rồi lý do được ghi bằng lời ngay trên thẻ kèo.
        </p>
      </div>
      <figure className="relative bg-court p-5 sm:p-10">
        <span aria-hidden="true" className="pointer-events-none absolute inset-2.5 border-2 border-line sm:inset-4" />
        <div className="relative">
          <ExplainedMatchTile match={featuredMatch} explanations={reasonExplanations} />
        </div>
        <figcaption className="relative mt-4 text-center text-[0.8125rem] font-medium text-court-muted">Ví dụ minh họa</figcaption>
      </figure>
    </section>
  );
}

const terms = [
  {
    label: "Độ tin cậy",
    detail: "Xem Host và người chơi có hay đến đúng hẹn, có hủy sát giờ không, trước khi bạn xin vào kèo.",
  },
  {
    label: "Tiền sân",
    detail: "Bạn chuyển khoản thẳng cho Host. Ứng dụng ghi số tiền cần trả, lúc bạn báo đã chuyển và lúc Host xác nhận đã nhận.",
  },
  {
    label: "Hủy kèo",
    detail: "Hủy trước giờ chơi từ 6 tiếng trở lên: được hoàn số tiền Host đã xác nhận là đã nhận. Hủy muộn hơn: không hoàn, trừ khi Admin xem xét. Host hủy kèo: bạn được hoàn đủ.",
  },
];

function Terms() {
  return (
    <section aria-labelledby="terms-title" className={cn("bg-court text-court-ink", onCourt)}>
      <div className="mx-auto max-w-[84rem] px-4 py-20 sm:px-8 lg:py-24">
        <h2 id="terms-title" className="font-display text-4xl leading-none font-bold sm:text-5xl">
          Biết rõ trước khi vào kèo
        </h2>
        <dl className="mt-10 border-t-[3px] border-line">
          {terms.map((term) => (
            <div key={term.label} className="grid gap-2 border-b-[3px] border-line py-6 md:grid-cols-[16rem_1fr] md:gap-10 lg:py-8">
              <dt className="font-display text-3xl leading-none font-bold">{term.label}</dt>
              <dd className="max-w-[60ch] text-lg leading-relaxed text-court-muted">{term.detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-[60ch] text-court-muted">
          Bạn chỉ thấy &ldquo;đã vào kèo&rdquo; hay &ldquo;đã thanh toán&rdquo; khi hệ thống đã xác nhận, không bao giờ trước đó.
        </p>
      </div>
    </section>
  );
}

const rosterStatus: Record<DemoRosterEntry["status"], { label: string; icon: typeof Check; className: string }> = {
  received: { label: "Đã nhận tiền", icon: Check, className: "text-court" },
  reported: { label: "Báo đã chuyển, chờ xác nhận", icon: Clock, className: "text-ink" },
  unpaid: { label: "Chưa chuyển", icon: X, className: "text-ink-muted" },
};

function ForHosts() {
  return (
    <section aria-labelledby="hosts-title" className="mx-auto grid max-w-[84rem] items-start gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[6fr_5fr] lg:gap-16 lg:py-28">
      <div>
        <h2 id="hosts-title" className="font-display text-4xl leading-none font-bold sm:text-5xl">
          Bạn hay giữ sân? Mở kèo ở đây.
        </h2>
        <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-ink-muted">
          Sân vẫn do bạn đặt như mọi khi. Badminton Hub lo phần còn lại: tìm đủ người đúng trình độ và theo dõi ai đã trả tiền.
        </p>
        <ul className="mt-6 space-y-3 text-ink">
          <li className="flex gap-3">
            <Check className="mt-1 size-5 shrink-0 text-court" strokeWidth={2.5} aria-hidden="true" />
            Tạo kèo với số chỗ, trình độ, phí và luật chơi rõ ràng.
          </li>
          <li className="flex gap-3">
            <Check className="mt-1 size-5 shrink-0 text-court" strokeWidth={2.5} aria-hidden="true" />
            Duyệt người xin vào, xem độ tin cậy của từng người.
          </li>
          <li className="flex gap-3">
            <Check className="mt-1 size-5 shrink-0 text-court" strokeWidth={2.5} aria-hidden="true" />
            Xác nhận đã nhận chuyển khoản và điểm danh khi mọi người tới sân.
          </li>
        </ul>
        <p className="mt-6 max-w-[48ch] text-sm text-ink-muted">
          Quyền tổ chức kèo được Admin duyệt sau khi bạn xác minh email và hoàn tất hồ sơ.
        </p>
        <Link
          href="/register"
          className="mt-8 inline-flex h-12 items-center gap-2 bg-court px-5 font-display text-xl font-bold text-court-ink transition-[background-color,transform] duration-150 hover:bg-court-deep active:translate-y-px"
        >
          Đăng ký để tổ chức kèo
          <ArrowRight className="size-5" aria-hidden="true" />
        </Link>
      </div>

      <figure className="border border-border bg-card p-5 sm:p-6">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-court pb-3">
          <span className="font-display text-2xl leading-none font-bold">
            {featuredMatch.start} · {featuredMatch.district}
          </span>
          <span className="text-sm text-ink-muted">Ví dụ minh họa</span>
        </figcaption>
        <ul className="divide-y divide-border">
          {demoRoster.map((player) => {
            const status = rosterStatus[player.status];
            const Icon = status.icon;
            return (
              <li key={player.name} className="flex items-center justify-between gap-3 py-3">
                <span className="font-semibold">{player.name}</span>
                <span className={cn("flex items-center gap-1.5 text-right text-sm", status.className)}>
                  <Icon className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                  {status.label}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 flex items-center justify-between border-t-2 border-court pt-3 text-sm">
          <span className="text-ink-muted">6/8 người</span>
          <span className="bg-shuttle px-2 py-1 font-semibold leading-none text-shuttle-ink">Còn 2 chỗ</span>
        </p>
      </figure>
    </section>
  );
}

function Closing() {
  return (
    <section aria-labelledby="closing-title" className={cn("bg-court text-court-ink", onCourt)}>
      <div className="mx-auto max-w-[84rem] px-4 pt-10 sm:px-8 lg:pt-14">
        <div className="border-t-[3px] border-line py-16 lg:flex lg:items-end lg:justify-between lg:py-20">
          <h2 id="closing-title" className="font-display text-5xl leading-none font-bold sm:text-6xl">
            Tối nay đánh không?
          </h2>
          <div className="mt-8 flex flex-wrap gap-3 lg:mt-0">
            <PrimaryAction />
            <SecondaryAction />
          </div>
        </div>
      </div>
    </section>
  );
}

/** What is in the game, in the words of its own setup screen (src/game/src/ui/strings.ts). */
const gameFacts: { label: string; detail: ReactNode }[] = [
  { label: "Sân", detail: "Sân trường và nhà thi đấu" },
  { label: "Trận", detail: "Chọn 1 trong 4 tay vợt, đấu với máy mức Dễ hoặc Vừa." },
  {
    label: "Điều khiển",
    detail: (
      <>
        <span className="flex flex-wrap gap-x-3 gap-y-1.5">
          <Keys keys="WASD">chạy</Keys>
          <Keys keys="UIJL">đánh</Keys>
        </span>
        <span className="mt-1.5 block">Điện thoại: kéo và chạm.</span>
      </>
    ),
  },
];

/** Four keys drawn as key caps, and what they do. */
function Keys({ keys, children }: { keys: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
      {[...keys].map((key) => (
        <kbd key={key} className="inline-flex size-6 items-center justify-center border border-ink bg-card font-display text-[0.9375rem] leading-none font-bold text-ink">
          {key}
        </kbd>
      ))}
      <span className="ml-1">{children}</span>
    </span>
  );
}

/**
 * HUYỀN THOẠI SÂN CẦU is an aside after the pitch has ended (D-30), so its link is outlined and "Tìm kèo" stays
 * the page's one yellow action. The link is a plain anchor: the game is a static file behind a
 * rewrite, and `Link` would fetch it ahead of the click.
 *
 * On a phone the words, the clip and the facts follow one another. From lg the clip takes the left
 * column, the words start level with its top edge and the facts end level with its bottom edge.
 */
function GameAside() {
  return (
    <section aria-labelledby="game-title" className="mx-auto grid max-w-[84rem] gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[3fr_2fr] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-8 lg:py-28 xl:grid-cols-[7fr_4fr] xl:gap-x-16">
      <div className="lg:col-start-2 lg:row-start-1">
        <h2 id="game-title" className="font-display text-4xl leading-none font-bold text-balance text-ink sm:text-5xl lg:text-4xl xl:text-5xl">
          Chưa tới giờ ra sân? Đánh thử một ván.
        </h2>
        <p className="mt-5 max-w-[40ch] text-lg leading-relaxed text-ink-muted">
          HUYỀN THOẠI SÂN CẦU là game cầu lông chạy ngay trên trình duyệt, đi từ sân trường ra tới nhà thi đấu lớn. Mở là chơi, không cần tài khoản.
        </p>
      </div>
      <figure className={cn("relative self-start bg-court p-5 text-court-ink sm:p-10 lg:col-start-1 lg:row-span-2 lg:row-start-1", onCourt)}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-2.5 border-2 border-line sm:inset-4" />
        <div className="relative">
          <GameClip>
            <a
              href="/huyen-thoai-san-cau"
              className="inline-flex h-12 items-center border-2 border-line px-5 font-display text-xl font-bold text-court-ink transition-[background-color,transform] duration-150 hover:bg-court-ink/12 active:translate-y-px"
            >
              Chơi nhanh
            </a>
          </GameClip>
        </div>
        <figcaption className="relative mt-4 text-center text-[0.8125rem] font-medium text-court-muted">Quay từ game HUYỀN THOẠI SÂN CẦU, không có tiếng</figcaption>
      </figure>
      <div className="lg:col-start-2 lg:row-start-2 lg:self-end">
        <dl className="border-t-2 border-court">
          {gameFacts.map((fact) => (
            <div key={fact.label} className="grid grid-cols-[5.5rem_1fr] gap-x-4 border-b border-border py-3 last:border-b-2 last:border-court">
              <dt className="font-display text-xl leading-6 font-bold text-ink">{fact.label}</dt>
              <dd className="leading-6 text-ink-muted">{fact.detail}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex items-center gap-4">
          <Mascot pose="wave" />
          <p className="max-w-[24ch] leading-snug text-ink">Không lưu điểm, không bảng xếp hạng. Thua thì đánh lại.</p>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <main>
        <Hero />
        <Film />
        <Reasons />
        <Terms />
        <ForHosts />
        <Closing />
        <GameAside />
      </main>
      <footer className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-muted sm:px-8">
        <Wordmark className="text-xl text-ink" />
        <p>Đang thử nghiệm tại TP. Hồ Chí Minh.</p>
      </footer>
    </>
  );
}
