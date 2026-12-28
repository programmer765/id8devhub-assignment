import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import type { ServiceSummary, Trend } from "@id8devhub/shared";
export const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
export const compact = (n: number) =>
  n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
const tabs = {
  requests: "Requests",
  errorRate: "Error rate",
  p95Ms: "Latency",
  costUsd: "Cost",
};
export type Metric = keyof typeof tabs;
function excluded(row: Trend, metric: Metric) {
  const m = row.missingServices;
  return metric === "errorRate"
    ? [...new Set([...m.requests, ...m.errors])]
    : m[metric];
}
function shortDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
export function Spark({
  rows,
  field,
  color,
}: {
  rows: Trend[];
  field: Metric;
  color: string;
}) {
  return (
    <div className="spark">
      <ResponsiveContainer>
        <AreaChart
          data={rows.map((row) =>
            excluded(row, field).length ? { ...row, [field]: null } : row,
          )}
        >
          <defs>
            <linearGradient id={field} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor={color} stopOpacity=".28" />
              <stop offset="100%" stopColor={color} stopOpacity=".01" />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            type="monotone"
            dataKey={field}
            stroke={color}
            strokeWidth={2}
            fill={"url(#" + field + ")"}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Charts({
  rows,
  services,
  metric,
  change,
  select,
}: {
  rows: Trend[];
  services: ServiceSummary[];
  metric: Metric;
  change: (m: Metric) => void;
  select: (s: string) => void;
}) {
  const sorted = [...services].sort(
    (a, b) => (b.totalCost ?? 0) - (a.totalCost ?? 0),
  );
  const first = sorted[0];
  const hasValues = rows.some((row) =>
    metric === "p95Ms"
      ? Object.values(row.latencyByService).some((n) => n != null)
      : row[metric] != null,
  );
  const gaps = rows.filter((row) => excluded(row, metric).length);
  const missingNote = (row: Trend) =>
    shortDate(row.date) + " · " + excluded(row, metric).join(", ") + " missing";

  const fmt = (v: number) =>
    metric === "errorRate"
      ? v.toFixed(2) + "%"
      : metric === "p95Ms"
        ? v + " ms"
        : metric === "costUsd"
          ? money(v)
          : compact(v);
  return (
    <div className="charts">
      <section>
        <div className="flex flex-wrap justify-between gap-3">
          <h2>Performance trends</h2>
          <div className="tabs">
            {(Object.keys(tabs) as Metric[]).map((key) => (
              <button
                key={key}
                aria-pressed={metric === key}
                onClick={() => change(key)}
              >
                {tabs[key]}
              </button>
            ))}
          </div>
        </div>
        {!hasValues ? (
          <div
            role="status"
            className="plot grid place-items-center text-center"
          >
            No {tabs[metric].toLowerCase()} values available for this selection.
          </div>
        ) : (
          <div className="plot" key={metric}>
            <ResponsiveContainer>
              <AreaChart data={rows} margin={{ right: 24, top: 10 }}>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(s) =>
                    new Date(s).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })
                  }
                  tickLine={false}
                  minTickGap={12}
                />
                <YAxis
                  width={68}
                  axisLine={false}
                  tickLine={false}
                  domain={["auto", "auto"]}
                  tickFormatter={fmt}
                />
                {gaps.map((row) => (
                  <ReferenceLine
                    key={row.date}
                    x={row.date}
                    stroke="#d97706"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                  />
                ))}
                <Tooltip
                  filterNull={false}
                  labelFormatter={(label) => {
                    const row = rows.find((r) => r.date === label);
                    return row && excluded(row, metric).length
                      ? missingNote(row)
                      : String(label);
                  }}
                  isAnimationActive={false}
                  contentStyle={{ background: "var(--card)", borderRadius: 10 }}
                  formatter={(v) =>
                    v == null ? "Unavailable" : fmt(Number(v))
                  }
                />
                {metric === "p95Ms" && services.length > 1 ? (
                  services.map((s, i) => (
                    <Area
                      isAnimationActive={false}
                      key={s.service}
                      name={s.service}
                      dataKey={(r) => r.latencyByService[s.service]}
                      fill="none"
                      stroke={"hsl(" + i * 137.5 + " 70% 48%)"}
                      strokeWidth={2}
                    />
                  ))
                ) : (
                  <Area
                    isAnimationActive={false}
                    dataKey={metric}
                    name={tabs[metric]}
                    stroke="var(--blue)"
                    strokeWidth={2.5}
                    fill="var(--blue)"
                    fillOpacity={0.13}
                    dot={{ r: 4, fill: "var(--card)" }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        {gaps.length > 0 && (
          <p className="chart-gaps">
            {gaps.map(missingNote).join("  /  ")}. Only reported values are
            shown.
          </p>
        )}
      </section>
      <section>
        <h2 className="mb-3">
          {services.length > 1 ? "Cost by service" : "Service summary"}
        </h2>
        {services.length > 1
          ? sorted.map((s) => (
              <button
                className="bar"
                key={s.service}
                onClick={() => select(s.service)}
              >
                {s.service}
                <span>
                  <i
                    style={{
                      width:
                        (100 * (s.totalCost ?? 0)) / (first.totalCost || 1) +
                        "%",
                    }}
                  />
                </span>
                <span className="bar-value">
                  {s.totalCost == null ? "—" : money(s.totalCost)}
                  {s.totalCost != null && s.missing.costUsd > 0 && (
                    <span className="partial">Partial</span>
                  )}
                </span>
              </button>
            ))
          : Object.entries({
              Service: first.service,
              Region: first.region,
              Errors: first.totalErrors?.toLocaleString("en-US") ?? "—",
              "Peak daily P95":
                first.peakP95Ms == null ? "—" : first.peakP95Ms + " ms",
              Coverage:
                first.daysAvailable + "/" + first.daysExpected + " days",
            }).map(([k, v]) => (
              <p key={k} className="justify-between py-2">
                {k}
                <strong>{v}</strong>
              </p>
            ))}
      </section>
    </div>
  );
}
