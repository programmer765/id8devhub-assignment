import { readFileSync } from "node:fs";
import { z } from "zod";
import {
  identity,
  type Identity,
  type Issue,
  type Metadata,
  type Quality,
  type Usage,
} from "@id8devhub/shared";

export const day = 86400000;
export const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
export function dates(min: string, max: string) {
  const result: string[] = [];
  for (let time = Date.parse(min); time <= Date.parse(max); time += day)
    result.push(iso(time));
  return result;
}
export type Slot = Identity & { value: Usage | null };
export interface Dataset {
  slots: Slot[];
  metadata: Metadata;
  quality: Quality;
}
const key = (id: Identity) => JSON.stringify([id.date, id.service, id.region]);
const count = z.int().nonnegative();
const positive = z.number().nonnegative();
type Candidate = { id: Identity; raw: Record<string, unknown>; row: number };

export function clean(input: unknown): Dataset {
  if (!Array.isArray(input)) throw new Error("Expected a usage array");
  const issues: Issue[] = [];
  const groups = new Map<string, Candidate[]>();
  const pairs = new Map<string, Identity>();
  const seen = new Set<string>();
  input.forEach((raw, index) => {
    const row = index + 1;
    const parsed = identity.safeParse(raw);
    if (!parsed.success) {
      issues.push({
        type: "INVALID_RECORD",
        action: "Quarantined invalid identity",
        row,
        originalValue: raw,
      });
      return;
    }
    const id = parsed.data;
    const signature = JSON.stringify(
      Object.entries(raw).sort(([a], [b]) => a.localeCompare(b)),
    );
    if (seen.has(signature)) {
      issues.push({
        ...id,
        row,
        type: "DUPLICATE_RECORD",
        action: "Removed exact duplicate",
      });
      return;
    }
    seen.add(signature);
    pairs.set(JSON.stringify([id.service, id.region]), id);
    const group = groups.get(key(id)) ?? [];
    group.push({ id, raw, row });
    groups.set(key(id), group);
  });
  if (!groups.size) throw new Error("No valid service identities");
  const accepted = new Map<string, Usage>();
  for (const [k, group] of groups) {
    const { id } = group[0];
    // Only this reviewed collision has a preferred row. Never infer a replacement gateway row.
    const reviewed =
      id.date === "2026-10-19" &&
      id.service === "payments-api" &&
      id.region === "ap-south-1" &&
      group.length === 2 &&
      group.some(
        (c) => c.raw.service === "Payments-API" && c.raw.requests === 588035,
      );
    const keep =
      group.length === 1
        ? group[0]
        : reviewed
          ? group.find(
              (c) => c.raw.service === id.service && c.raw.requests === 95398,
            )
          : undefined;
    for (const c of group) {
      if (c !== keep)
        issues.push({
          ...id,
          row: c.row,
          type: "CONFLICTING_RECORD",
          action: "Quarantined conflicting service-day",
          originalValue: c.raw,
        });
    }
    if (!keep) continue;
    const { raw, row } = keep;
    function metric(field: string, schema: z.ZodNumber, limit?: number | null) {
      const originalValue = raw[field];
      const result = schema.safeParse(originalValue);
      if (result.success && (limit == null || result.data <= limit))
        return result.data;
      const type =
        field === "p95_ms" && originalValue == null
          ? "MISSING_LATENCY"
          : field === "cost_usd" &&
              typeof originalValue === "number" &&
              originalValue < 0
            ? "NEGATIVE_COST"
            : "INVALID_METRIC";
      issues.push({
        ...id,
        row,
        field,
        originalValue,
        type,
        action: "Excluded metric only",
      });
      return null;
    }
    const requests = metric("requests", count);
    accepted.set(k, {
      ...id,
      requests,
      errors: metric("errors", count, requests),
      p95Ms: metric("p95_ms", positive),
      costUsd: metric("cost_usd", positive),
    });
  }
  const observed = [...groups.values()].map((g) => g[0].id.date).sort();
  const min = observed[0],
    max = observed.at(-1)!;
  const slots: Slot[] = [];
  for (const date of dates(min, max)) {
    for (const pair of pairs.values()) {
      const id = { ...pair, date };
      const value = accepted.get(key(id)) ?? null;
      if (!value)
        issues.push({
          ...id,
          type: "MISSING_RECORD",
          action: "Left gap in series",
        });
      slots.push({ ...id, value });
    }
  }
  const distinct = (field: "service" | "region") =>
    [...new Set(slots.map((s) => s[field]))].sort();
  const numberOf = (type: Issue["type"]) =>
    issues.filter((i) => i.type === type).length;
  const summary = {
    rawRecords: input.length,
    expectedRecords: slots.length,
    acceptedRecords: accepted.size,
    duplicatesRemoved: numberOf("DUPLICATE_RECORD"),
    quarantinedRecords:
      numberOf("INVALID_RECORD") + numberOf("CONFLICTING_RECORD"),
    missingLatencyValues: numberOf("MISSING_LATENCY"),
    unverifiedCosts: numberOf("NEGATIVE_COST"),
    missingRecords: numberOf("MISSING_RECORD"),
    coveragePercentage:
      Math.round((10000 * accepted.size) / slots.length) / 100,
  };
  return {
    slots,
    quality: { summary, issues },
    metadata: {
      services: distinct("service"),
      regions: distinct("region"),
      dateRange: { min, max },
    },
  };
}

export function load() {
  return clean(
    JSON.parse(
      readFileSync(
        new URL("../data/service-usage.json", import.meta.url),
        "utf8",
      ),
    ),
  );
}
