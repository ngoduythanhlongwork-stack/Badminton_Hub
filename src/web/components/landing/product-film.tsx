"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useVideoInView } from "@/components/landing/use-video-in-view";

const button =
  "inline-flex h-12 shrink-0 items-center justify-center gap-2 border-2 border-ink font-display text-xl font-bold text-ink transition-[background-color,transform] duration-150 hover:bg-ink/8 active:translate-y-px";

/**
 * The 45-second film about Badminton Hub. It starts silent, as browsers require; the first time the
 * visitor turns the sound on it goes back to the beginning, so the music is heard from its first bar.
 * On a phone the heading, the picture and the buttons follow one another; from lg the picture stands
 * beside the other two, so that all three fit on one laptop screen. `children` follow the buttons.
 */
export function ProductFilm({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const { video, playing, play, toggle, events } = useVideoInView();
  const [muted, setMuted] = useState(true);
  const [heard, setHeard] = useState(false);

  function toggleSound() {
    setMuted(!muted);
    if (!muted) return;
    play({ fromStart: !heard });
    setHeard(true);
  }

  const PlayIcon = playing ? Pause : Play;
  const SoundIcon = muted ? Volume2 : VolumeX;

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_17rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[1fr_18rem] xl:gap-x-12">
      <div className="lg:col-start-2 lg:row-start-1">{heading}</div>
      <video
        ref={video}
        src="/media/badminton-hub-film.mp4"
        poster="/media/badminton-hub-film.jpg"
        width={1280}
        height={720}
        muted={muted}
        loop
        playsInline
        preload="none"
        aria-label="Phim giới thiệu Badminton Hub, có nhạc, không có lời nói: một quả cầu lông tìm người đánh tối nay, chọn kèo được gợi ý kèm lý do, bấm tham gia, đủ 8 người thì ra sân; sau đó là vài cảnh trong game HUYỀN THOẠI SÂN CẦU."
        {...events}
        className="block h-auto w-full bg-court lg:col-start-1 lg:row-span-2 lg:row-start-1"
      />
      <div className="-mt-4 lg:col-start-2 lg:row-start-2 lg:mt-0 lg:self-end">
        <div className="flex items-center gap-3">
        <button type="button" onClick={toggleSound} className={`${button} px-5`}>
          <SoundIcon className="size-5" aria-hidden="true" />
          {muted ? "Bật tiếng" : "Tắt tiếng"}
        </button>
        <button type="button" onClick={toggle} aria-label={playing ? "Tạm dừng phim giới thiệu" : "Phát phim giới thiệu"} className={`${button} w-12`}>
          <PlayIcon className="size-5" aria-hidden="true" />
        </button>
        </div>
        {children}
      </div>
    </div>
  );
}
