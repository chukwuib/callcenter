// Reusable time-range slicer + channel sub-tabs for the Admin Dashboard.
// Pure presentation/state — no data fetching here.
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Phone, Mail, ShieldCheck, MessageSquare, CalendarRange } from "lucide-react";

export type RangePreset = "day" | "week" | "month" | "quarter" | "year" | "custom";
export type DashboardChannel = "calls" | "emails" | "qa" | "social";

export interface DateRange {
  from: Date;
  to: Date;
}

export interface RangeSelection {
  preset: RangePreset;
  range: DateRange;
}

const PRESETS: { key: RangePreset; label: string }[] = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
  { key: "quarter", label: "Quarterly" },
  { key: "year", label: "Annually" },
  { key: "custom", label: "Custom" },
];

const CHANNEL_TABS: { key: DashboardChannel; label: string; icon: typeof Phone }[] = [
  { key: "calls", label: "Calls", icon: Phone },
  { key: "emails", label: "Emails", icon: Mail },
  { key: "qa", label: "QA", icon: ShieldCheck },
  { key: "social", label: "Social Media", icon: MessageSquare },
];

export function rangeForPreset(preset: RangePreset, customFrom?: Date, customTo?: Date): DateRange {
  const now = new Date();
  const to = new Date(now);
  let from = new Date(now);
  switch (preset) {
    case "day":
      from.setHours(0, 0, 0, 0);
      break;
    case "week":
      from.setDate(now.getDate() - 6);
      from.setHours(0, 0, 0, 0);
      break;
    case "month":
      from.setDate(now.getDate() - 29);
      from.setHours(0, 0, 0, 0);
      break;
    case "quarter":
      from.setDate(now.getDate() - 89);
      from.setHours(0, 0, 0, 0);
      break;
    case "year":
      from.setFullYear(now.getFullYear() - 1);
      from.setHours(0, 0, 0, 0);
      break;
    case "custom":
      from = customFrom ?? from;
      return { from, to: customTo ?? to };
  }
  return { from, to };
}

function toInputDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

interface SlicersProps {
  selection: RangeSelection;
  onChange: (next: RangeSelection) => void;
  channel: DashboardChannel;
  onChannelChange: (next: DashboardChannel) => void;
}

export default function DashboardSlicers({ selection, onChange, channel, onChannelChange }: SlicersProps) {
  const { preset, range } = selection;

  const summary = useMemo(() => {
    const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    return `${fmt(range.from)} → ${fmt(range.to)}`;
  }, [range.from, range.to]);

  const handlePreset = (next: RangePreset) => {
    if (next === "custom") {
      onChange({ preset: "custom", range: rangeForPreset("custom", range.from, range.to) });
      return;
    }
    onChange({ preset: next, range: rangeForPreset(next) });
  };

  const handleCustomFrom = (val: string) => {
    if (!val) return;
    const from = new Date(`${val}T00:00:00`);
    onChange({ preset: "custom", range: { from, to: range.to } });
  };

  const handleCustomTo = (val: string) => {
    if (!val) return;
    const to = new Date(`${val}T23:59:59`);
    onChange({ preset: "custom", range: { from: range.from, to } });
  };

  return (
    <div className="space-y-3">
      {/* Channel sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-muted/40 rounded-lg w-fit">
        {CHANNEL_TABS.map((t) => {
          const active = channel === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onChannelChange(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Range slicer */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/20">
        <div className="flex flex-wrap items-center gap-1">
          {PRESETS.map((p) => {
            const active = preset === p.key;
            return (
              <Button
                key={p.key}
                type="button"
                size="sm"
                variant={active ? "default" : "ghost"}
                onClick={() => handlePreset(p.key)}
                className={`h-8 text-xs ${active ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
              >
                {p.label}
              </Button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {preset === "custom" ? (
            <>
              <CalendarRange className="w-3.5 h-3.5" />
              <Input
                type="date"
                value={toInputDate(range.from)}
                max={toInputDate(range.to)}
                onChange={(e) => handleCustomFrom(e.target.value)}
                className="h-8 w-36 text-xs"
              />
              <span>→</span>
              <Input
                type="date"
                value={toInputDate(range.to)}
                min={toInputDate(range.from)}
                onChange={(e) => handleCustomTo(e.target.value)}
                className="h-8 w-36 text-xs"
              />
            </>
          ) : (
            <>
              <CalendarRange className="w-3.5 h-3.5" />
              <span className="font-medium text-foreground">{summary}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
