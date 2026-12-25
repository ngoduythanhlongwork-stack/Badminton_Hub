/**
 * "Phân tích video": experimental movement analysis under the profile (D-28, ADR-022)
 *
 *   Access       TC1  Negative — A guest opening the analysis list is sent to log in and comes back to it
 *                TC2  Positive — The own profile links to "Phân tích video"; with nothing analysed, Tách waves
 *                               (hidden from screen readers) beside the one next step, which opens the new-analysis page
 *
 *   Result       TC3  Positive — An analysed doubles clip is listed with its format and length; opening it draws four
 *                               numbered tiles on the court and lists four people with the distance each one moved
 *                TC4  Positive — Choosing a person shows that person's numbers and remarks, not the previous person's,
 *                               and marks their tile on the court
 *                TC5  Positive — A person seen in half the clip carries the "kém tin cậy" remark with that share
 *                TC6  Boundary — A clip shorter than 30 seconds says its remarks lack grounds; a one-minute clip does not
 *                TC7  Positive — "Phát" moves the clock on and "Dừng" holds it
 *
 *   Shots        TC17 Positive — A person's shots are counted and listed with the time, who each one reached and how far
 *                               apart the two stood; someone with no shot read is told so
 *                TC18 Positive — Choosing a shot stops the clock on it and draws its flight and the shuttle on the court;
 *                               before the first shot the court shows neither
 *                TC19 Boundary — A result made before shots were read says so and counts none; a clip in which no shot
 *                               was found says that instead
 *
 *   Keeping      TC8  Positive — A person's new name shows in the list, the heading and after a reload
 *                TC9  Positive — Deleting asks first ("Giữ lại" keeps it); "Xóa hẳn" removes it and returns to the empty list
 *                TC10 Negative — Another account in the same browser neither lists nor opens the analysis
 *
 *   New          TC11 Negative — Continuing without a file, or with a file that is not a video, is refused in words
 *                               and stays on step 1
 *                TC14 Positive — A clip opens step 2 with four corner handles that move by keyboard; "Chọn video khác"
 *                               goes back to step 1
 *                TC15 Negative — Corners dragged across each other are refused in words and the clip is not read
 *                TC16 Negative — When the person detector cannot be loaded, the page says so and returns to step 2
 *
 *   Layout       TC12 Boundary — No horizontal scroll at 360px: the empty list, the new-analysis page, a result with
 *                               long names
 *                TC13 Positive — No serious or critical axe violations on those pages
 *
 * Analyses live in the browser's IndexedDB, so each test seeds its own there (`support/analysis.ts`) and the browser
 * context is thrown away afterwards: nothing is left behind. `fixtures/court.webm` is a four-second drawing of a
 * court made for these tests (no people in it). Finding real players and shots in a real clip needs the 20 MB
 * detector and is checked by hand, not here. Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) only to make the signed-in player.
 */
import path from "node:path";
import type { Page } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { doublesAnalysis, seedAnalysis } from "./support/analysis";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import { expect, test } from "./support/test";
import { AnalysisListPage, AnalysisResultPage, NewAnalysisPage } from "./pages/AnalysisPages";
import { LoginPage } from "./pages/AuthPages";
import { ProfilePage } from "./pages/PlayerPages";

const TITLE = "Đôi nam tối thứ Năm sân Kỳ Hòa";
const CLIP = path.join(__dirname, "fixtures", "court.webm");

async function login(page: Page, email: string, password: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(email, password);
  await page.waitForURL(/\/matches/);
}

/** A signed-in player on the analysis list, so the page is on the app's origin and can be seeded. */
async function signedIn(page: Page, displayName = "Trần Quốc Bảo") {
  const player = await createPlayer(page, displayName);
  await login(page, player.email, player.password);
  const list = new AnalysisListPage(page);
  await list.goto();
  await expect(list.heading()).toBeVisible();
  return { player, list };
}

