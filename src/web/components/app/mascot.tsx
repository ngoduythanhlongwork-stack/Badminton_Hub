import { cn } from "@/lib/utils";
import styles from "./mascot.module.css";

/*
 * Tách, the shuttlecock (spec "Sân đang chơi" #2, DESIGN.md "Illustration: Tách"): a cork head in the
 * shuttle yellow, a court-green thread band and a feather skirt, drawn in 3px ink over flat fills.
 * Three moments only:
 *   wave:  an empty page or a first visit, beside exactly one next step;
 *   cheer: a result the server has confirmed (joined, accepted, published). It hops once;
 *          with reduced motion it stands still;
 *   wait:  the next move is someone else's (the Host's approval, the Host's confirmation).
 * Never in a list, a form, beside an amount of money, an error, a cancellation or a refusal. Always decorative:
 * the words next to it carry the meaning. At most 96px tall on an Operate screen.
 */

export type MascotPose = "wave" | "cheer" | "wait";

function Body() {
  return (
    <>
      <path
        d="M46 66 L74 66 L98 138 L88.5 144 L79 138 L69.5 144 L60 138 L50.5 144 L41 138 L31.5 144 L22 138 Z"
        fill="var(--card)"
        stroke="var(--ink)"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <path d="M53 66 L41 138 M60 66 L60 138 M67 66 L79 138 M35 100 L85 100" fill="none" stroke="var(--ink)" strokeWidth={2} />
      <circle cx={60} cy={38} r={22} fill="var(--shuttle)" stroke="var(--ink)" strokeWidth={3} />
      <rect x={43} y={58} width={34} height={9} fill="var(--court)" stroke="var(--ink)" strokeWidth={3} />
    </>
  );
}

const INK = { stroke: "var(--ink)", strokeWidth: 3, fill: "none", strokeLinecap: "square", strokeLinejoin: "round" } as const;

function Wave() {
  return (
    <>
      <rect width={240} height={180} fill="var(--court)" />
      <path d="M0 168 H240 M196 0 V168 M226 0 V180" stroke="var(--line)" strokeWidth={3} fill="none" />
      <g transform="translate(66 4)">
        <path d="M50 142 L48 157 M70 142 L72 157 M41 157 H49 M71 157 H79" {...INK} />
        <path d="M40 88 L22 78 L16 63" {...INK} />
        {/* The racket: strings kept inside the head, so no clip path (and no id) is needed. */}
        <ellipse cx={11} cy={49} rx={9} ry={12} transform="rotate(-20 11 49)" fill="var(--card)" />
        <path
          transform="rotate(-20 11 49)"
          d="M3.7 44 H18.3 M2.5 49 H19.5 M3.7 54 H18.3 M6.5 39.1 V58.9 M11 37.5 V60.5 M15.5 39.1 V58.9"
          stroke="var(--ink-muted)"
          strokeWidth={1}
        />
        <ellipse cx={11} cy={49} rx={9} ry={12} transform="rotate(-20 11 49)" fill="none" stroke="var(--ink)" strokeWidth={2.5} />
        <path d="M80 88 L98 74 L103 58" {...INK} />
        <path d="M110 52 q4 6 0 12 M117 47 q6 10 0 21" stroke="var(--line)" strokeWidth={2.5} fill="none" strokeLinecap="round" />
        <Body />
        <circle cx={52} cy={37} r={2.8} fill="var(--ink)" />
        <circle cx={68} cy={37} r={2.8} fill="var(--ink)" />
        <path d="M52 46 Q60 53 68 46" stroke="var(--ink)" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      </g>
    </>
  );
}

function Cheer({ animate }: { animate: boolean }) {
  return (
    <>
      <rect width={240} height={180} fill="var(--court)" />
      <path d="M0 168 H240 M30 0 V168" stroke="var(--line)" strokeWidth={3} fill="none" />
      {/* The dotted flight lands where Tách stands: the signature "Đường bay" of the landing page. */}
      <path
        d="M14 150 Q 36 20 118 16"
        fill="none"
        stroke="var(--shuttle)"
        strokeWidth={2.5}
        strokeDasharray="2 9"
        strokeLinecap="round"
        className={cn(animate && styles.flight)}
      />
      <g transform="translate(66 4)">
        <g className={cn(animate && styles.hop)}>
          <path d="M50 142 L45 151 L50 156 M70 142 L75 151 L70 156" {...INK} />
          <path d="M40 86 L26 64 L22 48 M80 86 L94 64 L98 48" {...INK} />
          <Body />
          <path d="M48 38 Q52 32 56 38 M64 38 Q68 32 72 38" stroke="var(--ink)" strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <path d="M52 45 Q60 56 68 45 Z" fill="var(--ink)" />
          <path d="M30 24 L23 20 M33 13 L29 6 M90 24 L97 20 M87 13 L91 6" stroke="var(--line)" strokeWidth={2.5} strokeLinecap="square" />
        </g>
      </g>
    </>
  );
}

function Wait() {
  return (
    <>
      <rect width={240} height={180} fill="var(--court)" />
      <path d="M0 40 H240 M120 0 V40" stroke="var(--line)" strokeWidth={3} fill="none" />
      <g transform="translate(0 150)">
        <rect width={240} height={12} fill="var(--court-deep)" />
        <path d="M0 4 H240 M0 8 H240" stroke="var(--line)" strokeOpacity={0.32} strokeWidth={1} />
        <path d="M0 0 H240" stroke="var(--line)" strokeWidth={2.5} />
      </g>
      <g transform="translate(66 6)">
        <path d="M50 141 L50 160 M70 141 L70 160 M44 160 H50 M70 160 H76" {...INK} />
        <path d="M40 92 L26 104 M80 92 L94 104" {...INK} />
        <path d="M8 94 H28 M8 118 H28" {...INK} />
        <path
          d="M11 94 L25 94 L18 106 Z M18 106 L25 118 L11 118 Z"
          fill="var(--card)"
          stroke="var(--ink)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <path d="M14.5 118 L18 112 L21.5 118 Z" fill="var(--ink-muted)" />
        <Body />
        <circle cx={55} cy={34} r={2.8} fill="var(--ink)" />
        <circle cx={71} cy={34} r={2.8} fill="var(--ink)" />
        <path d="M55 47 H66" stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" />
        <rect x={92} y={18} width={4} height={4} fill="var(--line)" />
        <rect x={100} y={11} width={5} height={5} fill="var(--line)" />
        <rect x={109} y={3} width={6} height={6} fill="var(--line)" />
      </g>
    </>
  );
}

/**
 * A 4:3 court tile with Tách in it. `size` is the height in px (96 at most on Operate screens).
 * `animate` plays the cheer once; pass it only on the render that follows a confirmed result.
 */
export function Mascot({
  pose,
  size = 96,
  animate = false,
  className,
}: {
  pose: MascotPose;
  size?: 72 | 96;
  animate?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 180"
      width={(size * 4) / 3}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-mascot={pose}
      className={cn("block shrink-0 overflow-hidden", className)}
    >
      {pose === "wave" && <Wave />}
      {pose === "cheer" && <Cheer animate={animate} />}
      {pose === "wait" && <Wait />}
    </svg>
  );
}
