import { beforeEach, expect, test, vi } from "vitest";

const post = vi.fn();
const track = vi.fn(async () => true);
vi.mock("@/lib/api/client", () => ({ api: async () => ({ POST: post }) }));
vi.mock("@/lib/analytics/track", () => ({ track }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { joinMatch } = await import("./actions");

const MATCH = "0d4c6a1e-2b3f-4a5c-9d6e-7f8a9b0c1d2e";
const KEY = "5b0f7c1e-9a2d-4e3f-8b6a-1c2d3e4f5a6b";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

beforeEach(() => {
  post.mockReset();
  track.mockClear();
});

// Funnel (GL-07): the tap is JoinStarted, keyed by the join's Idempotency-Key, so a retry of the same
// intent is one event. Success is the API's JoinConfirmed, never reported from the web.
test("a join reports JoinStarted under its idempotency key", async () => {
  post.mockResolvedValue({ data: {}, response: new Response(null, { status: 201 }) });
  const result = await joinMatch({ ok: false } as never, form({ matchId: MATCH, key: KEY }));
  expect(result?.ok).toBe(true);
  expect(track).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenCalledWith({ eventType: "JoinStarted", matchId: MATCH, clientEventId: KEY });
});

test("a refused join still counts as started, and the refusal reaches the player", async () => {
  post.mockResolvedValue({
    error: { error: { code: "match_full", message: "Match is full." } },
    response: new Response(null, { status: 409 }),
  });
  const result = await joinMatch({ ok: false } as never, form({ matchId: MATCH, key: KEY }));
  expect(result?.ok).toBe(false);
  expect(track).toHaveBeenCalledWith({ eventType: "JoinStarted", matchId: MATCH, clientEventId: KEY });
});

test("a broken form reports nothing and joins nothing", async () => {
  await joinMatch({ ok: false } as never, form({ matchId: "not-a-match", key: KEY }));
  expect(track).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});
