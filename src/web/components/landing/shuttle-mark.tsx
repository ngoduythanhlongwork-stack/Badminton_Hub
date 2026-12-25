import { cn } from "@/lib/utils";

/**
 * The shuttlecock's lines in a 24 × 24 box, cork below, feather skirt above: for drawings that place
 * it themselves. `skirt` fills the skirt, for a shuttle drawn over something that must not show through.
 */
export function ShuttleShape({ skirt = "none" }: { skirt?: string }) {
  return (
    <>
      <path d="M9.2 16.6 5 3.6h14l-4.2 13" fill={skirt} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9.6 3.6 10.9 16M12 3.6V16M14.4 3.6 13.1 16M6.6 8.4h10.8" stroke="currentColor" strokeWidth="1.1" fill="none" />
      <path d="M8.6 16.4h6.8a3.4 3.4 0 0 1-6.8 0Z" fill="var(--shuttle)" stroke="currentColor" strokeWidth="1.2" />
    </>
  );
}

/** The shuttlecock, drawn. Used in the wordmark and at the end of the flight path. */
export function ShuttleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={cn("size-6", className)}>
      <ShuttleShape />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-2xl font-bold leading-none", className)}>
      <ShuttleMark className="size-7" />
      Badminton Hub
    </span>
  );
}
