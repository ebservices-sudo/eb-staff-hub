import type { CSSProperties, ReactNode } from "react";
import {
  CHIP,
  GROUPS,
  PAGE_COPY,
  PRICE_SUFFIX,
  SERVICES,
  TERMS,
  type GroupId,
  type Service,
} from "@/lib/catalog";
import { discountLabel, priceOf, priceOffer, type Offer, type PricedLine } from "@/lib/offer";
import { fmtDate, fmtMoney } from "@/lib/format";
import { useBrand, type Brand } from "@/lib/brand";

/**
 * A4 price list in the exact style of the "Çmimorja" PDF.
 * - With no offer (or an empty one) it renders the full price list.
 * - With an offer it renders a personal price list for that client, with a summary page.
 * Colors are fixed (not theme tokens) so the PDF always looks the same.
 */

const C = {
  navy: "#0D0D1C",
  indigo: "#1C1C65",
  accent: "#322EBD",
  card: "#F5F7FC",
  line: "#E2E7F1",
  muted: "#5A6378",
  soft: "#DDE6F6",
  darkLine: "#2B2D3C",
  coverCircle: "#121235",
  label: "#8B9CF0",
};

const font: CSSProperties = { fontFamily: '"Bricolage Grotesque", Inter, system-ui, sans-serif' };

export function CmimorjaDocument({ offer }: { offer?: Offer | null }) {
  const brand = useBrand();
  const personal = !!offer && offer.lines.length > 0;
  const totals = offer ? priceOffer(offer) : null;
  const year = new Date().getFullYear();
  const headerRight = personal ? `Oferta · ${offer!.client || "Klienti"}` : `Çmimorja ${year}`;

  const pages: ReactNode[] = [];
  pages.push(
    <Cover
      key="cover"
      brand={brand}
      offer={personal ? offer! : null}
      lines={totals?.lines ?? []}
    />,
  );

  if (!personal) {
    pages.push(
      <InnerPage key="p2" brand={brand} right={headerRight} page={2}>
        <PageTitle
          kicker={PAGE_COPY.servicesKicker}
          title={PAGE_COPY.servicesTitle}
          sub={PAGE_COPY.servicesSub}
        />
        <GroupBlock
          group="online"
          items={SERVICES.filter((s) => s.group === "online").map((x) => asLine(x, offer))}
        />
        <GroupBlock
          group="social"
          items={SERVICES.filter((s) => s.group === "social").map((x) => asLine(x, offer))}
        />
      </InnerPage>,
      <InnerPage key="p3" brand={brand} right={headerRight} page={3}>
        <PageTitle
          kicker={PAGE_COPY.automationKicker}
          title={PAGE_COPY.automationTitle}
          sub={PAGE_COPY.automationSub}
        />
        <GroupBlock
          group="automation"
          items={SERVICES.filter((s) => s.group === "automation" && !s.replaces).map((x) =>
            asLine(x, offer),
          )}
        />
        <BundleStrip
          service={SERVICES.find((s) => s.id === "chatbot_crm")!}
          price={priceOf(offer, SERVICES.find((s) => s.id === "chatbot_crm")!)}
        />
        <Terms />
        <Cta brand={brand} />
      </InnerPage>,
    );
  } else {
    const lines = totals!.lines;
    const groups = GROUPS.map((g) => {
      const items = lines.filter((l) => l.service.group === g.id);
      // Ads/design: whenever one package is in the offer, show all three side by side
      // (like the printed price list) so the client sees the options. Totals use only
      // the chosen package.
      if (g.id === "social" && items.length) {
        return {
          id: g.id,
          items: SERVICES.filter((x) => x.group === "social").map(
            (x) => items.find((l) => l.service.id === x.id) ?? asLine(x, offer),
          ),
        };
      }
      return { id: g.id, items };
    }).filter((g) => g.items.length);
    // Two service groups per page.
    for (let i = 0; i < groups.length; i += 2) {
      const chunk = groups.slice(i, i + 2);
      pages.push(
        <InnerPage key={`s${i}`} brand={brand} right={headerRight} page={pages.length + 1}>
          {i === 0 && (
            <PageTitle
              kicker="Shërbimet"
              title="Çka ju propozojmë"
              sub="Shërbimet e zgjedhura për biznesin tuaj. Të gjitha çmimet janë në euro."
            />
          )}
          {chunk.map((g) => (
            <GroupBlock key={g.id} group={g.id} items={g.items} />
          ))}
        </InnerPage>,
      );
    }
    pages.push(
      <InnerPage key="summary" brand={brand} right={headerRight} page={pages.length + 1}>
        <PageTitle
          kicker="Përmbledhja"
          title="Oferta juaj"
          sub={`Vlen deri më ${fmtDate(offer!.validUntil)}.`}
        />
        <Summary offer={offer!} totals={totals!} />
        <Terms />
        <Cta brand={brand} />
      </InnerPage>,
    );
  }

  return (
    <div className="cm-doc flex flex-col items-center gap-6 print:gap-0" style={font}>
      {pages}
    </div>
  );
}

