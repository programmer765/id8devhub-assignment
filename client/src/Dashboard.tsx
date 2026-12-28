import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  Metadata,
  Overview,
  Insight,
  ServiceSummary,
  Trend,
  AnalyticsResponse,
} from "@id8devhub/shared";
import {
  Layers,
  Globe,
  CalendarDays,
  Lightbulb,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  TriangleAlert,
  Database,
} from "lucide-react";
import { Charts, Spark, money, compact, type Metric } from "./Charts";

function describe(i: Insight) {
  const name = i.service[0].toUpperCase() + i.service.slice(1);
  const fmt = (n: number) =>
    i.unit === "ms"
      ? n.toLocaleString("en-US") + " ms"
      : i.unit === "percent"
        ? n.toFixed(2) + "%"
        : i.unit === "usd"
          ? money(n)
          : n.toLocaleString("en-US");
  if (i.type === "HIGH_ERROR_CONTRIBUTION")
    return (
      name + " accounts for " + i.currentValue.toFixed(1) + "% of all errors."
    );
  return (
    name +
    " " +
    i.title.toLowerCase().replace("p95", "P95") +
    " from " +
    fmt(i.previousValue!) +
    " to " +
    fmt(i.currentValue) +
    "."
  );
}
export default function Dashboard({ metadata }: { metadata: Metadata }) {
  const [service, setService] = useState(""),
    [region, setRegion] = useState(""),
    [days, setDays] = useState(7);
  const [open, setOpen] = useState(true),
    [metric, setMetric] = useState<Metric>("requests");
  const { min, max } = metadata.dateRange;
  const startDate = new Date(
    Math.max(Date.parse(min), Date.parse(max) - (days - 1) * 86400000),
  )
    .toISOString()
    .slice(0, 10);
  const params = new URLSearchParams({ startDate, endDate: max });
  if (service) params.set("service", service);
  if (region) params.set("region", region);
  const query = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ["report", params.toString()],
    queryFn: async ({ signal }) => {
      async function get<T>(path: string): Promise<AnalyticsResponse<T>> {
        const r = await fetch("/api/v1/" + path + "?" + params, { signal });
        if (!r.ok) throw Error("Report unavailable");
        return r.json();
      }
      const [overview, trends, alerts, services] = await Promise.all([
        get<Overview>("overview"),
        get<Trend[]>("trends"),
        get<Insight[]>("insights"),
        get<ServiceSummary[]>("services"),
      ]);
      return {
        selection: params.toString(),
        stats: overview.data,
        meta: overview.meta,
        trends: trends.data,
        alerts: alerts.data,
        services: services.data,
      };
    },
  });
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const investigate = (name: string, tab: Metric) => {
    setService(name);
    setMetric(tab);
  };
  const report = query.data;
  const reset = () => {
    investigate("", "requests");
    setRegion("");
    setDays(7);
  };
  return (
    <>
      <div className="toolbar">
        <h1>{service ? service : "Service overview"}</h1>
        <label>
          <Layers />
          <select
            aria-label="Service"
            value={service}
            onChange={(e) => setService(e.target.value)}
          >
            <option value="">All services</option>
            {metadata.services.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <label>
          <Globe />
          <select
            aria-label="Region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            <option value="">All regions</option>
            {metadata.regions.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <label>
          <CalendarDays />
          {date.formatRange(new Date(startDate), new Date(max))}
          <select
            className="absolute inset-0 opacity-0 w-full"
            aria-label="Date range"
            value={days}
            onChange={(e) => setDays(+e.target.value)}
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
      </div>
      {service && (
        <button className="mb-4" onClick={() => investigate("", "requests")}>
          <ArrowLeft />
          Back to overview
        </button>
      )}
      {query.isError ? (
        <button onClick={() => query.refetch()}>
          Report unavailable. Retry
        </button>
      ) : !report ? (
        <section role="status">Loading report…</section>
      ) : !report.meta.availableRecords ? (
        <section>
          No data for this selection.{" "}
          <button onClick={reset}>Reset filters</button>
        </section>
      ) : (
        <div
          className="report"
          key={report.selection}
          aria-busy={query.isPlaceholderData}
          inert={query.isPlaceholderData}
        >
          <div className="cards">
            {(
              [
                [
                  "Total requests",
                  Layers,
                  report.stats.totalRequests,
                  compact,
                  "requests",
                  "var(--blue)",
                ],
                [
                  "Error rate",
                  TriangleAlert,
                  report.stats.errorRate,
                  (n: number) => n.toFixed(2) + "%",
                  "errorRate",
                  "#e89708",
                ],
                [
                  "Total cost",
                  Database,
                  report.stats.totalCost,
                  money,
                  "costUsd",
                  "#8753f7",
                ],
              ] as const
            ).map(([title, Icon, value, format, key, color]) => (
              <section key={key}>
                <div>
                  <p>
                    <Icon />
                    {title}
                  </p>
                  <b title={value?.toLocaleString("en-US")}>
                    {value == null ? "—" : format(value)}
                  </b>
                </div>
                <Spark rows={report.trends} field={key} color={color} />
              </section>
            ))}
          </div>
          {!report.meta.isComplete && (
            <p className="mt-3">
              Incomplete coverage · Totals use available data only.
            </p>
          )}
          <section className="insights">
            <div className="flex items-center flex-wrap gap-3">
              <h2>
                <Lightbulb />
                Insights ({report.alerts.length})
              </h2>
              {!service && report.alerts.length > 0 && (
                <button
                  className="action"
                  onClick={() =>
                    investigate(report.alerts[0].service, "errorRate")
                  }
                >
                  Investigate {report.alerts[0].service}
                  <ArrowRight />
                </button>
              )}
              <button aria-expanded={open} onClick={() => setOpen(!open)}>
                {open ? "Collapse" : "Expand"}
                <ChevronDown className={open ? "rotate-180" : ""} />
              </button>
            </div>
            <div className="disclosure" inert={!open}>
              <div>
                {report.alerts.length ? (
                  report.alerts.map((i) => (
                    <button
                      className="finding"
                      key={i.service + i.type}
                      onClick={() =>
                        investigate(
                          i.service,
                          i.unit === "ms"
                            ? "p95Ms"
                            : i.unit === "usd"
                              ? "costUsd"
                              : i.unit === "requests"
                                ? "requests"
                                : "errorRate",
                        )
                      }
                    >
                      <span className={i.severity}>
                        <i />
                        {i.severity}
                      </span>
                      {describe(i)}
                      <ArrowRight className="ml-auto" />
                    </button>
                  ))
                ) : (
                  <p className="mt-3">No alerts for the available data.</p>
                )}{" "}
              </div>
            </div>
          </section>
          <Charts
            rows={report.trends}
            services={report.services}
            metric={metric}
            change={setMetric}
            select={setService}
          />
        </div>
      )}
    </>
  );
}
