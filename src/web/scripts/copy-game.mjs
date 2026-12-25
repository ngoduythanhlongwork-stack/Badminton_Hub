// Puts the built SÂN NHÀ game (src/game) under public/san-nha, where Next serves it as static files (ADR-024).
// Run by `predev` and `prebuild`. The copy is not committed.
//
//   node scripts/copy-game.mjs          build if stale, copy; any failure stops the web build
//   node scripts/copy-game.mjs --soft   the same, but a failure only warns (so `npm run dev` still starts)
//   SKIP_GAME=1                         skip entirely; /san-nha then answers 404
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, "../../game");
const built = join(game, "dist-web");
const target = resolve(here, "../public/san-nha");
const soft = process.argv.includes("--soft");

function stop(message) {
  if (soft) {
    console.warn(`[san-nha] ${message}\n[san-nha] Continuing without the game: /san-nha will answer 404.`);
    process.exit(0);
  }
  console.error(`[san-nha] ${message}\n[san-nha] Set SKIP_GAME=1 to build the web app without the game.`);
  process.exit(1);
}

/** Newest modification time of a file or of anything under a directory. */
function newest(path) {
  const stat = statSync(path);
  if (!stat.isDirectory()) return stat.mtimeMs;
  return readdirSync(path).reduce((latest, name) => Math.max(latest, newest(join(path, name))), 0);
}

if (process.env.SKIP_GAME === "1") {
  console.log("[san-nha] SKIP_GAME=1, not copying the game.");
  process.exit(0);
}
if (!existsSync(join(game, "package.json"))) stop(`The game package was not found at ${game}.`);

const sources = ["src", "index.html", "package.json", "package-lock.json", "vite.config.ts"].map((name) => join(game, name));
const entry = join(built, "index.html");
const stale = !existsSync(entry) || statSync(entry).mtimeMs < Math.max(...sources.filter(existsSync).map(newest));

if (stale) {
  if (!existsSync(join(game, "node_modules"))) stop("The game's dependencies are not installed. Run `npm ci` in src/game.");
  console.log("[san-nha] Building the game...");
  const run = spawnSync("npm", ["run", "build:web"], { cwd: game, stdio: "inherit", shell: true });
  if (run.status !== 0) stop("The game build failed (see above).");
}

rmSync(target, { recursive: true, force: true });
cpSync(built, target, { recursive: true });
console.log(`[san-nha] Game copied to public/san-nha${stale ? "" : " (build was up to date)"}.`);
