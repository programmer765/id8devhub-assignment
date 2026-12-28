import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { DayPicker } from "react-day-picker";
import { parseISO } from "date-fns";
import { CalendarDays, ChevronDown, Check } from "lucide-react";
import type { Metadata } from "@id8devhub/shared";
import { dayKey, preset, type Range } from "./filters";
import "react-day-picker/style.css";

const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
export function DateFilter({
  limits,
  value,
  apply,
}: {
  limits: Metadata["dateRange"];
  value: Range;
  apply: (r: Range) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [anchor, setAnchor] = useState("");
  const min = parseISO(limits.min),
    max = parseISO(limits.max);
  const [month, setMonth] = useState(max);
  return (
    <Popover.Root
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setDraft(value);
          setAnchor("");
          setMonth(parseISO(value.startDate));
        }
        setOpen(v);
      }}
    >
      <Popover.Trigger className="filter-trigger" aria-label="Date range">
        <CalendarDays />
        <span>
          {date.formatRange(parseISO(value.startDate), parseISO(value.endDate))}
        </span>
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Content
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className="calendar"
        aria-label="Choose date range"
      >
        <div className="periods">
          {[7, 14, 30].map((days) => {
            const range = preset(limits, days);
            const active =
              range.startDate === draft.startDate &&
              range.endDate === draft.endDate;
            return (
              <button
                key={days}
                aria-pressed={active}
                onClick={() => {
                  setAnchor("");
                  setDraft(range);
                  setMonth(parseISO(range.startDate));
                }}
              >
                {active && <Check />}Last {days} days
              </button>
            );
          })}
        </div>
        <DayPicker
          mode="range"
          month={month}
          onMonthChange={setMonth}
          startMonth={min}
          endMonth={max}
          disabled={[{ before: min }, { after: max }]}
          selected={{
            from: parseISO(draft.startDate),
            to: parseISO(draft.endDate),
          }}
          onSelect={(_, day) => {
            const d = dayKey(day);
            setDraft({
              startDate: anchor && anchor < d ? anchor : d,
              endDate: anchor && anchor > d ? anchor : d,
            });
            setAnchor(anchor ? "" : d);
          }}
        />
        <p aria-live="polite">
          {anchor
            ? "Pick an end date or apply one day."
            : "Select two dates for a custom range."}
        </p>
        <div className="controls">
          <button onClick={() => setOpen(false)}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              apply({ startDate: draft.startDate, endDate: draft.endDate });
              setOpen(false);
            }}
          >
            Apply
          </button>
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}
