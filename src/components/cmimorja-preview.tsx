import { useLayoutEffect, useRef, useState } from "react";
import { CmimorjaDocument } from "@/components/cmimorja-document";
import type { Offer } from "@/lib/offer";
import { cn } from "@/lib/utils";

const SHEET_PX = 793.7; // 210 mm at 96 dpi

/** Scales the A4 sheets to the available width; printing uses real size. */
export function CmimorjaPreview({
  offer,
  hidden = false,
}: {
  offer: Offer | null;
  hidden?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const s = Math.min(1, el.clientWidth / (SHEET_PX + 8));
      setScale(s);
      setHeight((inner.current?.scrollHeight ?? 0) * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className={cn("cm-preview min-w-0", hidden && "hidden lg:block")}>
      <div className="cm-scale-box" style={{ height }}>
        <div
          ref={inner}
          className="cm-scale origin-top-left"
          style={{ transform: `scale(${scale})`, width: SHEET_PX + 8 }}
        >
          <CmimorjaDocument offer={offer} />
        </div>
      </div>
    </div>
  );
}
