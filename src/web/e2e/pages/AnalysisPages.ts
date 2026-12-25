import type { Locator, Page } from "@playwright/test";

/** Page Objects for the experimental video analysis under the profile (D-28). Tests use semantic actions only. */

export class AnalysisListPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/profile/analysis");
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1, name: "Phân tích video", exact: true });
  }

  emptyPanel(): Locator {
    return this.page.getByTestId("analysis-empty");
  }

  /** Tách beside the empty page's one next step. */
  emptyMascot(): Locator {
    return this.emptyPanel().locator('[data-mascot="wave"]');
  }

  startLink(): Locator {
    return this.page.getByRole("main").getByRole("link", { name: /^Phân tích video( mới)?$/ });
  }

  item(title: string): Locator {
    return this.page.getByRole("main").getByRole("link", { name: new RegExp(title) });
  }

  async open(title: string): Promise<void> {
    await this.item(title).click();
    await this.page.waitForURL(/\/profile\/analysis\/[^/]+$/);
  }
}

export class NewAnalysisPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/profile/analysis/new");
  }

  step(): Locator {
    return this.page.getByText(/^Bước \d trên 3:/);
  }

  /** A path to a file on disk, or a file made up in the test. */
  async chooseFile(file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
    await this.page.getByLabel("Video quay trận").setInputFiles(file);
  }

  /** One of the four handles of step 2, by the corner it stands for ("gần máy quay, bên trái", …). */
  corner(place: string): Locator {
    return this.page.getByRole("button", { name: new RegExp(`^Góc sân ${place}\\.`) });
  }

  corners(): Locator {
    return this.page.getByRole("button", { name: /^Góc sân / });
  }

  /** Drags a corner handle to a point given as shares of the video's width and height. */
  async dragCorner(place: string, x: number, y: number): Promise<void> {
    // The mouse works in viewport coordinates and does not scroll: bring the handle on screen first.
    await this.corner(place).scrollIntoViewIfNeeded();
    const handle = await this.corner(place).boundingBox();
    const stage = await this.page.locator("video").boundingBox();
    if (!handle || !stage) throw new Error("the marking step is not on screen");
    await this.page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await this.page.mouse.down();
    await this.page.mouse.move(stage.x + x * stage.width, stage.y + y * stage.height, { steps: 6 });
    await this.page.mouse.up();
  }

  async nudgeCorner(place: string, key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"): Promise<void> {
    await this.corner(place).press(`Shift+${key}`);
  }

  async start(): Promise<void> {
    await this.page.getByRole("button", { name: "Bắt đầu phân tích" }).click();
  }

  async chooseAnother(): Promise<void> {
    await this.page.getByRole("button", { name: "Chọn video khác" }).click();
  }

  chosenFile(): Locator {
    return this.page.getByTestId("chosen-file");
  }

  async continue(): Promise<void> {
    await this.page.getByRole("button", { name: "Tiếp tục" }).click();
  }

  // Scoped to <main>: Next's route announcer is also role="alert".
  alert(): Locator {
    return this.page.getByRole("main").getByRole("alert");
  }
}

export class AnalysisResultPage {
  constructor(private readonly page: Page) {}

  async goto(id: string): Promise<void> {
    await this.page.goto(`/profile/analysis/${id}`);
  }

  title(name: string): Locator {
    return this.page.getByRole("heading", { level: 1, name, exact: true });
  }

  /** The numbered tiles on the drawn court: decoration for the list beside it, so found by attribute. */
  courtTiles(): Locator {
    return this.page.locator("[data-player-tile]");
  }

  chosenCourtTile(): Locator {
    return this.page.locator("[data-player-tile][data-chosen]");
  }

  playerRows(): Locator {
    return this.page.getByRole("region", { name: "Thông số từng người" }).getByRole("button");
  }

  playerRow(name: string): Locator {
    return this.playerRows().filter({ hasText: name });
  }

  async choose(name: string): Promise<void> {
    await this.playerRow(name).click();
  }

  /** The chosen player's numbers and remarks. */
  detail(): Locator {
    return this.page.locator("#player-detail");
  }

  measure(term: string): Locator {
    return this.detail().locator("dl > div").filter({ hasText: term }).locator("dd");
  }

  remark(title: string): Locator {
    return this.detail().getByRole("listitem").filter({ hasText: title });
  }

  /** The chosen player's shots, each a button that shows the shot on the court. */
  shots(): Locator {
    return this.page.getByTestId("shot-list").getByRole("button");
  }

  /** Said in place of the list: shots were never read for this clip, or none were found. */
  shotsUnread(): Locator {
    return this.page.getByTestId("shots-unread");
  }

  noShots(): Locator {
    return this.page.getByTestId("shots-none");
  }

  /** The shots drawn on the court right now, and the shuttle in flight: decoration for the list, so found by attribute. */
  courtFlights(): Locator {
    return this.page.locator("[data-flight]");
  }

  courtShuttle(): Locator {
    return this.page.locator("[data-shuttle]");
  }

  shortClipNote(): Locator {
    return this.page.getByTestId("short-clip-note");
  }

  playButton(): Locator {
    return this.page.getByRole("button", { name: /^(Phát|Dừng)$/ });
  }

  timeSlider(): Locator {
    return this.page.getByRole("slider", { name: "Thời điểm trong video" });
  }

  async rename(name: string): Promise<void> {
    await this.page.getByLabel("Tên người này trong video").fill(name);
    await this.page.getByRole("button", { name: "Lưu tên" }).click();
  }

  renamed(): Locator {
    return this.page.getByText("Đã lưu tên.");
  }

  async delete(): Promise<void> {
    await this.page.getByRole("button", { name: "Xóa phân tích này" }).click();
    await this.page.getByRole("button", { name: "Xóa hẳn" }).click();
  }

  async startDeleteThenKeep(): Promise<void> {
    await this.page.getByRole("button", { name: "Xóa phân tích này" }).click();
    await this.page.getByRole("button", { name: "Giữ lại" }).click();
  }

  notFound(): Locator {
    return this.page.getByRole("heading", { level: 1, name: "Không tìm thấy phân tích này" });
  }
}
