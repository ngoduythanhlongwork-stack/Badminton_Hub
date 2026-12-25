import "@fontsource/barlow-condensed/vietnamese-700.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "./ui/ui.css";
import { createGame } from "./app/game";
import { createRenderer } from "./render";

const root = document.getElementById("app");
if (root) {
  const params = new URLSearchParams(location.search);
  const seed = params.get("seed");
  const game = createGame(root, {
    auto: params.get("auto") === "1",
    speed: Number(params.get("speed")) || 1,
    seed: seed !== null && Number.isFinite(Number(seed)) ? Number(seed) : undefined,
    // `hold=1` leaves the clock to whoever holds the debug handle, so a screenshot can be taken at a chosen moment.
    raf: params.get("hold") !== "1",
    makeRenderer: createRenderer,
  });
  // A handle for the browser checks and for recording; nothing in the game reads it.
  if (params.has("debug") || params.has("auto")) (window as unknown as { __sanNha: typeof game }).__sanNha = game;
}