test.describe("Access", () => {
  test("TC1 — Negative: a guest is sent to log in and returns to the analysis list", async ({ page }) => {
    const player = await createPlayer(page);
    await page.goto("/profile/analysis");
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile%2Fanalysis/);

    await new LoginPage(page).login(player.email, player.password);
    await expect(new AnalysisListPage(page).heading()).toBeVisible();
  });

  test("TC2 — Positive: the profile links to the analysis, and the empty list has Tách beside one next step", async ({ page }) => {
    const player = await createPlayer(page);
    await login(page, player.email, player.password);
    await new ProfilePage(page).goto();
    await page.getByRole("main").getByRole("link", { name: "Phân tích video", exact: true }).click();

    const list = new AnalysisListPage(page);
    await expect(list.heading()).toBeVisible();
    await expect(list.emptyPanel()).toContainText("Chưa có video nào được phân tích");
    await expect(list.emptyMascot()).toHaveAttribute("aria-hidden", "true");
    await expect(list.startLink()).toHaveCount(1);

    await list.startLink().click();
    await expect(new NewAnalysisPage(page).step()).toHaveText("Bước 1 trên 3: Chọn video");
  });
});

test.describe("Result", () => {
  test("TC3 — Positive: an analysed doubles clip is listed and opens with four people on the court", async ({ page }) => {
    const { player, list } = await signedIn(page);
    await seedAnalysis(page, doublesAnalysis(player.accountId));
    await list.goto();

    await expect(list.emptyPanel()).toHaveCount(0);
    await expect(list.item(TITLE)).toContainText("Đánh đôi · đã đọc 1:00");
    await list.open(TITLE);

    const result = new AnalysisResultPage(page);
    await expect(result.title(TITLE)).toBeVisible();
    await expect(result.courtTiles()).toHaveCount(4);
    await expect(result.playerRows()).toHaveCount(4);
    // Người 1 paces 0.4 m in each of 300 steps; Người 2 never moves.
    await expect(result.playerRow("Người 1")).toContainText("120 m");
    await expect(result.playerRow("Người 1")).toContainText("Sân gần máy quay, bên trái lúc bắt đầu");
    await expect(result.playerRow("Người 2")).toContainText("0 m");
    await expect(result.playerRow("Người 3")).toContainText("Sân bên kia lưới, bên trái lúc bắt đầu");

    // Left and right mean the drawing's left and right on both sides of the net: the person listed
    // and drawn on the left beyond the net reads as on the left.
    await result.choose("Người 3");
    await expect(result.measure("Bên trái · Bên phải")).toHaveText("100% · 0%");
    await expect(result.remark("Giữ nửa sân bên trái")).toBeVisible();
  });

  test("TC4 — Positive: choosing a person shows that person's numbers and remarks", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    // The first person is chosen to begin with: the one pacing the baseline.
    await expect(result.detail().getByRole("heading", { name: "Người 1" })).toBeVisible();
    await expect(result.playerRow("Người 1")).toHaveAttribute("aria-pressed", "true");
    await expect(result.measure("Quãng đường di chuyển")).toHaveText("120 m");
    await expect(result.measure("Tốc độ khi di chuyển")).toHaveText("2,0 m/giây");
    await expect(result.measure("Sát lưới · Giữa sân · Cuối sân")).toHaveText("0% · 0% · 100%");
    await expect(result.remark("Ở cuối sân nhiều")).toContainText("100% thời gian");
    await expect(result.chosenCourtTile()).toHaveAttribute("data-player-tile", "1");

    await result.choose("Người 2");
    await expect(result.detail().getByRole("heading", { name: "Người 2" })).toBeVisible();
    await expect(result.playerRow("Người 2")).toHaveAttribute("aria-pressed", "true");
    await expect(result.playerRow("Người 1")).toHaveAttribute("aria-pressed", "false");
    await expect(result.measure("Quãng đường di chuyển")).toHaveText("0 m");
    await expect(result.measure("Sát lưới · Giữa sân · Cuối sân")).toHaveText("100% · 0% · 0%");
    await expect(result.remark("Chơi sát lưới nhiều")).toBeVisible();
    await expect(result.remark("Ở cuối sân nhiều")).toHaveCount(0);
    await expect(result.chosenCourtTile()).toHaveAttribute("data-player-tile", "2");
  });

  test("TC5 — Positive: a person seen in half the clip is marked as less reliable", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    await expect(result.remark("Số liệu của người này kém tin cậy")).toHaveCount(0);
    await result.choose("Người 4");
    await expect(result.measure("Nhìn thấy trong video")).toHaveText("50%");
    await expect(result.remark("Số liệu của người này kém tin cậy")).toContainText("50% thời gian");
  });

  test("TC6 — Boundary: a clip under 30 seconds says its remarks lack grounds", async ({ page }) => {
    const { player } = await signedIn(page);
    const long = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const short = await seedAnalysis(page, doublesAnalysis(player.accountId, { title: "Một pha cầu ngắn", duration: 29 }));
    const result = new AnalysisResultPage(page);

    await result.goto(short.id);
    await expect(result.shortClipNote()).toContainText("chỉ dài 0:29");

    await result.goto(long.id);
    await expect(result.title(TITLE)).toBeVisible();
    await expect(result.shortClipNote()).toHaveCount(0);
  });

  test("TC7 — Positive: playing moves the clock and stopping holds it", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    await expect(result.timeSlider()).toHaveAttribute("aria-valuetext", "0:00 trên 1:00");
    await result.playButton().click();
    await expect(result.playButton()).toHaveText("Dừng");
    await expect(result.timeSlider()).not.toHaveAttribute("aria-valuetext", "0:00 trên 1:00", { timeout: 10_000 });

    await result.playButton().click();
    await expect(result.playButton()).toHaveText("Phát");
    const held = await result.timeSlider().getAttribute("aria-valuetext");
    await page.waitForTimeout(1500);
    await expect(result.timeSlider()).toHaveAttribute("aria-valuetext", held!);
  });
});

