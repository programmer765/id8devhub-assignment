import { useState, useEffect } from "react";
import { format, parseISO, isValid, subDays } from "date-fns";
import type { Metadata } from "@id8devhub/shared";

export type Range = { startDate: string; endDate: string };
export const dayKey = (date: Date) => format(date, "yyyy-MM-dd");
export function preset({ min, max }: Metadata["dateRange"], days: number) {
  const start = dayKey(subDays(parseISO(max), days - 1));
  return { startDate: start < min ? min : start, endDate: max };
}
function defaultFilters(metadata: Metadata) {
  return {
    service: "",
    region: "",
    ...preset(metadata.dateRange, 7),
  };
}
function readFilters(metadata: Metadata) {
  const defaults = defaultFilters(metadata);
  const params = new URLSearchParams(location.search);
  const { min, max } = metadata.dateRange;
  const valid = (s: string) =>
    s >= min && s <= max && isValid(parseISO(s)) && dayKey(parseISO(s)) === s;
  const startDate = params.get("startDate") ?? min,
    endDate = params.get("endDate") ?? max;
  const service = params.get("service") ?? "",
    region = params.get("region") ?? "";
  return {
    ...defaults,
    ...((params.has("startDate") || params.has("endDate")) &&
    valid(startDate) &&
    valid(endDate) &&
    startDate <= endDate
      ? { startDate, endDate }
      : {}),
    service: metadata.services.includes(service) ? service : "",
    region: metadata.regions.includes(region) ? region : "",
  };
}
export function useFilters(metadata: Metadata) {
  const defaults = defaultFilters(metadata);
  const [selection, setSelection] = useState(() => readFilters(metadata));
  useEffect(() => {
    const restore = () => setSelection(readFilters(metadata));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [metadata]);
  function update(patch: Partial<typeof defaults>) {
    const next = { ...selection, ...patch };
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(next)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.pushState(null, "", url);
    setSelection(next);
  }
  return { selection, update, defaults };
}