function asLine(service: Service, offer?: Offer | null): PricedLine {
  const price = priceOf(offer, service);
  return { service, qty: 1, unitPrice: price, total: price, free: false };
}

/* ---------- Page shells ---------- */

function Sheet({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <section
      className="cm-sheet relative overflow-hidden shadow-[0_8px_30px_rgba(13,13,28,0.12)]"
      style={{
        width: "210mm",
        height: "297mm",
        background: dark ? C.navy : "#fff",
        color: dark ? "#fff" : C.navy,
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    >
      {children}
    </section>
  );
}

function Logo({ brand, dark }: { brand: Brand; dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/icons/icon-192.png" alt="" style={{ width: 38, height: 38, borderRadius: 999 }} />
      <span style={{ fontWeight: 700, fontSize: 19, color: dark ? "#fff" : C.navy }}>
        {brand.name}
      </span>
    </div>
  );
}

function Cover({
  brand,
  offer,
  lines,
}: {
  brand: Brand;
  offer: Offer | null;
  lines: PricedLine[];
}) {
  const chips = offer ? lines.map((l) => CHIP[l.service.id] ?? l.service.name) : PAGE_COPY.chips;
  const client = offer?.client?.trim();
  const titleSize = !offer
    ? 76
    : (client?.length ?? 0) > 22
      ? 46
      : (client?.length ?? 0) > 14
        ? 56
        : 68;
  return (
    <Sheet dark>
      {/* Decorative circles, as on the printed cover. */}
      <div
        className="absolute"
        style={{
          right: "-75mm",
          top: "-80mm",
          width: "150mm",
          height: "150mm",
          borderRadius: 999,
          background: C.coverCircle,
        }}
      />
      <div
        className="absolute"
        style={{
          right: "-1mm",
          top: "18mm",
          width: "150mm",
          height: "150mm",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.18)",
        }}
      />
      <div
        className="absolute"
        style={{
          right: "-60mm",
          top: "40mm",
          width: "130mm",
          height: "130mm",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.14)",
        }}
      />

      <div className="relative flex h-full flex-col" style={{ padding: "22mm 21mm 20mm" }}>
        <Logo brand={brand} dark />
        <div style={{ marginTop: "62mm" }}>
          {offer && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: C.label,
                marginBottom: 10,
              }}
            >
              Çmimorja për
            </div>
          )}
          <h1
            style={{
              fontSize: titleSize,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: "-0.02em",
              color: "#fff",
              fontFamily: font.fontFamily,
              margin: 0,
            }}
          >
            {offer ? client || "Klienti" : PAGE_COPY.coverTitle}
          </h1>
          <p
            style={{
              marginTop: 22,
              maxWidth: "150mm",
              fontSize: 15.5,
              lineHeight: 1.55,
              color: "#C4C8D8",
            }}
          >
            {offer ? offer.intro?.trim() || PAGE_COPY.coverIntro : PAGE_COPY.coverIntro}
          </p>
          <div className="flex flex-wrap" style={{ gap: 10, marginTop: 24 }}>
            {chips.map((c) => (
              <span
                key={c}
                style={{
                  border: "1px solid rgba(255,255,255,0.28)",
                  borderRadius: 999,
                  padding: "8px 18px",
                  fontSize: 12,
                  color: "#E8EAF2",
                }}
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <div
          className="mt-auto grid"
          style={{
            gridTemplateColumns: "1fr 1fr 1fr",
            borderTop: "1px solid rgba(255,255,255,0.18)",
            paddingTop: 22,
            gap: 16,
          }}
        >
          <ContactCol label={brand.name} lines={[brand.tagline]} />
          <ContactCol label="Telefoni" lines={brand.phones} />
          <ContactCol label="Online" lines={[brand.website, brand.email]} />
        </div>
      </div>
    </Sheet>
  );
}

function ContactCol({
  label,
  lines,
  dark = true,
}: {
  label: string;
  lines: string[];
  dark?: boolean;
}) {
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: C.label, marginBottom: 6 }}>
        {label}
      </div>
      {lines.map((l) => (
        <div key={l} style={{ fontSize: 12.5, lineHeight: 1.6, color: dark ? "#fff" : C.navy }}>
          {l}
        </div>
      ))}
    </div>
  );
}