test.describe("Shots", () => {
  test("TC17 — Positive: a person's shots are counted and listed", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    // Người 1 is chosen to begin with, and no shot of theirs was read.
    await expect(result.measure("Cú đánh nhận ra được")).toHaveText("0");
    await expect(result.noShots()).toHaveText("Chưa nhận ra được cú đánh nào của Người 1.");
    await expect(result.shots()).toHaveCount(0);

    await result.choose("Người 3");
    await expect(result.measure("Cú đánh nhận ra được")).toHaveText("2");
    await expect(result.shots()).toHaveCount(2);
    // Người 3 stands at (1.5, 9.0) and Người 2 at (4.5, 5.5): 4.6 m apart.
    await expect(result.shots().first()).toContainText("0:02");
    await expect(result.shots().first()).toContainText("tới Người 2");
    await expect(result.shots().first()).toContainText("4,6 m");
    await expect(result.shots().last()).toContainText("0:20");

    // The shot that reaches the pacing player is measured to where they were when it arrived.
    await result.choose("Người 4");
    await expect(result.shots()).toHaveCount(1);
    await expect(result.shots().first()).toContainText("tới Người 1");
    await expect(result.shots().first()).toContainText("11,9 m");
  });

  test("TC18 — Positive: choosing a shot shows it on the court", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    await expect(result.courtTiles()).toHaveCount(4);
    await expect(result.courtFlights()).toHaveCount(0);
    await expect(result.courtShuttle()).toHaveCount(0);

    await result.choose("Người 3");
    await result.shots().last().click();
    await expect(result.timeSlider()).toHaveAttribute("aria-valuetext", "0:20 trên 1:00");
    await expect(result.playButton()).toHaveText("Phát");
    await expect(result.courtFlights()).toHaveCount(1);
    await expect(result.courtShuttle()).toHaveCount(1);

    // Two shots a second apart: both flights are on the court, and one shuttle.
    await result.choose("Người 2");
    await result.shots().first().click();
    await expect(result.timeSlider()).toHaveAttribute("aria-valuetext", "0:03 trên 1:00");
    await expect(result.courtFlights()).toHaveCount(2);
    await expect(result.courtShuttle()).toHaveCount(1);
  });

  test("TC19 — Boundary: a result without shots says why", async ({ page }) => {
    const { player } = await signedIn(page);
    const old = await seedAnalysis(page, doublesAnalysis(player.accountId, { title: "Trước khi có đường cầu", shots: undefined }));
    const empty = await seedAnalysis(page, doublesAnalysis(player.accountId, { title: "Không thấy cú nào", shots: [] }));
    const result = new AnalysisResultPage(page);

    await result.goto(old.id);
    await expect(result.title("Trước khi có đường cầu")).toBeVisible();
    await expect(result.shotsUnread()).toContainText("Thử phân tích lại video");
    await expect(result.measure("Cú đánh nhận ra được")).toHaveCount(0);
    await expect(result.shots()).toHaveCount(0);

    await result.goto(empty.id);
    await expect(result.title("Không thấy cú nào")).toBeVisible();
    await expect(result.noShots()).toHaveText("Không nhận ra được cú đánh nào trong video này.");
    await expect(result.measure("Cú đánh nhận ra được")).toHaveText("0");
    await expect(result.shotsUnread()).toHaveCount(0);
  });
});

