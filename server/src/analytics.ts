import type {
  Comparison,
  Coverage,
  Filters,
  Insight,
  Overview,
  ServiceSummary,
  Totals,
  Trend,
} from "@id8devhub/shared";
import { day, type Dataset, type Slot } from "./data.js";

const round = (n: number) => Math.round(n * 10000) / 10000;
function sum(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
function percentage(n: number | null, d: number | null) {
  return n == null || !d ? null : round((n / d) * 100);
}
function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return (values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2;
}

export function summarize(slots: Slot[]) {
  const rows = slots.flatMap((s) => s.value ?? []);
  const values = (field: keyof Coverage["missing"]) =>
    rows.flatMap((r) => r[field] ?? []);
  const requests = values("requests"),
    errors = values("errors");
  const costs = values("costUsd"),
    latency = values("p95Ms");
  const paired = rows.filter((r) => r.requests != null && r.errors != null);
  const cents = sum(costs.map((v) => Math.round(v * 100)));
  const totals: Totals = {
    totalRequests: sum(requests),
    totalErrors: sum(errors),
    errorRate: percentage(
      sum(paired.map((r) => r.errors!)),
      sum(paired.map((r) => r.requests!)),
    ),
    totalCost: cents == null ? null : cents / 100,
  };
  const missing = {
    requests: slots.length - requests.length,
    errors: slots.length - errors.length,
    costUsd: slots.length - costs.length,
    p95Ms: slots.length - latency.length,
  };
  return { totals, missing, latency, rows, expected: slots.length };
}
type Summary = ReturnType<typeof summarize>;
function compare(
  metric: keyof Totals,
  now: Summary,
  before: Summary,
): Comparison {
  const value = now.totals[metric],
    previousValue = before.totals[metric];
  const rate = metric === "errorRate";
  const unit = rate ? "percentagePoints" : "percent";
  const incomplete = ({ missing: m }: Summary) =>
    ({
      totalRequests: m.requests,
      totalErrors: m.errors,
      errorRate: m.errors + m.requests,
      totalCost: m.costUsd,
    })[metric];
  const reason =
    !now.expected || now.expected !== before.expected
      ? "Period unavailable"
      : incomplete(now) || incomplete(before)
        ? "Incomplete coverage"
        : value == null || previousValue == null
          ? "Undefined metric"
          : !rate && previousValue === 0
            ? "Zero baseline"
            : null;
  if (reason || value == null || previousValue == null)
    return { unit, previousValue: null, change: null, reason };
  return {
    unit,
    previousValue,
    change: round(
      rate ? value - previousValue : (value / previousValue - 1) * 100,
    ),
    reason: null,
  };
}
function overview(now: Summary, before: Summary): Overview {
  return {
    ...now.totals,
    comparisons: {
      totalRequests: compare("totalRequests", now, before),
      totalErrors: compare("totalErrors", now, before),
      errorRate: compare("errorRate", now, before),
      totalCost: compare("totalCost", now, before),
    },
  };
}

const priorities = { critical: 0, warning: 1, improvement: 2 };
function detect(
  service: string,
  now: Summary,
  before: Summary,
  share: number | null,
  multiple: boolean,
) {
  const alerts: Insight[] = [];
  const { comparisons, errorRate, totalRequests, totalCost } = overview(
    now,
    before,
  );
  function add(
    type: string,
    title: string,
    currentValue: number,
    previousValue: number | null,
    unit: Insight["unit"],
    severity: Insight["severity"] = "warning",
  ) {
    const format = (value: number) =>
      value.toFixed(2) + (unit === "percent" ? "%" : " " + unit);
    const description =
      previousValue == null
        ? format(currentValue) + " of recorded errors."
        : "Previous period: " +
          format(previousValue) +
          ". Selected period: " +
          format(currentValue) +
          ".";
    alerts.push({
      type,
      service,
      severity,
      title,
      currentValue,
      previousValue,
      unit,
      description,
    });
  }
  const rate = comparisons.errorRate;
  if (
    rate.change != null &&
    errorRate != null &&
    (totalRequests ?? 0) >= 1000 &&
    (before.totals.totalRequests ?? 0) >= 1000
  ) {
    if (rate.change >= 0.5) {
      const critical = rate.change >= 1 && errorRate >= 2 * rate.previousValue!;
      add(
        "ERROR_RATE_INCREASE",
        "Error rate increased",
        errorRate,
        rate.previousValue,
        "percent",
        critical ? "critical" : "warning",
      );
    } else if (rate.change <= -0.5) {
      add(
        "ERROR_RATE_DECREASE",
        "Error rate improved",
        errorRate,
        rate.previousValue,
        "percent",
        "improvement",
      );
    }
  }
  if ((comparisons.totalRequests.change ?? 0) < -30)
    add(
      "TRAFFIC_DROP",
      "Traffic declined",
      totalRequests!,
      comparisons.totalRequests.previousValue,
      "requests",
    );
  if ((comparisons.totalCost.change ?? 0) > 25)
    add(
      "COST_INCREASE",
      "Spending increased",
      totalCost!,
      comparisons.totalCost.previousValue,
      "usd",
    );
  const current = median(now.latency),
    previous = median(before.latency);
  if (
    now.expected === before.expected &&
    !now.missing.p95Ms &&
    !before.missing.p95Ms &&
    previous &&
    current != null &&
    current > 1.5 * previous
  )
    add(
      "LATENCY_INCREASE",
      "Median daily P95 increased",
      current,
      previous,
      "ms",
    );
  if (multiple && share != null && share > 50)
    add(
      "HIGH_ERROR_CONTRIBUTION",
      "Majority of recorded errors",
      share,
      null,
      "percent",
    );
  return alerts.sort((a, b) => priorities[a.severity] - priorities[b.severity]);
}

export function analyze(dataset: Dataset, filters: Filters) {
  const { min, max } = dataset.metadata.dateRange;
  const { startDate = min, endDate = max, service, region } = filters;
  const matching = dataset.slots.filter(
    (s) =>
      (!service || s.service === service) && (!region || s.region === region),
  );
  const selected = matching.filter(
    (s) => s.date >= startDate && s.date <= endDate,
  );
  const start = Date.parse(startDate);
  const previousStart = start - (Date.parse(endDate) - start + day);
  const prior = matching.filter(
    (s) => s.date < startDate && Date.parse(s.date) >= previousStart,
  );
  const now = summarize(selected);
  const meta: Coverage = {
    startDate,
    endDate,
    expectedRecords: now.expected,
    availableRecords: now.rows.length,
    isComplete: now.expected > 0 && !Object.values(now.missing).some(Boolean),
    missing: now.missing,
  };
  function trends(): Trend[] {
    return [...new Set(selected.map((s) => s.date))].sort().map((date) => {
      const daily = selected.filter((s) => s.date === date);
      const { totals, missing } = summarize(daily);
      const absent = (key: keyof Coverage["missing"]) =>
        daily.filter((s) => s.value?.[key] == null).map((s) => s.service);
      return {
        date,
        missingServices: {
          requests: absent("requests"),
          errors: absent("errors"),
          costUsd: absent("costUsd"),
          p95Ms: absent("p95Ms"),
        },
        missing,
        requests: totals.totalRequests,
        errors: totals.totalErrors,
        costUsd: totals.totalCost,
        errorRate: totals.errorRate,
        p95Ms: daily.length === 1 ? (daily[0].value?.p95Ms ?? null) : null,
        latencyByService: Object.fromEntries(
          daily.map((s) => [s.service, s.value?.p95Ms ?? null]),
        ),
      };
    });
  }
  function breakdown() {
    const services: ServiceSummary[] = [],
      insights: Insight[] = [];
    const pairs = new Map(
      selected.map((s) => [JSON.stringify([s.service, s.region]), s]),
    );
    for (const { service, region } of pairs.values()) {
      const matches = (s: Slot) => s.service === service && s.region === region;
      const part = summarize(selected.filter(matches));
      const share = now.missing.errors
        ? null
        : percentage(part.totals.totalErrors, now.totals.totalErrors);
      const alerts = detect(
        service,
        part,
        summarize(prior.filter(matches)),
        share,
        pairs.size > 1,
      );
      insights.push(...alerts);
      services.push({
        service,
        region,
        ...part.totals,
        missing: part.missing,
        peakP95Ms: part.latency.length ? Math.max(...part.latency) : null,
        daysAvailable: part.rows.length,
        daysExpected: part.expected,
        errorContribution: share,
        status:
          alerts[0]?.severity ??
          (Object.values(part.missing).some(Boolean) ? "unknown" : "normal"),
      });
    }
    insights.sort((a, b) => priorities[a.severity] - priorities[b.severity]);
    return { services, insights };
  }
  return {
    meta,
    overview: () => overview(now, summarize(prior)),
    trends,
    breakdown,
  };
}