function InnerPage({
  brand,
  right,
  page,
  children,
}: {
  brand: Brand;
  right: string;
  page: number;
  children: ReactNode;
}) {
  return (
    <Sheet>
      <div className="flex h-full flex-col" style={{ padding: "17mm 21mm 12mm" }}>
        <div className="flex items-center justify-between">
          <Logo brand={brand} />
          <span style={{ fontSize: 11, color: C.muted }}>{right}</span>
        </div>
        <div className="flex-1" style={{ marginTop: "9mm" }}>
          {children}
        </div>
        <div
          className="flex items-center justify-between"
          style={{
            borderTop: `1px solid ${C.line}`,
            paddingTop: 10,
            fontSize: 9.5,
            color: C.muted,
          }}
        >
          <span>
            {brand.name} · {brand.tagline}
          </span>
          <span>{page}</span>
        </div>
      </div>
    </Sheet>
  );
}

function PageTitle({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.accent }}>{kicker}</div>
      <h2
        style={{
          fontSize: 30,
          fontWeight: 800,
          letterSpacing: "-0.015em",
          margin: "6px 0 0",
          color: C.navy,
          fontFamily: font.fontFamily,
        }}
      >
        {title}
      </h2>
      {sub && (
        <p
          style={{
            fontSize: 13,
            lineHeight: 1.55,
            color: C.muted,
            marginTop: 8,
            maxWidth: "150mm",
          }}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

/* ---------- Service cards ---------- */

function GroupHeader({ group }: { group: GroupId }) {
  const g = GROUPS.find((x) => x.id === group)!;
  return (
    <div
      className="flex items-end justify-between"
      style={{ borderBottom: `1.5px solid ${C.indigo}`, paddingBottom: 9, marginBottom: 16 }}
    >
      <h3
        style={{
          fontSize: 17,
          fontWeight: 700,
          color: C.indigo,
          margin: 0,
          fontFamily: font.fontFamily,
        }}
      >
        {g.title}
      </h3>
      <span style={{ fontSize: 11, color: C.muted }}>{g.paymentLabel}</span>
    </div>
  );
}

function GroupBlock({ group, items }: { group: GroupId; items: PricedLine[] }) {
  const recommendedIdx = items.findIndex((l) => l.service.recommended || l.service.replaces);
  const darkIdx = recommendedIdx >= 0 ? recommendedIdx : 0;
  const cols = items.length >= 3 ? 3 : items.length;
  return (
    <div style={{ marginBottom: 18 }}>
      <GroupHeader group={group} />
      <div
        className="grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 14 }}
      >
        {items.map((l, i) => (
          <PriceCard key={l.service.id} line={l} dark={i === darkIdx} wide={cols < 3} />
        ))}
      </div>
    </div>
  );
}

function Check({ dark }: { dark?: boolean }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{
        width: 13,
        height: 13,
        borderRadius: 999,
        background: dark ? "#3d39d6" : C.accent,
        marginTop: 2,
      }}
    >
      <svg viewBox="0 0 12 12" width="8" height="8" aria-hidden="true">
        <path
          d="M2.5 6.2 5 8.5l4.5-5"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function includesOf(s: Service): string[] {
  if (!s.replaces) return s.includes;
  return s.replaces.flatMap((id) => SERVICES.find((x) => x.id === id)?.includes ?? []);
}

function PriceCard({ line, dark, wide }: { line: PricedLine; dark?: boolean; wide?: boolean }) {
  const s = line.service;
  const includes = includesOf(s);
  const twoCols = wide && includes.length > 4;
  const qtyNote =
    s.billing === "per_location" && line.qty > 1
      ? `${line.qty} lokacione · ${fmtMoney(line.total)}`
      : null;
  return (
    <div
      className="relative flex flex-col"
      style={{
        borderRadius: 14,
        padding: "16px 16px 14px",
        background: dark ? C.navy : C.card,
        color: dark ? "#fff" : C.navy,
      }}
    >
      {(s.recommended || s.replaces) && (
        <span
          className="absolute"
          style={{
            top: -10,
            left: "50%",
            transform: "translateX(-50%)",
            background: C.accent,
            color: "#fff",
            fontSize: 10,
            fontWeight: 600,
            padding: "3px 12px",
            borderRadius: 999,
            whiteSpace: "nowrap",
          }}
        >
          {s.replaces ? "Paketë" : "Rekomandohet"}
        </span>
      )}
      <div
        style={{
          fontSize: 14,
          fontWeight: 700,
          minHeight: wide ? undefined : 34,
          lineHeight: 1.25,
        }}
      >
        {s.name}
      </div>
      <div className="flex items-baseline" style={{ gap: 6, marginTop: 10 }}>
        {line.free ? (
          <>
            <span
              style={{
                fontSize: 34,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: dark ? "#fff" : C.indigo,
              }}
            >
              Falas
            </span>
            <span
              style={{
                fontSize: 11,
                color: dark ? "#9aa0b4" : C.muted,
                textDecoration: "line-through",
              }}
            >
              {fmtMoney(line.unitPrice)}
            </span>
          </>
        ) : (
          <>
            <span
              style={{
                fontSize: 34,
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: dark ? "#fff" : C.indigo,
              }}
            >
              {fmtMoney(line.unitPrice)}
            </span>
            <span style={{ fontSize: 11, color: dark ? "#B7BCCB" : C.muted }}>
              {PRICE_SUFFIX[s.billing]}
            </span>
          </>
        )}
      </div>
      {qtyNote && (
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: dark ? "#c9c8ff" : C.accent,
            marginTop: 4,
          }}
        >
          {qtyNote}
        </div>
      )}
      <p
        style={{
          fontSize: 11,
          lineHeight: 1.55,
          color: dark ? "#B7BCCB" : C.muted,
          marginTop: 8,
          minHeight: wide ? undefined : 34,
        }}
      >
        {s.description}
      </p>
      <div style={{ height: 1, background: dark ? C.darkLine : C.line, margin: "12px 0" }} />
      <ul
        className={twoCols ? "grid" : "flex flex-col"}
        style={{
          gap: 7,
          columnGap: 18,
          gridTemplateColumns: twoCols ? "1fr 1fr" : undefined,
          listStyle: "none",
          padding: 0,
          margin: 0,
        }}
      >
        {includes.map((x) => (
          <li key={x} className="flex" style={{ gap: 8, fontSize: 11, lineHeight: 1.45 }}>
            <Check dark={dark} />
            <span>{x}</span>
          </li>
        ))}
      </ul>
      {(line.freeReason || s.note) && (
        <div
          style={{
            marginTop: "auto",
            paddingTop: 12,
            fontSize: 11,
            fontWeight: 600,
            color: dark ? "#c9c8ff" : C.accent,
          }}
        >
          {line.freeReason ?? s.note}
        </div>
      )}
    </div>
  );
}

