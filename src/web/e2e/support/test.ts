import { test as base } from "@playwright/test";

/**
 * Every spec imports `test` from here. Each test sends its own X-Forwarded-For
 * (10.<run>.<worker>.<test in this worker>) so the API's per-source limits (10 registrations an
 * hour) count each test separately: per worker was not enough once a CI worker ran every F4 test.
 * The run id keeps repeated local runs inside the same hour apart. The API trusts the header only
 * from TRUSTED_PROXY_CIDRS=127.0.0.0/8, i.e. from the Next server.
 */
const runOctet = Number(process.env.E2E_RUN_OCTET ?? 1);
let testsInThisWorker = 0;

export const test = base.extend({
  extraHTTPHeaders: async ({}, provide, testInfo) => {
    testsInThisWorker += 1;
    const worker = (testInfo.workerIndex % 254) + 1;
    const slot = (testsInThisWorker % 254) + 1;
    await provide({ "x-forwarded-for": `10.${runOctet}.${worker}.${slot}` });
  },
});

export { expect } from "@playwright/test";
