import { once } from "node:events";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { load, type Dataset } from "../src/data.js";

async function listen(data: Dataset | null) {
  const server = createApp(data).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No HTTP address");
  return { server, url: "http://127.0.0.1:" + address.port };
}
let api: Awaited<ReturnType<typeof listen>>;
beforeAll(async () => {
  api = await listen(load());
});
afterAll(() => {
  api?.server.close();
});
async function get(path: string, status = 200) {
  const response = await fetch(api.url + path);
  expect(response.status).toBe(status);
  return response.json();
}
test("health, metadata and quality report", async () => {
  expect((await get("/health")).records).toBe(239);
  expect((await get("/api/v1/metadata")).data.services).toHaveLength(8);
  expect((await get("/api/v1/data-quality")).data.issues).toHaveLength(6);
});
test("inclusive filters and normalized names work across endpoints", async () => {
  const query =
    "?service=SEARCH&region=ap-southeast-1&startDate=2026-10-24&endDate=2026-10-30";
  expect((await get("/api/v1/overview" + query)).data.totalRequests).toBe(
    1564182,
  );
  expect((await get("/api/v1/services" + query)).data).toHaveLength(1);
  const trends = (await get("/api/v1/trends" + query)).data;
  expect(trends).toHaveLength(7);
  expect(trends[6].p95Ms).toBe(1389);
  expect(
    (await get("/api/v1/insights" + query)).data.map(
      (i: { type: string }) => i.type,
    ),
  ).toEqual(["ERROR_RATE_INCREASE", "LATENCY_INCREASE"]);
});
test("valid but unmatched filters return no observations", async () => {
  const query = "?service=search&region=eu-west-1";
  expect((await get("/api/v1/services" + query)).data).toEqual([]);
  expect((await get("/api/v1/overview" + query)).data.totalCost).toBeNull();
});
test.each([
  "service=missing",
  "region=unknown",
  "startDate=bad",
  "startDate=2026-10-25&endDate=2026-10-02",
  "service=search&service=ledger",
  "startDate=2026-09-30",
])("rejects %s", async (query) => {
  expect((await get("/api/v1/trends?" + query, 400)).error.code).toBeTruthy();
});
test("unknown route returns 404", async () => {
  await get("/unknown", 404);
});
test("missing dataset returns 503", async () => {
  const unavailable = await listen(null);
  try {
    expect((await fetch(unavailable.url + "/health")).status).toBe(503);
  } finally {
    unavailable.server.close();
  }
});
