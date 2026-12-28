import { useEffect, useRef, useState } from "react";

type Connection = { saveData?: boolean };

/**
 * A video that plays only while at least half of it is on screen, and never by itself for a visitor
 * who asked for less motion or less data. Once the visitor stops it, it stays stopped.
 */
export function useVideoInView() {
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

  function play({ fromStart = false } = {}) {
    const el = video.current;
    if (!el) return;
    stoppedByHand.current = false;
    if (fromStart) el.currentTime = 0;
    void el.play().catch(() => {});
  }

  function toggle() {
    const el = video.current;
    if (!el) return;
    if (el.paused) return play();
    stoppedByHand.current = true;
    el.pause();
  }

  return { video, playing, play, toggle, events: { onPlay: () => setPlaying(true), onPause: () => setPlaying(false) } };
}
