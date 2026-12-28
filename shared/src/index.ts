import { z } from "zod";

const name = z.string().trim().min(1).toLowerCase();
export const identity = z.object({
  date: z.iso.date(),
  service: name,
  region: name,
});
export const filters = z.strictObject({
  service: name.optional(),
  region: name.optional(),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
});
export type Filters = z.infer<typeof filters>;
export type Identity = z.infer<typeof identity>;
export interface Usage extends Identity {
  requests: number | null;
  errors: number | null;
  p95Ms: number | null;
  costUsd: number | null;
}
export interface Metadata {
  services: string[];
  regions: string[];
  dateRange: { min: string; max: string };
}
export interface Issue extends Partial<Identity> {
  type:
    | "INVALID_RECORD"
    | "DUPLICATE_RECORD"
    | "CONFLICTING_RECORD"
    | "MISSING_RECORD"
    | "NEGATIVE_COST"
    | "MISSING_LATENCY"
    | "INVALID_METRIC";
  action: string;
  field?: string;
  originalValue?: unknown;
  row?: number;
}
export interface Quality {
  summary: {
    rawRecords: number;
    expectedRecords: number;
    acceptedRecords: number;
    duplicatesRemoved: number;
    quarantinedRecords: number;
    missingLatencyValues: number;
    unverifiedCosts: number;
    missingRecords: number;
    coveragePercentage: number;
  };
  issues: Issue[];
}
export interface Totals {
  totalRequests: number | null;
  totalErrors: number | null;
  errorRate: number | null;
  totalCost: number | null;
}
export interface Coverage {
  startDate: string;
  endDate: string;
  expectedRecords: number;
  availableRecords: number;
  isComplete: boolean;
  missing: Record<keyof UsageMetrics, number>;
}
type UsageMetrics = Omit<Usage, keyof Identity>;
export interface Comparison {
  previousValue: number | null;
  change: number | null;
  unit: "percent" | "percentagePoints";
  reason: string | null;
}
export interface Overview extends Totals {
  comparisons: Record<keyof Totals, Comparison>;
}
export interface Trend extends Omit<Usage, "service" | "region"> {
  errorRate: number | null;
  missingServices: Record<keyof Coverage["missing"], string[]>;
  latencyByService: Record<string, number | null>;
  missing: Coverage["missing"];
}
export interface Insight {
  service: string;
  severity: "critical" | "warning" | "improvement";
  type: string;
  title: string;
  description: string;
  currentValue: number;
  previousValue: number | null;
  unit: "percent" | "ms" | "usd" | "requests";
}
export interface ServiceSummary extends Totals {
  service: string;
  region: string;
  peakP95Ms: number | null;
  errorContribution: number | null;
  status: Insight["severity"] | "normal" | "unknown";
  daysAvailable: number;
  daysExpected: number;
  missing: Coverage["missing"];
}
export interface AnalyticsResponse<T> {
  data: T;
  meta: Coverage;
}
export interface ApiError {
  error: { code: string; message: string };
}
