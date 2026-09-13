import { useT } from "@/lib/i18n";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FOLLOW_UP_PRESETS, presetDate } from "@/lib/crm";

/** Quick presets plus a date/time input. `value` is a datetime-local string ("" = none). */
export function FollowUpPicker({
  value,
  onChange,
  allowNone = true,
}: {
  value: string;
  onChange: (v: string) => void;
  allowNone?: boolean;
}) {
  const { t } = useT();
  const chip = (active: boolean) =>
    cn(
      "h-8 rounded-md border px-3 text-sm transition-colors",
      active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
    );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {allowNone && (
          <button type="button" className={chip(!value)} onClick={() => onChange("")}>
            {t("fu.none_set")}
          </button>
        )}
        {FOLLOW_UP_PRESETS.map((p) => {
          const v = presetDate(p);
          return (
            <button key={p} type="button" className={chip(value.slice(0, 10) === v.slice(0, 10) && !!value)} onClick={() => onChange(v)}>
              {t(`fu.preset.${p}`)}
            </button>
          );
        })}
      </div>
      <Input type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[240px]" />
    </div>
  );
}
