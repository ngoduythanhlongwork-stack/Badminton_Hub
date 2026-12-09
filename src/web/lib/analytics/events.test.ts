import { expect, test } from "vitest";
import { parseViewEvent, searchSessionFor } from "./events";

const SESSION = "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f";
const MATCH = "0d4c6a1e-2b3f-4a5c-9d6e-7f8a9b0c1d2e";
const fresh = () => "11111111-2222-4333-8444-555555555555";

// D-24: a search session lasts while the player keeps looking; search -> detail is counted within one session.
test("a search continues the current session and keeps it alive", () => {
  expect(searchSessionFor("SearchSubmitted", SESSION, fresh)).toEqual({ id: SESSION, keep: true });
});

test("a search with no session starts one", () => {
  expect(searchSessionFor("SearchSubmitted", undefined, fresh)).toEqual({ id: fresh(), keep: true });
});

test("a detail view inside a session counts toward that session and keeps it alive", () => {
  expect(searchSessionFor("MatchDetailViewed", SESSION, fresh)).toEqual({ id: SESSION, keep: true });
  expect(searchSessionFor("JoinStarted", SESSION, fresh)).toEqual({ id: SESSION, keep: true });
});

// A shared link opened cold is not a search: it gets an id of its own so it never inflates search -> detail.
test("a detail view without a search gets a one-off id and starts no session", () => {
  expect(searchSessionFor("MatchDetailViewed", undefined, fresh)).toEqual({ id: fresh(), keep: false });
});

test("a cookie that is not a uuid is ignored", () => {
  expect(searchSessionFor("SearchSubmitted", "<script>", fresh)).toEqual({ id: fresh(), keep: true });
  expect(searchSessionFor("MatchDetailViewed", "", fresh)).toEqual({ id: fresh(), keep: false });
});

test("the browser may report the two views and nothing else", () => {
  expect(parseViewEvent({ eventType: "SearchSubmitted", clientEventId: "a1" })).toEqual({
    eventType: "SearchSubmitted",
    clientEventId: "a1",
  });
  expect(parseViewEvent({ eventType: "MatchDetailViewed", matchId: MATCH, clientEventId: "a2" })).toEqual({
    eventType: "MatchDetailViewed",
    matchId: MATCH,
    clientEventId: "a2",
  });
  // A join is reported by the join action with its idempotency key, so a retry is one event (GL-07 BR03).
  expect(parseViewEvent({ eventType: "JoinStarted", matchId: MATCH, clientEventId: "a3" })).toBeNull();
  // Outcomes come from the API's own records, never from the browser (GL-07 BR01).
  expect(parseViewEvent({ eventType: "JoinConfirmed", matchId: MATCH, clientEventId: "a4" })).toBeNull();
});

test("a view is refused without what the API needs", () => {
  expect(parseViewEvent({ eventType: "MatchDetailViewed", clientEventId: "a1" })).toBeNull();
  expect(parseViewEvent({ eventType: "MatchDetailViewed", matchId: "not-a-uuid", clientEventId: "a1" })).toBeNull();
  expect(parseViewEvent({ eventType: "SearchSubmitted", clientEventId: "" })).toBeNull();
  expect(parseViewEvent({ eventType: "SearchSubmitted", clientEventId: "x".repeat(129) })).toBeNull();
  expect(parseViewEvent(null)).toBeNull();
  expect(parseViewEvent("SearchSubmitted")).toBeNull();
});

test("a search carries no match id even if one is sent", () => {
  expect(parseViewEvent({ eventType: "SearchSubmitted", matchId: MATCH, clientEventId: "a1" })).toEqual({
    eventType: "SearchSubmitted",
    clientEventId: "a1",
  });
});