function BundleStrip({ service, price }: { service: Service; price: number }) {
  return (
    <div
      className="flex items-center justify-between"
      style={{ background: C.soft, borderRadius: 14, padding: "16px 24px", marginBottom: 18 }}
    >
      <div>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.indigo }}>{service.name}</div>
        <div style={{ fontSize: 11, color: "#3D4A6B", marginTop: 4 }}>{service.description}</div>
      </div>
      <div className="flex items-baseline" style={{ gap: 6 }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: C.indigo }}>{fmtMoney(price)}</span>
        <span style={{ fontSize: 11, color: C.indigo }}>/muaj</span>
      </div>
    </div>
  );
}

/* ---------- Summary, terms, call to action ---------- */

function Summary({ offer, totals }: { offer: Offer; totals: ReturnType<typeof priceOffer> }) {
  const row: CSSProperties = {
    borderBottom: `1px solid ${C.line}`,
    padding: "9px 0",
    fontSize: 12,
  };
  return (
    <div style={{ marginBottom: 20 }}>
      <table className="w-full" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ fontSize: 10, color: C.muted, textAlign: "left" }}>
            <th style={{ ...row, fontWeight: 600, fontSize: 10 }}>Shërbimi</th>
            <th style={{ ...row, fontWeight: 600, fontSize: 10, textAlign: "center", width: 60 }}>
              Sasia
            </th>
            <th style={{ ...row, fontWeight: 600, fontSize: 10, textAlign: "right", width: 90 }}>
              Çmimi
            </th>
            <th style={{ ...row, fontWeight: 600, fontSize: 10, textAlign: "right", width: 100 }}>
              Totali
            </th>
          </tr>
        </thead>
        <tbody>
          {totals.lines.map((l) => (
            <tr key={l.service.id}>
              <td style={row}>
                <div style={{ fontWeight: 600 }}>{l.service.name}</div>
                <div style={{ fontSize: 10, color: C.muted }}>
                  {l.service.billing === "monthly" ? "Pagesë mujore" : "Pagesë një herë"}
                  {l.free ? ` · ${l.freeReason}` : ""}
                </div>
              </td>
              <td style={{ ...row, textAlign: "center" }}>{l.qty}</td>
              <td style={{ ...row, textAlign: "right" }}>
                {fmtMoney(l.unitPrice)}
                {l.service.billing === "monthly" ? " /muaj" : ""}
              </td>
              <td style={{ ...row, textAlign: "right", fontWeight: 600 }}>
                {l.free ? "Falas" : fmtMoney(l.total)}
              </td>
            </tr>
          ))}
          {offer.discount && totals.discountAmount > 0 && (
            <tr>
              <td colSpan={3} style={{ ...row, color: C.accent, fontWeight: 600 }}>
                {discountLabel(offer.discount)}
              </td>
              <td style={{ ...row, textAlign: "right", color: C.accent, fontWeight: 600 }}>
                −{fmtMoney(totals.discountAmount)}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 16 }}>
        <TotalBox label="Pagesë një herë" value={fmtMoney(totals.oneTimeTotal)} />
        <TotalBox
          label="Pagesë mujore"
          value={fmtMoney(totals.monthlyTotal)}
          suffix="/ muaj"
          dark
        />
      </div>
    </div>
  );
}

