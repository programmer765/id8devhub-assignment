import { Services } from "./Services";
import { DateFilter } from "./DateFilter";
import { QualityPanel } from "./Quality";
import { useFilters } from "./filters";
import { FilterSelect } from "./FilterSelect";
import { useState } from "react";
import { Insights } from "./Insights";
import { useReport } from "./useReport";
import type { Metadata, Overview } from "@id8devhub/shared";
import { money, compact } from "./formatters";
import {
  Layers,
  Globe,
  ArrowLeft,
  TriangleAlert,
  Database,
} from "lucide-react";
import { Charts, Spark, type Metric } from "./Charts";

export default function Dashboard({ metadata }: { metadata: Metadata }) {
  const { selection, update, defaults } = useFilters(metadata);
  const { service, region, startDate, endDate } = selection;
  const setService = (service: string) => update({ service });
  const [metric, setMetric] = useState<Metric>("requests");
  const query = useReport(selection);
  const investigate = (name: string, tab: Metric) => {
    setService(name);
    setMetric(tab);
  };
  const report = query.data;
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
          <Insights
            report={report}
            service={service}
            investigate={investigate}
          />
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
