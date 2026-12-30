/**
 * Feature: HUYỀN THOẠI SÂN CẦU, a playable match in the browser (Đợt 1a)
 *
 *   Scenario: The game opens and a match starts in two presses
 *     Given the game page is open
 *     When the player presses "Đánh nhanh" and then "Vào trận"
 *     Then the court is drawn and the player is asked to serve
 *     And the browser console shows no error
 *
 *   Scenario: Playing with a keyboard
 *     Given a match waiting for the player's serve
 *     When the player presses I
 *     Then the shuttle is in flight
 *     When the player holds D
 *     Then their character moves to the right
 *
 *   Scenario: Playing by touch
 *     Given a match on a phone, waiting for the player's serve
 *     When the player taps "Phông"
 *     Then the shuttle is in flight
 *     When the player drags the left thumb to the right
 *     Then their character moves to the right
 *
 *   Scenario: A whole match can be finished
 *     Given a match where an AI plays both sides at 32× speed
 *     Then the result screen appears with a winner
 *
 *   Scenario: Rotating the phone during a match
 *     Given a match on a phone held upright
 *     When the phone is turned on its side
 *     Then the picture fills the screen and the controls are still on it
 *     And the scoreboard does not cover the opponent
 *
 *   Scenario: Choosing options with the keyboard alone
 *     Given the setup screen with "Dễ" selected
 *     When the player presses the right arrow on that option
 *     Then "Vừa" is selected
 *
 *   Scenario: A key press on a phone does not take the touch controls away for good
 *     Given a match on a phone with the touch controls showing
 *     When a key of a paired keyboard is pressed
 *     Then the touch controls are hidden
 *     When the player touches the screen
 *     Then the touch controls are back
 *
 *   Scenario: A match in the tournament hall
 *     Given the setup screen
 *     When the player picks "Nhà thi đấu" and "Lý Tông Vỹ" and presses "Vào trận"
 *     Then the hall is drawn, with far more to draw than the yard
 *     And going back to the yard and to the hall again leaves the graphics card holding no more than before
 *     And the two tournament players are on the board
 *     And a serve can be struck and the browser console shows no error
 *
 *   Scenario: Playing as one of the two women
 *     Given the setup screen, on a computer or on a phone
 *     When the player picks "Út Mai" and presses "Vào trận"
 *     Then Út Mai and Chị Sen are on the board and drawn
 *     And the browser console shows no error
 *
 * The game keeps no state on a server and each test opens a fresh page, so there is nothing to undo.
 */
import { expect, test, type Page } from "@playwright/test";

interface Handle {
  screen: () => string;
  start: (settings?: { venue?: string }) => void;
  camera: (pose: { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; fovDeg: number } | null) => void;
  settings: () => { venue: string; character: string };
  stats: () => { calls: number; triangles: number; geometries: number; textures: number } | null;
  world: () => {
    phase: string;
    shuttle: { state: string };
    players: Record<"A" | "B", { pos: { x: number; y: number; z: number } }>;
    score: { winner: string | null };
  } | null;
  project: (p: { x: number; y: number; z: number }) => { x: number; y: number } | null;
  events: () => Array<{ type: string; side?: string }>;
}
declare global {
  interface Window {
    __sanNha: Handle;
  }
}

const watchErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
};

const enterMatch = async (page: Page) => {
  await page.goto("/?debug=1&seed=7");
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  await page.getByRole("button", { name: "Vào trận" }).click();
  await expect.poll(() => page.evaluate(() => window.__sanNha.world()?.phase)).toBe("serve");
};

/** Strikes the serve the way the device in hand does it. */
const serve = async (page: Page, project: string) => {
  if (project === "phone") await page.getByRole("button", { name: "Phông" }).tap();
  else await page.keyboard.press("KeyI");
};
const flying = (page: Page) => page.evaluate(() => window.__sanNha.world()?.shuttle.state);
const playerX = (page: Page) => page.evaluate(() => window.__sanNha.world()!.players.A.pos.x);

test("the game opens and a match starts in two presses", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?debug=1&seed=7");
  await expect(page.getByRole("heading", { name: "HUYỀN THOẠI SÂN CẦU" })).toBeVisible();
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  await page.getByRole("button", { name: "Vào trận" }).click();
  await expect(page.locator(".sn-prompt")).toContainText("Bạn giao cầu");
  await expect(page.locator(".sn-board-name").first()).toHaveText("Tí Lửa");
  // A drawn court compresses far worse than a blank canvas.
  const picture = await page.locator("canvas.sn-canvas").screenshot();
  expect(picture.byteLength).toBeGreaterThan(15_000);
  expect(errors).toEqual([]);
});

