import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  Overview,
  Insight,
  ServiceSummary,
  Trend,
  AnalyticsResponse,
  Filters,
} from "@id8devhub/shared";
export function useReport({
  startDate,
  endDate,
  service,
  region,
}: Required<Filters>) {
  const params = new URLSearchParams({ startDate, endDate });
  if (service) params.set("service", service);
  if (region) params.set("region", region);
  return useQuery({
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
}
export type Report = NonNullable<ReturnType<typeof useReport>["data"]>;
