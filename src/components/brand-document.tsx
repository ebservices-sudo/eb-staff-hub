import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { useBrand } from "@/lib/brand";
import { fmtDate, fmtMoney } from "@/lib/format";
import { docNumber, type DocData, type DocItem } from "@/lib/documents";

/**
 * Contracts (and older proposals) in the same design language as the Çmimorja:
 * navy header, Bricolage Grotesque, light-grey cards, indigo section rules.
 * The page flows naturally so long contract text prints across as many A4 pages as needed.
 */

const C = {
  navy: "#0D0D1C",
  indigo: "#1C1C65",
  accent: "#322EBD",
  card: "#F5F7FC",
  line: "#E2E7F1",
  muted: "#5A6378",
  label: "#8B9CF0",
  circle: "#121235",
};
const font: CSSProperties = { fontFamily: '"Bricolage Grotesque", Inter, system-ui, sans-serif' };

const MONTHLY = ["monthly", "muaj", "mujor", "mujore", "month", "/muaj"];
const isMonthly = (i: DocItem) => MONTHLY.includes((i.period ?? "").trim().toLowerCase());
const isDiscount = (i: DocItem) => i.plan_label === "discount";

const PERIOD_LABEL: Record<string, string> = {
  monthly: "Pagesë mujore",
  one_time: "Pagesë një herë",
  per_location: "Për lokacion, një herë",
};

