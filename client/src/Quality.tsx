import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Quality, Issue, Metadata } from "@id8devhub/shared";
import { ArrowRight, ShieldCheck, X, ChevronDown } from "lucide-react";
const labels: Record<Issue["type"], string> = {
  DUPLICATE_RECORD: "Duplicate removed",
  MISSING_LATENCY: "Missing latency",
  NEGATIVE_COST: "Unverified cost",
  CONFLICTING_RECORD: "Conflicting record",
  MISSING_RECORD: "Missing service day",
  INVALID_METRIC: "Invalid metric",
  INVALID_RECORD: "Invalid record",
};
function detail(issue: Issue) {
  if (issue.type === "NEGATIVE_COST")
    return (
      "−$" +
      Math.abs(Number(issue.originalValue)).toFixed(2) +
      " excluded from spending. Other metrics were retained."
    );
  if (issue.type === "MISSING_LATENCY")
    return "P95 is unavailable. All other metrics were retained.";
  if (issue.type === "CONFLICTING_RECORD") {
    const row = issue.originalValue as { service: string; requests: number };
    return (
      row.service +
      " · " +
      row.requests.toLocaleString("en-US") +
      " requests quarantined. The service identity could not be verified."
    );
  }
  return issue.action;
}
export function QualityPanel({ limits }: { limits: Metadata["dateRange"] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { data, isError, refetch } = useQuery({
    queryKey: ["quality"],
    queryFn: async (): Promise<Quality> => {
      const r = await fetch("/api/v1/data-quality");
      if (!r.ok) throw Error("Data quality unavailable");
      return (await r.json()).data;
    },
  });
  if (!data)
    return isError ? (
      <button onClick={() => refetch()}>Data quality unavailable. Retry</button>
    ) : null;
  const { summary: s, issues } = data;
  const groups = [...new Set(issues.map((i) => i.type))];
  return (
    <footer>
      <p>
        <ShieldCheck /> Full dataset coverage{" "}
        <strong>{s.coveragePercentage}%</strong>
      </p>
      <button onClick={() => ref.current?.showModal()}>
        View data quality <ArrowRight />
      </button>
      <dialog
        ref={ref}
        aria-labelledby="quality-heading"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <div className="drawer">
          <div className="row-head">
            <h2 id="quality-heading">Data quality</h2>
            <button
              aria-label="Close data quality"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>
            Full dataset · {limits.min} – {limits.max}
          </p>
          <section>
            <h2>{s.coveragePercentage}% coverage</h2>
            <progress max={s.expectedRecords} value={s.acceptedRecords} />
            <p>
              {s.acceptedRecords} of {s.expectedRecords} expected records ·{" "}
              {s.rawRecords} raw rows
            </p>
          </section>
          <h2>Issues ({issues.length})</h2>
          {groups.map((type) => {
            const matches = issues.filter((i) => i.type === type);
            return (
              <details key={type}>
                <summary>
                  {labels[type]} <span className="count">{matches.length}</span>
                  <ChevronDown size={17} />
                </summary>
                {matches.map((issue, index) => (
                  <article key={index}>
                    <strong>
                      {issue.service} · {issue.date ?? "Unknown date"}
                    </strong>
                    <p>{detail(issue)}</p>
                  </article>
                ))}
              </details>
            );
          })}
        </div>
      </dialog>
    </footer>
  );
}
