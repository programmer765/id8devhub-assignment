import { Services } from "./Services";
import { DateFilter } from "./DateFilter";
import { QualityPanel } from "./Quality";
import { useFilters } from "./filters";
import { FilterSelect } from "./FilterSelect";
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
  const { selection, update, defaults } = useFilters(metadata);
  const { service, region, startDate, endDate } = selection;
  const setService = (service: string) => update({ service });
  const [open, setOpen] = useState(true),
    [metric, setMetric] = useState<Metric>("requests");
  const params = new URLSearchParams({ startDate, endDate });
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
  const investigate = (name: string, tab: Metric) => {
    setService(name);
    setMetric(tab);
  };
  const report = query.data;
  const noHistory =
    report?.stats.comparisons.totalRequests.reason === "Period unavailable";
  const reset = () => {
    update(defaults);
    setMetric("requests");
  };
  return (
    <>
      <div className="toolbar">
        <h1>{service ? service : "Service overview"}</h1>
        <div className="filters">
          <FilterSelect
            label="Service"
            icon={Layers}
            value={service || "*"}
            onChange={(v) => setService(v === "*" ? "" : v)}
            options={[
              { value: "*", label: "All services" },
              ...metadata.services.map((value) => ({ value, label: value })),
            ]}
          />
          <FilterSelect
            label="Region"
            icon={Globe}
            value={region || "*"}
            onChange={(v) => update({ region: v === "*" ? "" : v })}
            options={[
              { value: "*", label: "All regions" },
              ...metadata.regions.map((value) => ({ value, label: value })),
            ]}
          />
          <DateFilter
            limits={metadata.dateRange}
            value={selection}
            apply={update}
          />
        </div>
      </div>
      {(service ||
        region ||
        startDate !== defaults.startDate ||
        endDate !== defaults.endDate) && (
        <div className="controls mb-4">
          {service && (
            <button onClick={() => investigate("", "requests")}>
              <ArrowLeft />
              Back to overview
            </button>
          )}
          <button onClick={reset}>Reset filters</button>
        </div>
      )}
      {query.isError ? (
        <button onClick={() => query.refetch()}>
          Report unavailable. Retry
        </button>
      ) : !report ? (
        <div role="status" aria-label="Loading report" className="skeleton">
          <div className="cards">
            <section />
            <section />
            <section />
          </div>
          <section />
          <section />
        </div>
      ) : !report.meta.availableRecords ? (
        <section role="status">
          {report.meta.expectedRecords > 0 ? (
            <>
              <h2>Missing service data</h2>
              <p className="mt-2">
                No record was reported for {service || "this selection"} on{" "}
                {startDate === endDate
                  ? startDate
                  : startDate + " through " + endDate}
                . Traffic and costs are unknown. See data quality for details.
              </p>
            </>
          ) : (
            <>
              <h2>No matching services</h2>
              <p className="mt-2">Try a different service or region.</p>
            </>
          )}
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
                    {value != null &&
                      report.trends.some((row) =>
                        key === "errorRate"
                          ? row.missing.errors || row.missing.requests
                          : row.missing[key],
                      ) && <span className="partial">Partial</span>}
                  </p>
                  <b title={value?.toLocaleString("en-US")}>
                    {value == null ? "—" : format(value)}
                  </b>
                  {value == null ? (
                    <small className="comparison">No usable values</small>
                  ) : (
                    <ComparisonNote
                      comparison={
                        report.stats.comparisons[
                          key === "requests"
                            ? "totalRequests"
                            : key === "costUsd"
                              ? "totalCost"
                              : "errorRate"
                        ]
                      }
                    />
                  )}
                </div>
                <Spark rows={report.trends} field={key} color={color} />
              </section>
            ))}
          </div>
          {!report.meta.isComplete && (
            <p className="mt-3">
              {report.meta.availableRecords} of {report.meta.expectedRecords}{" "}
              service days reported. Missing values are excluded, never counted
              as zero.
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
                {noHistory && (
                  <p className="mt-3" role="status">
                    Trend alerts are unavailable. There isn’t enough earlier
                    data for an equal-length comparison. Try a shorter range
                    ending later in the month.
                  </p>
                )}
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
                ) : noHistory ? null : (
                  <p className="mt-3">
                    {!report.meta.isComplete ||
                    Object.values(report.stats.comparisons).some(
                      (c) => c.reason,
                    )
                      ? "No alerts from the checks that could run. Missing or undefined values limit comparisons."
                      : "No alert thresholds were crossed."}
                  </p>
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
          <Services data={report.services} select={setService} />
        </div>
      )}
      <QualityPanel limits={metadata.dateRange} />
    </>
  );
}

function ComparisonNote({
  comparison: c,
}: {
  comparison: Overview["comparisons"]["errorRate"];
}) {
  if (c.change == null) {
    const reasons: Record<string, string> = {
      "Period unavailable": "Not enough history",
      "Incomplete coverage": "Missing data in comparison",
      "Zero baseline": "Previous value was zero",
      "Undefined metric": "Metric unavailable",
    };
    return (
      <small className="comparison">
        {reasons[c.reason ?? ""] ?? "Comparison unavailable"}
      </small>
    );
  }
  return (
    <small className="comparison">
      {c.change > 0 ? "+" : ""}
      {Number(c.change.toFixed(2))}
      {c.unit === "percent" ? "%" : " pp"} vs prior period
    </small>
  );
}
