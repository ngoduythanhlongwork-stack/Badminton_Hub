import { afterEach, expect, test, vi } from "vitest";
import { serverEnv } from "./env";

afterEach(() => vi.unstubAllEnvs());

test("an API_BASE_URL without a scheme is refused at start-up", () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(32));
  vi.stubEnv("API_BASE_URL", "api:5080");
  expect(() => serverEnv()).toThrow(/API_BASE_URL must be an http/);
});

test("refuses to start without SESSION_SECRET", () => {
  vi.stubEnv("SESSION_SECRET", "");
  expect(() => serverEnv()).toThrow(/SESSION_SECRET/);
});

test("refuses a SESSION_SECRET shorter than 32 characters", () => {
  vi.stubEnv("SESSION_SECRET", "too-short");
  expect(() => serverEnv()).toThrow(/at least 32/);
});

test("production requires API_BASE_URL", () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(32));
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("API_BASE_URL", "");
  expect(() => serverEnv()).toThrow(/API_BASE_URL/);
});

test("development defaults the API to localhost:5080", () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(32));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("API_BASE_URL", "");
  expect(serverEnv().apiBaseUrl).toBe("http://localhost:5080");
});
