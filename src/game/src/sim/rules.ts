import { other, type ServiceCourt, type Side } from "./court";

export interface MatchFormat {
  id: "quick" | "full";
  points: number;
  cap: number;
  gamesToWin: number;
}

export const FORMATS = {
  quick: { id: "quick", points: 11, cap: 15, gamesToWin: 1 },
  full: { id: "full", points: 21, cap: 30, gamesToWin: 2 },
} as const satisfies Record<string, MatchFormat>;

export interface Score {
  format: MatchFormat;
  points: Record<Side, number>;
  games: Record<Side, number>;
  server: Side;
  gameNumber: number;
  /** Players change ends after every game. */
  endsSwapped: boolean;
  winner: Side | null;
  /** Final points of each finished game. */
  history: Array<Record<Side, number>>;
}

export const newScore = (format: MatchFormat, firstServer: Side): Score => ({
  format,
  points: { A: 0, B: 0 },
  games: { A: 0, B: 0 },
  server: firstServer,
  gameNumber: 1,
  endsSwapped: false,
  winner: null,
  history: [],
});

/** A game is won at `points` with a lead of two, or outright at the cap. */
export const gameWon = (mine: number, theirs: number, f: MatchFormat): boolean =>
  (mine >= f.points && mine - theirs >= 2) || mine >= f.cap;

/** Rally-point scoring: whoever wins the rally scores and serves next. Returns a new score. */
export function awardPoint(s: Score, to: Side): { score: Score; gameOver: boolean; matchOver: boolean } {
  if (s.winner) return { score: s, gameOver: false, matchOver: false };
  const score: Score = {
    ...s,
    points: { ...s.points, [to]: s.points[to] + 1 },
    games: { ...s.games },
    history: [...s.history],
    server: to,
  };
  if (!gameWon(score.points[to], score.points[other(to)], s.format)) return { score, gameOver: false, matchOver: false };

  score.games[to] += 1;
  score.history.push({ ...score.points });
  if (score.games[to] >= s.format.gamesToWin) {
    score.winner = to;
    return { score, gameOver: true, matchOver: true };
  }
  score.points = { A: 0, B: 0 };
  score.gameNumber += 1;
  score.endsSwapped = !score.endsSwapped;
  return { score, gameOver: true, matchOver: false };
}

/** The server stands in the right court on an even score and the left on an odd one. */
export const serviceCourt = (s: Score): ServiceCourt => (s.points[s.server] % 2 === 0 ? "right" : "left");