test("a match in the tournament hall: picked on the setup screen, drawn, and playable", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/?debug=1&seed=7");
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  await page.getByRole("button", { name: "Vào trận" }).waitFor();
  const yard = await page.evaluate(() => window.__sanNha.stats()?.triangles ?? 0);
  await page.locator('input[name="venue"][value="arena"]').check();
  await page.locator('input[name="character"][value="ly-tong-vy"]').check();
  // The hall is put up behind the menu as soon as it is picked: a crowd is many more triangles than a yard.
  const triangles = () => page.evaluate(() => window.__sanNha.stats()?.triangles ?? 0);
  await expect.poll(triangles, { timeout: 20_000 }).toBeGreaterThan(yard + 20_000);
  if (info.project.name === "desktop") {
    // And with the arrow keys, as somebody without a mouse picks a court: back to the yard, and to the hall again.
    await page.locator('input[name="venue"][value="arena"]').focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator('input[name="venue"][value="yard"]')).toBeChecked();
    await expect.poll(triangles, { timeout: 20_000 }).toBeLessThan(yard + 20_000);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('input[name="venue"][value="arena"]')).toBeChecked();
    await expect.poll(triangles, { timeout: 20_000 }).toBeGreaterThan(yard + 20_000);
  }
  await page.getByRole("button", { name: "Vào trận" }).click();
  await expect.poll(() => page.evaluate(() => window.__sanNha.world()?.phase)).toBe("serve");
  expect(await page.evaluate(() => window.__sanNha.settings())).toMatchObject({ venue: "arena", character: "ly-tong-vy" });
  await expect(page.locator(".sn-board-name")).toHaveText(["Lý Tông Vỹ", "Lâm Đan"]);
  // Each court is taken down whole when the other is put up. Before the serve nothing new comes into the picture,
  // so from one fixed place the graphics card must be holding exactly as much after two changes of court as before.
  const low = await triangles();
  await page.evaluate(() => window.__sanNha.camera({ position: { x: 0, y: 30, z: 36 }, target: { x: 0, y: 0, z: 0 }, fovDeg: 50 }));
  // From up here the whole hall is in the picture, the bank behind the player included.
  await expect.poll(triangles, { timeout: 20_000 }).toBeGreaterThan(low + 20_000);
  const hall = await triangles();
  const held = async () => {
    await expect.poll(triangles, { timeout: 20_000 }).toBeGreaterThan(hall - 5_000);
    return page.evaluate(() => ({ geometries: window.__sanNha.stats()?.geometries, textures: window.__sanNha.stats()?.textures }));
  };
  const change = async () => {
    await page.evaluate(() => window.__sanNha.start({ venue: "yard" }));
    await expect.poll(triangles, { timeout: 20_000 }).toBeLessThan(hall - 50_000);
    await page.evaluate(() => window.__sanNha.start({ venue: "arena" }));
  };
  // The hall that stood behind the menu has had a match played in it, and still holds what a point brings into the
  // picture; how much depends on how long the menu was open. So the count starts from a hall just put up.
  await change();
  const first = await held();
  await change();
  await change();
  expect(await held()).toEqual(first);
  await page.evaluate(() => window.__sanNha.camera(null));
  await serve(page, info.project.name);
  await expect.poll(() => flying(page), { timeout: 20_000 }).toBe("flying");
  expect(errors).toEqual([]);
});

test("one of the two women can be picked and meets the other across the net", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?debug=1&seed=7");
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  // Picked the way a player does it: by pressing the card with her name on.
  await page.getByRole("radio", { name: /^Út Mai/ }).click();
  await expect(page.locator('input[name="character"][value="ut-mai"]')).toBeChecked();
  await page.getByRole("button", { name: "Vào trận" }).click();
  await expect.poll(() => page.evaluate(() => window.__sanNha.world()?.phase)).toBe("serve");
  await expect(page.locator(".sn-board-name")).toHaveText(["Út Mai", "Chị Sen"]);
  const picture = await page.locator("canvas.sn-canvas").screenshot();
  expect(picture.byteLength).toBeGreaterThan(15_000);
  expect(errors).toEqual([]);
});

test("playing with a keyboard: serve with I, move with D", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard scenario");
  await enterMatch(page);
  await page.keyboard.press("KeyI");
  await expect.poll(() => flying(page)).toBe("flying");
  const before = await playerX(page);
  await page.keyboard.down("KeyD");
  // Judged by where the player gets to, not by the clock: the software renderer these checks run on is slow, and
  // a slow frame slows the match down instead of skipping ahead.
  await expect.poll(() => playerX(page), { timeout: 20_000 }).toBeGreaterThan(before + 0.5);
  await page.keyboard.up("KeyD");
  expect(await page.evaluate(() => window.__sanNha.events().some((e) => e.type === "hit" && e.side === "A"))).toBe(true);
});

