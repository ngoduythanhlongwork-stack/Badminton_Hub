import { FULL_COURT } from "@/components/landing/court-lines";
import { ShuttleShape } from "@/components/landing/shuttle-mark";
import { COURT_LENGTH, COURT_WIDTH, NET_Y, type Point } from "@/lib/analysis/court";
import { HEAT_COLUMNS, HEAT_ROWS } from "@/lib/analysis/stats";
import { cn } from "@/lib/utils";

/*
 * The court seen from above, in centimetres at true proportions, standing the way the camera saw
 * it: the near baseline at the bottom, the far one at the top. Players are numbered floor tiles;
 * the chosen player's tile is white, with the path of their last seconds and, under it, where they
 * spent the clip (the brighter the square, the longer). A shot is the shuttle's dashed yellow
 * flight from the player who hit it to the player it reached, straight because one camera cannot
 * tell how high it flew. A drawing of facts that are also written beside it, so it is hidden from
 * screen readers; choosing a player or a shot is done in the lists.
 */

const WIDTH = COURT_WIDTH * 100;
const LENGTH = COURT_LENGTH * 100;
const RUN_OFF = 80;
const TILE = 84;
/** The shuttle is drawn far larger than life (about 70 cm) so it can be seen on a phone. */
const SHUTTLE = 3;

export type Flight = { from: Point; to: Point };

const toX = (x: number) => x * 100;
const toY = (y: number) => LENGTH - y * 100;

export function CourtSim({
  positions,
  selected,
  onSelect,
  heat,
  trail,
  flights,
  shuttle,
  className,
}: {
  /** One per player slot, in court metres; null when the player was never found. */
  positions: (Point | null)[];
  selected: number | null;
  onSelect?: (slot: number) => void;
  /** The chosen player's share of the clip per heat cell. */
  heat?: number[];
  /** The chosen player's recent positions, oldest first. */
  trail?: Point[];
  /** The latest shots, oldest first: the newest is drawn at full strength, the ones before it faintly. */
  flights?: Flight[];
  /** The shot in the air right now, and how far along it the shuttle is (0 to 1). */
  shuttle?: (Flight & { share: number }) | null;
  className?: string;
}) {
  const hottest = heat ? Math.max(...heat, 0) : 0;
  const cellWidth = WIDTH / HEAT_COLUMNS;
  const cellHeight = LENGTH / HEAT_ROWS;
  // The chosen tile is drawn last so it is never under a partner's.
  const order = positions.map((_, slot) => slot).sort((a, b) => Number(a === selected) - Number(b === selected));

  return (
    <svg
      viewBox={`${-RUN_OFF} ${-RUN_OFF} ${WIDTH + 2 * RUN_OFF} ${LENGTH + 2 * RUN_OFF}`}
      aria-hidden="true"
      focusable="false"
      className={cn("block bg-court", className)}
    >
      {heat &&
        hottest > 0 &&
        heat.map((share, cell) =>
          share > 0 ? (
            <rect
              key={cell}
              x={(cell % HEAT_COLUMNS) * cellWidth}
              y={LENGTH - (Math.floor(cell / HEAT_COLUMNS) + 1) * cellHeight}
              width={cellWidth}
              height={cellHeight}
              fill="var(--line)"
              opacity={0.08 + 0.42 * (share / hottest)}
            />
          ) : null,
        )}
      {FULL_COURT.map(([x1, y1, x2, y2]) => (
        <line
          key={`${x1}-${y1}-${x2}-${y2}`}
          x1={y1}
          y1={LENGTH - x1}
          x2={y2}
          y2={LENGTH - x2}
          stroke="var(--line)"
          strokeWidth={2}
          strokeLinecap="square"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {/* The net: a mesh band under its white tape, posts just outside the sidelines. */}
      <rect x={-24} y={toY(NET_Y) - 9} width={WIDTH + 48} height={18} fill="var(--court-deep)" />
      <line
        x1={-24}
        y1={toY(NET_Y)}
        x2={WIDTH + 24}
        y2={toY(NET_Y)}
        stroke="var(--line)"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={-24} cy={toY(NET_Y)} r={11} fill="var(--line)" />
      <circle cx={WIDTH + 24} cy={toY(NET_Y)} r={11} fill="var(--line)" />
      {trail && trail.length > 1 && (
        <polyline
          points={trail.map((p) => `${toX(p.x)},${toY(p.y)}`).join(" ")}
          fill="none"
          stroke="var(--line)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="2 7"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {flights?.map((flight, index) => (
        <line
          // Two shots between the same two people who did not move are the same line: only its place tells them apart.
          key={index}
          x1={toX(flight.from.x)}
          y1={toY(flight.from.y)}
          x2={toX(flight.to.x)}
          y2={toY(flight.to.y)}
          stroke="var(--shuttle)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray="2 9"
          vectorEffect="non-scaling-stroke"
          opacity={index === flights.length - 1 ? 1 : 0.45}
          data-flight
        />
      ))}
      {order.map((slot) => {
        const position = positions[slot];
        if (!position) return null;
        const chosen = slot === selected;
        return (
          <g
            key={slot}
            transform={`translate(${toX(position.x) - TILE / 2} ${toY(position.y) - TILE / 2})`}
            onClick={onSelect ? () => onSelect(slot) : undefined}
            className={onSelect ? "cursor-pointer" : undefined}
            data-player-tile={slot + 1}
            data-chosen={chosen || undefined}
          >
            <rect
              width={TILE}
              height={TILE}
              fill={chosen ? "var(--line)" : "var(--court-deep)"}
              stroke="var(--line)"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={TILE / 2}
              y={TILE / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={62}
              fontWeight={700}
              fill={chosen ? "var(--ink)" : "var(--court-ink)"}
              className="font-display tabular-nums select-none"
            >
              {slot + 1}
            </text>
          </g>
        );
      })}
      {shuttle && (
        // Cork first: the mark is drawn cork down, so it is turned from "down" to the way the shot goes.
        <g
          transform={`translate(${toX(shuttle.from.x + (shuttle.to.x - shuttle.from.x) * shuttle.share)} ${toY(
            shuttle.from.y + (shuttle.to.y - shuttle.from.y) * shuttle.share,
          )}) rotate(${(Math.atan2(shuttle.from.y - shuttle.to.y, shuttle.to.x - shuttle.from.x) * 180) / Math.PI - 90}) scale(${SHUTTLE}) translate(-12 -12)`}
          color="var(--line)"
          data-shuttle
        >
          {/* The skirt is filled with the court so the flight's dashes do not show through it. */}
          <ShuttleShape skirt="var(--court)" />
        </g>
      )}
    </svg>
  );
}