test.describe("Keeping", () => {
  test("TC8 — Positive: a person's new name is kept", async ({ page }) => {
    const { player } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    await result.choose("Người 2");
    await result.rename("Anh Tuấn");
    await expect(result.renamed()).toBeVisible();
    await expect(result.playerRow("Anh Tuấn")).toHaveAttribute("aria-pressed", "true");
    await expect(result.detail().getByRole("heading", { name: "Anh Tuấn" })).toBeVisible();

    await page.reload();
    await expect(result.playerRow("Anh Tuấn")).toBeVisible();
    await expect(result.playerRow("Người 2")).toHaveCount(0);
  });

  test("TC9 — Positive: deleting asks first, then returns to the empty list", async ({ page }) => {
    const { player, list } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId));
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);

    await result.startDeleteThenKeep();
    await page.reload();
    await expect(result.title(TITLE)).toBeVisible();

    await result.delete();
    await expect(list.emptyPanel()).toBeVisible();
    await result.goto(analysis.id);
    await expect(result.notFound()).toBeVisible();
  });

  test("TC10 — Negative: another account in the same browser cannot see the analysis", async ({ page }) => {
    const { list } = await signedIn(page);
    const analysis = await seedAnalysis(page, doublesAnalysis("00000000-0000-4000-8000-000000000001"));

    await list.goto();
    await expect(list.emptyPanel()).toBeVisible();
    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);
    await expect(result.notFound()).toBeVisible();
  });
});