test("pausing with Esc stops the match and Tiếp tục resumes it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard scenario");
  await enterMatch(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Tạm dừng" })).toBeVisible();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect.poll(() => page.evaluate(() => window.__sanNha.screen())).toBe("match");
});

test("playing by touch: serve with Phông, move with the left thumb", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "touch scenario");
  await enterMatch(page);
  await expect(page.locator(".sn-pads")).toBeVisible();
  await page.getByRole("button", { name: "Phông" }).tap();
  await expect.poll(() => flying(page)).toBe("flying");

  const zone = page.locator(".sn-stick-zone");
  const before = await playerX(page);
  await zone.dispatchEvent("pointerdown", { pointerId: 5, pointerType: "touch", clientX: 90, clientY: 740 });
  await zone.dispatchEvent("pointermove", { pointerId: 5, pointerType: "touch", clientX: 140, clientY: 740 });
  // Judged by where the player gets to, not by the clock, as with the keyboard: on the CI runner half a second of
  // wall time was 0.4 m of running, not the 2 m it is on a machine that keeps its frame rate.
  await expect.poll(() => playerX(page), { timeout: 20_000 }).toBeGreaterThan(before + 0.5);
  await zone.dispatchEvent("pointerup", { pointerId: 5, pointerType: "touch", clientX: 140, clientY: 740 });
});

test("a whole match can be finished", async ({ page }) => {
  // A slow frame slows the match down instead of skipping ahead, so on a runner that draws in software the length
  // of this test is the number of frames a match takes. At 32× a frame carries up to two seconds of play; at 8× the
  // CI runner needed more than the 90 seconds it was given at 1920×1080.
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto("/?auto=1&speed=32&seed=7");
  await page.evaluate(() => window.__sanNha.start());
  await expect.poll(() => page.evaluate(() => window.__sanNha.screen()), { timeout: 180_000 }).toBe("result");
  await expect(page.getByRole("heading", { name: /Bạn thắng!|Bạn thua/ })).toBeVisible();
  expect(await page.evaluate(() => window.__sanNha.world()?.score.winner)).not.toBeNull();
  await expect(page.getByRole("link", { name: /Tìm kèo trên Badminton Hub/ })).toHaveAttribute("href", "/matches");
  expect(errors).toEqual([]);
});

test("rotating the phone during a match keeps the picture and the controls on screen", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "touch scenario");
  await enterMatch(page);
  await page.getByRole("button", { name: "Phông" }).tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  const canvas = await page.locator("canvas.sn-canvas").boundingBox();
  expect(canvas).toMatchObject({ x: 0, y: 0, width: 844, height: 390 });
  for (const name of ["Phông", "Bỏ nhỏ", "Ngang", "Đập"]) {
    const box = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(844);
    expect(box.y + box.height).toBeLessThanOrEqual(390);
  }
  const board = (await page.locator(".sn-board").boundingBox())!;
  const pads = (await page.locator(".sn-pads").boundingBox())!;
  expect(board.y + board.height).toBeLessThanOrEqual(pads.y);

  // On a screen this short, a board centred at the top would sit on the far player. Wherever they stand along
  // their baseline or at the net, head to feet must be clear of it.
  const covered = await page.evaluate((box) => {
    const hits: string[] = [];
    for (const z of [-6.6, -4, -1]) {
      for (const x of [-2.6, 0, 2.6]) {
        for (const y of [0, 0.9, 1.75]) {
          const at = window.__sanNha.project({ x, y, z });
          if (at && at.x > box.x - 4 && at.x < box.x + box.width + 4 && at.y > box.y - 4 && at.y < box.y + box.height + 4) hits.push(`${x},${y},${z}`);
        }
      }
    }
    return hits;
  }, board);
  expect(covered).toEqual([]);
});

test("the setup options can be changed with the arrow keys", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard scenario");
  await page.goto("/?debug=1&seed=7");
  await page.getByRole("button", { name: "Đánh nhanh" }).click();
  const easy = page.getByRole("radio", { name: "Dễ" });
  const normal = page.getByRole("radio", { name: "Vừa" });
  await expect(easy).toBeChecked();
  await easy.focus();
  await page.keyboard.press("ArrowRight");
  await expect(normal).toBeChecked();
  await page.keyboard.press("ArrowLeft");
  await expect(easy).toBeChecked();
});

test("a key press on a phone hides the touch controls only until the next touch", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "touch scenario");
  await enterMatch(page);
  await expect(page.locator(".sn-pads")).toBeVisible();
  await page.keyboard.press("KeyD");
  await expect(page.locator(".sn-pads")).toBeHidden();
  await page.touchscreen.tap(195, 300);
  await expect(page.locator(".sn-pads")).toBeVisible();
});
