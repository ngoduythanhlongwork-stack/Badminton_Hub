"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Connection = { saveData?: boolean };

/**
 * The silent clip of HUYỀN THOẠI SÂN CẦU with its own stop button. It plays only while at least half of it is on
 * screen, and never by itself for a visitor who asked for less motion or less data. `children` sit
 * beside the button, under the picture.
 */
export function GameClip({ children }: { children: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const stoppedByHand = useRef(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    const startsItself = connection?.saveData !== true && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.intersectionRatio < 0.5) el.pause();
        else if (startsItself && !stoppedByHand.current) void el.play().catch(() => {});
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const el = video.current;
    if (!el) return;
    stoppedByHand.current = !el.paused;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }

  const Icon = playing ? Pause : Play;

  return (
    <>
      <video
        ref={video}
        src="/media/huyen-thoai-san-cau-intro.mp4"
        poster="/media/huyen-thoai-san-cau-intro.jpg"
        width={960}
        height={540}
        muted
        loop
        playsInline
        preload="none"
        aria-label="Đoạn phim không tiếng quay từ game HUYỀN THOẠI SÂN CẦU: hai người đánh cầu lông trong sân trường có học sinh ngồi xem, rồi hai tuyển thủ đánh trong nhà thi đấu có trọng tài và khán đài kín chỗ."
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="block h-auto w-full bg-court-deep"
      />
      <div className="mt-4 flex items-center justify-between gap-3">
        {children}
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Tạm dừng đoạn phim" : "Phát đoạn phim"}
          className="inline-flex size-12 shrink-0 items-center justify-center border-2 border-line text-court-ink transition-[background-color,transform] duration-150 hover:bg-court-ink/12 active:translate-y-px"
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
      </div>
    </>
  );
}