export function BrandDocument({ doc }: { doc: DocData }) {
  const { t } = useT();
  const brand = useBrand();
  const contract = doc.kind === "contract";
  const items = doc.items.slice().sort((a, b) => a.position - b.position);
  const services = items.filter((i) => !isDiscount(i));
  const discounts = items.filter(isDiscount);

  const lineTotal = (i: DocItem) => Number(i.quantity) * Number(i.unit_price);
  const oneTimeSub = services.filter((i) => !isMonthly(i)).reduce((a, i) => a + lineTotal(i), 0);
  const monthlySub = services.filter(isMonthly).reduce((a, i) => a + lineTotal(i), 0);
  const discMonthly = discounts
    .filter((d) => d.period === "monthly")
    .reduce((a, d) => a + lineTotal(d), 0);
  const discOneTime = discounts
    .filter((d) => d.period !== "monthly")
    .reduce((a, d) => a + lineTotal(d), 0);
  const oneTime = oneTimeSub + discOneTime;
  const monthly = monthlySub + discMonthly;
  const vatOf = (n: number) => (doc.vat_enabled ? (n * Number(doc.vat_rate || 0)) / 100 : 0);

  return (
    <article
      className="doc-paper mx-auto overflow-hidden bg-white shadow-[0_8px_30px_rgba(13,13,28,0.12)] print:shadow-none"
      style={{
        ...font,
        width: "100%",
        maxWidth: "210mm",
        color: C.navy,
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    >
      {/* Header band */}
      <header
        className="relative overflow-hidden"
        style={{ background: C.navy, color: "#fff", padding: "34px 40px 30px" }}
      >
        <div
          className="absolute"
          style={{
            right: -90,
            top: -120,
            width: 300,
            height: 300,
            borderRadius: 999,
            background: C.circle,
          }}
        />
        <div
          className="absolute"
          style={{
            right: 10,
            top: -30,
            width: 260,
            height: 260,
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.14)",
          }}
        />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon-192.png"
              alt=""
              style={{ width: 34, height: 34, borderRadius: 999 }}
            />
            <span style={{ fontWeight: 700, fontSize: 18 }}>{brand.name}</span>
          </div>
          <div className="text-right" style={{ fontSize: 11, color: "#C4C8D8", lineHeight: 1.6 }}>
            <div>{docNumber(doc.kind, doc.id, doc.created_at)}</div>
            <div>{fmtDate(doc.created_at)}</div>
          </div>
        </div>
        <div className="relative" style={{ marginTop: 34 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: C.label,
            }}
          >
            {contract ? "Kontratë shërbimi" : "Propozim"}
          </div>
          <h1
            style={{
              ...font,
              fontSize: 34,
              fontWeight: 800,
              lineHeight: 1.08,
              margin: "8px 0 0",
              color: "#fff",
            }}
          >
            {doc.client}
          </h1>
          {doc.title && <p style={{ marginTop: 8, fontSize: 13, color: "#C4C8D8" }}>{doc.title}</p>}
        </div>
      </header>

      <div style={{ padding: "30px 40px 36px" }}>
        {/* Key facts */}
        <div className="grid" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 12 }}>
          {contract ? (
            <>
              <Fact label="Fillon më" value={fmtDate(doc.start_date)} />
              <Fact
                label="Përfundon më"
                value={doc.end_date ? fmtDate(doc.end_date) : t("doc.open_ended")}
              />
              <Fact
                label="Faturimi"
                value={doc.billing_cycle ? t(`billing.${doc.billing_cycle}`) : "—"}
              />
            </>
          ) : (
            <>
              <Fact label="Data" value={fmtDate(doc.created_at)} />
              <Fact label="Vlen deri më" value={fmtDate(doc.valid_until)} />
              <Fact label="Statusi" value={t(`pstatus.${doc.status}`)} />
            </>
          )}
        </div>

        {/* Parties */}
        <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 22 }}>
          <Party
            heading={t("doc.provider")}
            lines={[
              brand.name,
              brand.tagline,
              brand.phones.join(" · "),
              brand.email,
              brand.website,
            ]}
          />
          <Party
            heading={t("doc.client")}
            lines={[
              doc.client_legal_name || doc.client,
              doc.client_legal_name ? `Emri tregtar: ${doc.client}` : "",
              doc.contact_person ? `Personi i kontaktit: ${doc.contact_person}` : "",
              doc.client_address || "",
              doc.client_tax_id ? `NUI / Nr. fiskal: ${doc.client_tax_id}` : "",
              [doc.client_phone, doc.client_email].filter(Boolean).join(" · "),
            ].filter(Boolean)}
          />
        </div>

        {doc.intro && (
          <p
            style={{
              marginTop: 22,
              fontSize: 12.5,
              lineHeight: 1.65,
              color: C.muted,
              whiteSpace: "pre-wrap",
            }}
          >
            {doc.intro}
          </p>
        )}

        {/* Services */}
        <Section title="Shërbimet">
          {services.length === 0 ? (
            <p style={{ fontSize: 12, color: C.muted }}>{t("doc.no_items")}</p>
          ) : (
            <div className="flex flex-col" style={{ gap: 10 }}>
              {services.map((i, idx) => (
                <ServiceRow key={i.id ?? idx} item={i} />
              ))}
              {discounts.map((d, idx) => (
                <div
                  key={`d${idx}`}
                  className="flex items-center justify-between"
                  style={{
                    border: `1px dashed ${C.accent}`,
                    borderRadius: 12,
                    padding: "10px 16px",
                    fontSize: 12,
                    color: C.accent,
                    fontWeight: 600,
                  }}
                >
                  <span>{d.description}</span>
                  <span>−{fmtMoney(Math.abs(lineTotal(d)))}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>
            <TotalBox label="Pagesë një herë" value={oneTime + vatOf(oneTime)} />
            <TotalBox label="Pagesë mujore" value={monthly + vatOf(monthly)} suffix="/ muaj" dark />
          </div>
          {doc.vat_enabled && (
            <p style={{ marginTop: 8, fontSize: 10.5, color: C.muted }}>
              Çmimet përfshijnë TVSH {doc.vat_rate}%.
            </p>
          )}
        </Section>

        {/* Terms */}
        {doc.terms && (
          <Section title={contract ? "Kushtet e kontratës" : "Kushtet"}>
            <Terms text={doc.terms} />
          </Section>
        )}

        {/* Signatures */}
        {contract && (
          <div
            className="grid"
            style={{ gridTemplateColumns: "1fr 1fr", gap: 40, marginTop: 40, breakInside: "avoid" }}
          >
            <Signature heading={`Për ${brand.name}`} name="" />
            <Signature
              heading="Për Klientin"
              name={doc.signer_name || doc.contact_person || doc.client}
            />
          </div>
        )}

        <div
          className="flex items-center justify-between"
          style={{
            marginTop: 36,
            borderTop: `1px solid ${C.line}`,
            paddingTop: 10,
            fontSize: 9.5,
            color: C.muted,
          }}
        >
          <span>
            {brand.name} · {brand.tagline}
          </span>
          <span>{brand.website}</span>
        </div>
      </div>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: C.card, borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ fontSize: 10.5, color: C.muted }}>{label}</div>
      <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2, color: C.indigo }}>
        {value || "—"}
      </div>
    </div>
  );
}

