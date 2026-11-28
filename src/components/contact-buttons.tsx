import { MessageCircle, Phone } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/phone";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * One-tap Call + WhatsApp. Numbers are converted to +383 on the fly, so old entries
 * like "049 972 442" work without changing what's saved. WhatsApp is hidden when the
 * number can't be turned into a valid international number.
 */
export function ContactButtons({
  phone,
  size = "md",
  className,
  showLabels = false,
}: {
  phone?: string | null;
  size?: "sm" | "md";
  className?: string;
  showLabels?: boolean;
}) {
  const { t } = useT();
  const tel = telHref(phone);
  const wa = whatsappHref(phone);
  if (!tel && !wa) return null;

  const base = cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors",
    size === "sm" ? "h-8 min-w-8 px-2 text-xs" : "h-10 min-w-10 px-3 text-sm",
  );
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {tel && (
        <a
          href={tel}
          onClick={stop}
          aria-label={t("contact.call")}
          title={t("contact.call")}
          className={cn(base, "border-primary/20 bg-primary/10 text-primary hover:bg-primary/15")}
        >
          <Phone className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
          {showLabels && <span>{t("contact.call")}</span>}
        </a>
      )}
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          onClick={stop}
          aria-label="WhatsApp"
          title="WhatsApp"
          className={cn(
            base,
            "border-emerald-600/20 bg-emerald-600/10 text-emerald-700 hover:bg-emerald-600/15 dark:text-emerald-300",
          )}
        >
          <MessageCircle className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
          {showLabels && <span>WhatsApp</span>}
        </a>
      )}
    </div>
  );
}
