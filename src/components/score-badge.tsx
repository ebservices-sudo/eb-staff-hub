import { cn } from "@/lib/utils";
import { FEATURES } from "@/lib/features";

const TIER_STYLE: Record<string, string> = {
  hot: "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-300",
  warm: "bg-amber-500/10 text-amber-800 border-amber-500/30 dark:text-amber-300",
  cold: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-300",
};
const TIER_LABEL: Record<string, string> = { hot: "Hot", warm: "Warm", cold: "Cold" };

/** "82 Hot" badge used on lead cards, the list, the pipeline and the lead page. */
export function ScoreBadge({
  score,
  tier,
  size = "sm",
  className,
}: {
  score?: number | null;
  tier?: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  if (!FEATURES.leadScore || score == null || !tier) return null;
  return (
    <span
      title="Lead Score (NEED × FIT)"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border font-semibold tabular-nums",
        size === "sm" ? "px-1.5 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        TIER_STYLE[tier] ?? TIER_STYLE.cold,
        className,
      )}
    >
      {score}
      <span className="font-medium">{TIER_LABEL[tier] ?? tier}</span>
    </span>
  );
}
