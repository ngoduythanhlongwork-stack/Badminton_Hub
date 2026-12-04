import { test as base } from "@playwright/test";

/**
 * Every spec imports `test` from here. Each worker sends its own X-Forwarded-For so the API's
 * per-source limits (10 registrations an hour) count each worker separately; the run id keeps
 * repeated local runs inside the same hour apart. The API trusts the header only from
 * TRUSTED_PROXY_CIDRS=127.0.0.0/8, i.e. from the Next server.
 */
const runOctet = Number(process.env.E2E_RUN_OCTET ?? 1);

export const test = base.extend({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    await provide({ "x-forwarded-for": `198.18.${runOctet}.${testInfo.workerIndex + 1}` });
  },
});

export { expect } from "@playwright/test";
