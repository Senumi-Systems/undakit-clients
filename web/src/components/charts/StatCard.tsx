import { MetricTile, type MetricTone } from "@/components/dashboard/MetricTile";

interface StatCardProps {
  title: string;
  value: number | string;
  change?: number; // percentage change
  loading?: boolean;
  error?: string;
  formatter?: (val: number) => string;
}

export function StatCard({ title, value, change, loading, error, formatter }: StatCardProps) {
  if (error) {
    return (
      <div className="flex flex-col gap-0.5 p-3.5 rounded-ws-card bg-ws-paper border border-ws-line">
        <span className="text-xs text-ws-ink-3">{title}</span>
        <p className="text-sm text-ws-red-ink">{error}</p>
      </div>
    );
  }

  if (loading) {
    return <MetricTile label={title} value="" loading />;
  }

  const displayValue = typeof value === "number" && formatter ? formatter(value) : String(value);
  const tone: MetricTone = change === undefined || change === 0 ? "neutral" : change > 0 ? "up" : "down";
  const note = change === undefined ? undefined : `${change > 0 ? "+" : ""}${change}% vs previous period`;

  return <MetricTile label={title} value={displayValue} note={note} tone={tone} />;
}