function TotalBox({
  label,
  value,
  suffix,
  dark,
}: {
  label: string;
  value: string;
  suffix?: string;
  dark?: boolean;
}) {
  return (
    <div
      style={{
        borderRadius: 14,
        padding: "16px 18px",
        background: dark ? C.navy : C.card,
        color: dark ? "#fff" : C.navy,
      }}
    >
      <div style={{ fontSize: 11, color: dark ? "#B7BCCB" : C.muted }}>{label}</div>
      <div className="flex items-baseline" style={{ gap: 6, marginTop: 4 }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: dark ? "#fff" : C.indigo }}>
          {value}
        </span>
        {suffix && (
          <span style={{ fontSize: 11, color: dark ? "#B7BCCB" : C.muted }}>{suffix}</span>
        )}
      </div>
    </div>
  );
}

function Terms() {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ borderBottom: `1.5px solid ${C.indigo}`, paddingBottom: 9, marginBottom: 14 }}>
        <h3
          style={{
            fontSize: 17,
            fontWeight: 700,
            color: C.indigo,
            margin: 0,
            fontFamily: font.fontFamily,
          }}
        >
          Kushtet
        </h3>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
        {TERMS.map((t) => (
          <div key={t.title} style={{ borderTop: `1.5px solid ${C.indigo}`, paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.indigo }}>{t.title}</div>
            <div style={{ fontSize: 10.5, lineHeight: 1.5, color: C.muted, marginTop: 3 }}>
              {t.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Cta({ brand }: { brand: Brand }) {
  return (
    <div
      className="relative overflow-hidden"
      style={{ background: C.navy, color: "#fff", borderRadius: 16, padding: "24px 28px 22px" }}
    >
      <div
        className="absolute"
        style={{
          right: -40,
          top: -70,
          width: 190,
          height: 190,
          borderRadius: 999,
          background: C.coverCircle,
        }}
      />
      <div
        className="absolute"
        style={{
          right: 30,
          top: 10,
          width: 190,
          height: 190,
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.14)",
        }}
      />
      <div className="relative">
        <div style={{ fontSize: 23, fontWeight: 800, lineHeight: 1.15, maxWidth: 380 }}>
          {PAGE_COPY.ctaTitle}
        </div>
        <p style={{ fontSize: 12, color: "#C4C8D8", marginTop: 8, maxWidth: 440, lineHeight: 1.5 }}>
          {PAGE_COPY.ctaText}
        </p>
        <div
          className="grid"
          style={{ gridTemplateColumns: "1.4fr 1fr 1.2fr", gap: 12, marginTop: 16 }}
        >
          <ContactCol label="Telefoni" lines={[brand.phones.join(" · ")]} />
          <ContactCol label="Web" lines={[brand.website]} />
          <ContactCol label="Email" lines={[brand.email]} />
        </div>
      </div>
    </div>
  );
}
