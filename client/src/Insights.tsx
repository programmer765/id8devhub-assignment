import { useState } from "react";
import { ArrowRight, ChevronDown, Lightbulb } from "lucide-react";
import type { Insight } from "@id8devhub/shared";
import type { Report } from "./useReport";
import type { Metric } from "./Charts";
import { money } from "./formatters";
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

const metricByUnit: Record<Insight["unit"], Metric> = {
  ms: "p95Ms",
  usd: "costUsd",
  requests: "requests",
  percent: "errorRate",
};
export function Insights({
  report,
  service,
  investigate,
}: {
  report: Report;
  service: string;
  investigate: (name: string, metric: Metric) => void;
}) {
  const [open, setOpen] = useState(true);
  const noHistory =
    report.stats.comparisons.totalRequests.reason === "Period unavailable";
  const inspect = (alert: Insight) =>
    investigate(alert.service, metricByUnit[alert.unit]);
  return (
    <section className="insights">
      <div className="flex items-center flex-wrap gap-3">
        <h2>
          <Lightbulb />
          Insights ({report.alerts.length})
        </h2>
        {!service && report.alerts.length > 0 && (
          <button className="action" onClick={() => inspect(report.alerts[0])}>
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
              Trend alerts are unavailable. There isn’t enough earlier data for
              an equal-length comparison. Try a shorter range ending later in
              the month.
            </p>
          )}
          {report.alerts.length ? (
            report.alerts.map((i) => (
              <button
                className="finding"
                key={i.service + i.type}
                onClick={() => inspect(i)}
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
              Object.values(report.stats.comparisons).some((c) => c.reason)
                ? "No alerts from the checks that could run. Missing or undefined values limit comparisons."
                : "No alert thresholds were crossed."}
            </p>
          )}{" "}
        </div>
      </div>
    </section>
  );
}