test.describe("New", () => {
  test("TC11 — Negative: no file, or a file that is not a video, is refused in words", async ({ page }) => {
    await signedIn(page);
    const fresh = new NewAnalysisPage(page);
    await fresh.goto();

    await expect(fresh.chosenFile()).toHaveText("Chưa chọn tệp nào");
    await fresh.continue();
    await expect(fresh.alert()).toHaveText("Chọn một video trước khi tiếp tục.");

    await fresh.chooseFile({ name: "bang-diem.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
    await expect(fresh.chosenFile()).toHaveText("bang-diem.pdf");
    await fresh.continue();
    await expect(fresh.alert()).toHaveText("Tệp này không phải video. Chọn một tệp MP4, MOV hoặc WebM.");
    await expect(fresh.step()).toHaveText("Bước 1 trên 3: Chọn video");
  });
});

test.describe("Marking and reading", () => {
  async function onStepTwo(page: Page) {
    await signedIn(page);
    const fresh = new NewAnalysisPage(page);
    await fresh.goto();
    await fresh.chooseFile(CLIP);
    await fresh.continue();
    await expect(fresh.step()).toHaveText("Bước 2 trên 3: Đánh dấu bốn góc sân");
    await expect(fresh.corners()).toHaveCount(4);
    return fresh;
  }

  test("TC14 — Positive: a clip opens the marking step, corners move by keyboard, and another clip can be chosen", async ({ page }) => {
    const fresh = await onStepTwo(page);

    const corner = fresh.corner("gần máy quay, bên trái");
    const before = (await corner.boundingBox())!;
    await fresh.nudgeCorner("gần máy quay, bên trái", "ArrowRight");
    await fresh.nudgeCorner("gần máy quay, bên trái", "ArrowUp");
    const after = (await corner.boundingBox())!;
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.y).toBeLessThan(before.y);

    await fresh.chooseAnother();
    await expect(fresh.step()).toHaveText("Bước 1 trên 3: Chọn video");
    await expect(fresh.chosenFile()).toHaveText("Chưa chọn tệp nào");
  });

  test("TC15 — Negative: corners dragged across each other are refused in words", async ({ page }) => {
    const fresh = await onStepTwo(page);

    // The near-left corner dropped to the right of the near-right one: the court would be mirrored.
    await fresh.dragCorner("gần máy quay, bên trái", 0.95, 0.9);
    await fresh.start();
    await expect(fresh.alert()).toContainText("Bốn điểm đang chéo nhau");
    await expect(fresh.step()).toHaveText("Bước 2 trên 3: Đánh dấu bốn góc sân");
  });

  test("TC16 — Negative: without the person detector the page says so and returns to marking", async ({ page }) => {
    await page.route("**/models/**", (route) => route.fulfill({ status: 404, body: "" }));
    const fresh = await onStepTwo(page);

    await fresh.start();
    await expect(fresh.alert()).toContainText("Chưa tải được bộ nhận diện người chơi");
    await expect(fresh.step()).toHaveText("Bước 2 trên 3: Đánh dấu bốn góc sân");
    await expect(fresh.corners()).toHaveCount(4);
  });
});

test.describe("Layout", () => {
  const LONG = {
    title: "Giao lưu đôi nam nữ cuối tuần sân Phú Thọ quay bằng điện thoại đặt trên ghế trọng tài",
    names: ["Nguyễn Thị Phương Thảo Nguyên", "Trần Lê Hoàng Minh Khôi", "Người 3", "Người 4"],
  };

  test("TC12 — Boundary: no horizontal scroll at 360px", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    const { player, list } = await signedIn(page);
    await expect(list.emptyPanel()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await new NewAnalysisPage(page).goto();
    await expectNoHorizontalOverflow(page);

    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId, LONG));
    await list.goto();
    await expect(list.item("Giao lưu đôi nam nữ")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);
    await expect(result.playerRows()).toHaveCount(4);
    await expectNoHorizontalOverflow(page);
    // A shot row carries the long name of whoever the shot reached.
    await result.choose("Người 3");
    await expect(result.shots().first()).toContainText("Trần Lê Hoàng Minh Khôi");
    await expectNoHorizontalOverflow(page);
  });

  test("TC13 — Positive: no serious or critical axe violations", async ({ page }) => {
    const { player, list } = await signedIn(page);
    await expect(list.emptyPanel()).toBeVisible();
    expect(await blockingA11yViolations(page), "empty list").toEqual([]);

    await new NewAnalysisPage(page).goto();
    expect(await blockingA11yViolations(page), "new analysis").toEqual([]);

    const analysis = await seedAnalysis(page, doublesAnalysis(player.accountId, LONG));
    await list.goto();
    await expect(list.item("Giao lưu đôi nam nữ")).toBeVisible();
    expect(await blockingA11yViolations(page), "list").toEqual([]);

    const result = new AnalysisResultPage(page);
    await result.goto(analysis.id);
    await expect(result.playerRows()).toHaveCount(4);
    expect(await blockingA11yViolations(page), "result").toEqual([]);
    await result.choose("Người 3");
    await expect(result.shots()).toHaveCount(2);
    expect(await blockingA11yViolations(page), "result with shots").toEqual([]);
  });
});
