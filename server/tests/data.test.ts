import { expect, test } from "vitest";
import { clean, load } from "../src/data.js";
import { analyze } from "../src/analytics.js";

const row = {
  service: " Auth ",
  region: "EU",
  date: "2026-10-01",
  requests: 1000,
  errors: 10,
  p95_ms: 100,
  cost_usd: 0.1,
};
const second = { ...row, date: "2026-10-02", service: "auth", cost_usd: 0.2 };
const dataset = load();

test("original file reconciles to 239 trusted service-days", () => {
  expect(dataset.quality.summary).toEqual({
    rawRecords: 241,
    expectedRecords: 240,
    acceptedRecords: 239,
    duplicatesRemoved: 1,
    quarantinedRecords: 1,
    missingLatencyValues: 2,
    unverifiedCosts: 1,
    missingRecords: 1,
    coveragePercentage: 99.58,
  });
  expect(dataset.quality.issues).toContainEqual(
    expect.objectContaining({
      type: "CONFLICTING_RECORD",
      originalValue: expect.objectContaining({
        service: "Payments-API",
        requests: 588035,
      }),
    }),
  );
  const payment = analyze(dataset, {
    service: "payments-api",
    startDate: "2026-10-19",
    endDate: "2026-10-19",
  });
  expect(payment.overview().totalRequests).toBe(95398);
});
test("exact duplicates are removed before normalized identity conflicts are resolved", () => {
  const data = clean([
    row,
    { ...row },
    { ...row, service: "auth", requests: 20 },
    second,
  ]);
  expect(data.metadata.services).toEqual(["auth"]);
  expect(data.quality.summary).toMatchObject({
    duplicatesRemoved: 1,
    quarantinedRecords: 2,
    acceptedRecords: 1,
  });
  expect(analyze(data, {}).trends()[0].requests).toBeNull();
});
test("invalid identity is quarantined and metrics are isolated", () => {
  const data = clean([
    { ...row, date: "2026-02-30" },
    { ...row, p95_ms: null, cost_usd: -10 },
    { ...second, errors: 1001 },
  ]);
  expect(data.quality.summary.quarantinedRecords).toBe(1);
  const a = analyze(data, {});
  expect(a.trends()[0]).toMatchObject({
    requests: 1000,
    errors: 10,
    p95Ms: null,
    costUsd: null,
  });
  expect(a.overview()).toMatchObject({
    totalRequests: 2000,
    totalErrors: 10,
    errorRate: 1,
    totalCost: 0.2,
  });
  expect(a.meta.isComplete).toBe(false);
});
test("rates weight traffic, money uses cents, and zero traffic has no rate", () => {
  const a = analyze(
    clean([row, { ...second, requests: 100, errors: 100 }]),
    {},
  );
  expect(a.overview()).toMatchObject({ errorRate: 10, totalCost: 0.3 });
  expect(
    analyze(clean([{ ...row, requests: 0, errors: 0 }]), {}).overview()
      .errorRate,
  ).toBeNull();
});
test("missing calendar day remains a gap and blocks false traffic alerts", () => {
  const data = clean([row, { ...second, date: "2026-10-03", requests: 100 }]);
  const a = analyze(data, { startDate: "2026-10-02" });
  expect(a.trends().map((t) => t.requests)).toEqual([null, 100]);
  expect(a.breakdown().insights).toEqual([]);
});
test("only comparisons with complete metrics survive", () => {
  const a = analyze(
    clean([
      { ...row, cost_usd: -1 },
      { ...second, errors: 30 },
    ]),
    { startDate: second.date },
  );
  expect(a.overview().comparisons.errorRate).toMatchObject({
    change: 2,
    unit: "percentagePoints",
  });
  expect(a.overview().comparisons.totalCost.change).toBeNull();
  expect(a.breakdown().insights.map((i) => i.type)).toEqual([
    "ERROR_RATE_INCREASE",
  ]);
});
test("detects traffic, latency, cost and reliability changes on arbitrary services", () => {
  const a = analyze(
    clean([
      { ...row, requests: 2000, errors: 100 },
      { ...second, p95_ms: 200 },
    ]),
    { startDate: second.date },
  );
  expect(
    a
      .breakdown()
      .insights.map((i) => i.type)
      .sort(),
  ).toEqual([
    "COST_INCREASE",
    "ERROR_RATE_DECREASE",
    "LATENCY_INCREASE",
    "TRAFFIC_DROP",
  ]);
});
test("latest week totals and search degradation match the supplied data", () => {
  const a = analyze(dataset, { startDate: "2026-10-24" });
  expect(a.overview()).toMatchObject({
    totalRequests: 10454127,
    totalErrors: 62655,
    errorRate: 0.5993,
    totalCost: 3974.71,
  });
  expect(a.overview().comparisons.errorRate.reason).toBe("Incomplete coverage");
  expect(a.breakdown().insights[0]).toMatchObject({
    service: "search",
    severity: "critical",
    type: "ERROR_RATE_INCREASE",
  });
  expect(
    a.breakdown().services.find((s) => s.service === "search"),
  ).toMatchObject({ totalErrors: 42156, peakP95Ms: 1389 });
  expect(a.trends()[0].p95Ms).toBeNull();
});

test("daily gaps name only the services missing each metric", () => {
  const days = analyze(dataset, {}).trends();
  expect(days[18].missingServices.requests).toEqual(["web-gateway"]);
  expect(days[8].missingServices.costUsd).toEqual(["search"]);
  expect(days[8].missingServices.requests).toEqual([]);
  expect(days[4].missingServices.p95Ms).toEqual(["media-resize"]);
  expect(
    analyze(dataset, { service: "ledger" }).trends()[18].missingServices
      .requests,
  ).toEqual([]);
});