function Party({ heading, lines }: { heading: string; lines: string[] }) {
  return (
    <div
      style={{
        background: C.card,
        borderRadius: 12,
        padding: "14px 16px",
        borderTop: `2px solid ${C.indigo}`,
      }}
    >
      <div style={{ fontSize: 10.5, fontWeight: 700, color: C.accent }}>{heading}</div>
      {lines.map((l, i) => (
        <div
          key={i}
          style={{
            fontSize: i === 0 ? 13.5 : 11.5,
            fontWeight: i === 0 ? 700 : 400,
            color: i === 0 ? C.navy : C.muted,
            marginTop: i === 0 ? 4 : 2,
          }}
        >
          {l}
        </div>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 28 }}>
      <div style={{ borderBottom: `1.5px solid ${C.indigo}`, paddingBottom: 8, marginBottom: 14 }}>
        <h2 style={{ ...font, fontSize: 17, fontWeight: 700, color: C.indigo, margin: 0 }}>
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function ServiceRow({ item }: { item: DocItem }) {
  const qty = Number(item.quantity);
  const price = Number(item.unit_price);
  const includes = (item.includes ?? "")
    .split(/\n|;|•/)
    .map((x) => x.trim())
    .filter(Boolean);
  const plan = item.plan_label && !item.plan_label.startsWith("svc:") ? item.plan_label : null;
  const period =
    PERIOD_LABEL[item.period ?? ""] ??
    (isMonthly(item) ? "Pagesë mujore" : item.period || "Pagesë një herë");
  return (
    <div
      className="flex items-start justify-between"
      style={{
        background: C.card,
        borderRadius: 12,
        padding: "14px 16px",
        gap: 16,
        breakInside: "avoid",
      }}
    >
      <div className="min-w-0">
        <div style={{ fontSize: 13.5, fontWeight: 700 }}>
          {item.description}
          {plan && (
            <span
              style={{
                marginLeft: 8,
                fontSize: 10,
                fontWeight: 600,
                color: "#fff",
                background: C.accent,
                borderRadius: 999,
                padding: "2px 8px",
              }}
            >
              {plan}
            </span>
          )}
        </div>
        <div style={{ fontSize: 10.5, color: C.muted, marginTop: 2 }}>
          {period}
          {qty > 1 ? ` · ${qty} × ${fmtMoney(price)}` : ""}
        </div>
        {includes.length > 0 && (
          <ul
            className="grid"
            style={{
              gridTemplateColumns: includes.length > 3 ? "1fr 1fr" : "1fr",
              columnGap: 16,
              rowGap: 4,
              listStyle: "none",
              padding: 0,
              margin: "8px 0 0",
            }}
          >
            {includes.map((x) => (
              <li key={x} className="flex" style={{ gap: 6, fontSize: 10.5, lineHeight: 1.45 }}>
                <span
                  className="inline-flex shrink-0 items-center justify-center"
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 999,
                    background: C.accent,
                    marginTop: 2,
                  }}
                >
                  <svg viewBox="0 0 12 12" width="7" height="7" aria-hidden="true">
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
                <span>{x}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="shrink-0 text-right">
        <div style={{ fontSize: 20, fontWeight: 800, color: C.indigo }}>
          {price === 0 ? "Falas" : fmtMoney(qty * price)}
        </div>
        {isMonthly(item) && price !== 0 && (
          <div style={{ fontSize: 10.5, color: C.muted }}>/ muaj</div>
        )}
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
  value: number;
  suffix?: string;
  dark?: boolean;
}) {
  return (
    <div
      style={{
        borderRadius: 12,
        padding: "14px 16px",
        background: dark ? C.navy : C.card,
        color: dark ? "#fff" : C.navy,
      }}
    >
      <div style={{ fontSize: 11, color: dark ? "#B7BCCB" : C.muted }}>{label}</div>
      <div className="flex items-baseline" style={{ gap: 6, marginTop: 2 }}>
        <span style={{ fontSize: 26, fontWeight: 800, color: dark ? "#fff" : C.indigo }}>
          {fmtMoney(value)}
        </span>
        {suffix && (
          <span style={{ fontSize: 11, color: dark ? "#B7BCCB" : C.muted }}>{suffix}</span>
        )}
      </div>
    </div>
  );
}

/** Renders "1. Heading" lines as small headings and the rest as paragraphs. */
function Terms({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/);
  return (
    <div className="flex flex-col" style={{ gap: 12 }}>
      {blocks.map((b, i) => {
        const [first, ...rest] = b.split("\n");
        const heading = /^\d+[.)]\s/.test(first.trim()) && rest.length > 0;
        return (
          <div key={i} style={{ breakInside: "avoid" }}>
            {heading ? (
              <>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.indigo }}>
                  {first.trim()}
                </div>
                <p
                  style={{
                    fontSize: 11.5,
                    lineHeight: 1.65,
                    color: "#2F3546",
                    margin: "3px 0 0",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {rest.join("\n")}
                </p>
              </>
            ) : (
              <p
                style={{
                  fontSize: 11.5,
                  lineHeight: 1.65,
                  color: "#2F3546",
                  margin: 0,
                  whiteSpace: "pre-wrap",
                }}
              >
                {b}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Signature({ heading, name }: { heading: string; name: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.accent }}>{heading}</div>
      <div style={{ height: 54, borderBottom: `1px solid ${C.navy}` }} />
      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 6 }}>
        {name || "Emri dhe mbiemri"}
      </div>
      <div
        className="flex justify-between"
        style={{ fontSize: 10.5, color: C.muted, marginTop: 10 }}
      >
        <span>Nënshkrimi</span>
        <span>Data: ____ / ____ / ________</span>
      </div>
    </div>
  );
}
