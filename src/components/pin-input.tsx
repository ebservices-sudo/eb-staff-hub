import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Four boxes for the secret PIN: digits only, auto-advance, backspace goes back, paste fills all.
 * Digits are hidden unless `reveal` is on. Calls onComplete when the 4th digit is typed.
 */
export function PinInput({
  value,
  onChange,
  onComplete,
  reveal = false,
  disabled = false,
  invalid = false,
  autoFocus = true,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  reveal?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  label: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 4 }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus && !disabled) refs.current[Math.min(value.length, 3)]?.focus();
    // Only when the field is (re)enabled or cleared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus, disabled, value === ""]);

  function set(next: string) {
    const clean = next.replace(/\D/g, "").slice(0, 4);
    onChange(clean);
    if (clean.length === 4) onComplete?.(clean);
    return clean;
  }

  return (
    <div role="group" aria-label={label} className="flex justify-center gap-3">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type={reveal ? "text" : "password"}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={1}
          aria-label={`${label} ${i + 1}`}
          disabled={disabled}
          value={d}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const typed = e.target.value.replace(/\D/g, "");
            if (!typed) return;
            // A typed digit replaces this box; earlier boxes must be filled first.
            const pos = Math.min(i, value.length);
            const next = set(value.slice(0, pos) + typed.slice(-1) + value.slice(pos + 1));
            refs.current[Math.min(next.length, 3)]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const pos = value[i] ? i : Math.max(0, i - 1);
              set(value.slice(0, pos));
              refs.current[pos]?.focus();
            } else if (e.key === "ArrowLeft" && i > 0) {
              refs.current[i - 1]?.focus();
            } else if (e.key === "ArrowRight" && i < 3) {
              refs.current[i + 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const next = set(e.clipboardData.getData("text"));
            refs.current[Math.min(next.length, 3)]?.focus();
          }}
          className={cn(
            "h-14 w-12 rounded-xl border bg-card text-center text-2xl font-bold tabular-nums shadow-sm outline-none transition",
            "focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-60",
            invalid && "border-destructive ring-2 ring-destructive/20",
          )}
        />
      ))}
    </div>
  );
}
