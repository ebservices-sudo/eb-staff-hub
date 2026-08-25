import { useT } from "@/lib/i18n";
import { docNumber, docTotals, groupItems, money, planChipClass, type DocData } from "@/lib/documents";

export function BrandDocument({ doc }: { doc: DocData }) {
  const { t, lang } = useT();
  const groups = groupItems(doc.items);
  const { subtotal, vat, total } = docTotals(doc.items, doc.vat_rate, doc.vat_enabled);
  const fmt = (n: number) => money(n, lang);
  const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString(lang === "sq" ? "sq-AL" : "en-GB") : "—");

  return (
    <div className="doc-sheet p-8 sm:p-12">
      {/* Header */}
      <div className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-paper-ink">
            EB SERVICES <span className="text-sm font-normal italic text-paper-muted align-middle">· ebservicesks.com</span>
          </h1>
          <p className="mt-3 text-[11px] uppercase tracking-[0.18em] text-paper-muted">
            {t("doc.tagline")}
          </p>
        </div>
        <div className="rounded-xl brand-gradient px-5 py-3 text-right shrink-0">
          <div className="text-sm font-bold leading-tight text-white">EB<br />Services</div>
          <div className="text-[8px] tracking-[0.18em] text-white/80 mt-1">AI-POWERED SOLUTIONS</div>
        </div>
      </div>

      <div className="mt-6 border-t border-paper-line" />

      {/* Meta */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3 text-xs">
        <Meta label={doc.kind === "contract" ? t("doc.contract_no") : t("doc.proposal_no")} value={docNumber(doc.kind, doc.id, doc.created_at)} />
        <Meta label={t("doc.date")} value={date(doc.created_at)} />
        <Meta
          label={doc.kind === "contract" ? t("doc.period") : t("prop.valid_until")}
          value={
            doc.kind === "contract"
              ? `${date(doc.start_date)} — ${doc.end_date ? date(doc.end_date) : t("doc.open_ended")}`
              : date(doc.valid_until)
          }
        />
      </div>

      {/* Parties */}
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <Party
          heading={t("doc.provider")}
          lines={["EB Services", "AI-Powered Solutions", "ebservicesks.com", "hello@ebservicesks.com"]}
        />
        <Party
          heading={t("doc.client")}
          lines={[
            doc.client_legal_name || doc.client,
            doc.client_legal_name ? doc.client : "",
            doc.contact_person ? `${t("lead.contact_person")}: ${doc.contact_person}` : "",
            doc.client_address || "",
            doc.client_tax_id ? `NIPT / VAT: ${doc.client_tax_id}` : "",
            [doc.client_email, doc.client_phone].filter(Boolean).join(" · "),
          ].filter(Boolean)}
        />
      </div>

      <div className="mt-10 grid gap-8 sm:grid-cols-[0.8fr_1.2fr] sm:items-start">
        <section className="sm:border-r sm:border-paper-line sm:pr-8">
          <div className="text-[10px] font-semibold uppercase tracking-[0.3em] text-paper-muted">
            {doc.kind === "contract" ? t("doc.contract_no") : t("doc.proposal_no")}
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-paper-ink">{doc.title}</h2>
          <p className="mt-2 text-sm font-semibold text-paper-ink">{doc.client}</p>
          {doc.intro && <p className="mt-5 text-sm leading-relaxed text-paper-muted whitespace-pre-wrap">{doc.intro}</p>}
          <div className="mt-7 border-t border-paper-line pt-4 text-[10px] uppercase tracking-[0.25em] text-paper-muted">
            {doc.kind === "contract" ? t("doc.terms") : t("doc.services_table")}
          </div>
        </section>

        <section>
          <div className="text-[10px] font-semibold uppercase tracking-[0.3em] text-paper-muted">{t("doc.services_table")}</div>
          <div className="mt-3 overflow-hidden border border-paper-line">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="bg-paper-navy text-white text-[10px] uppercase tracking-[0.16em]">
              <th className="text-left px-3 py-3 font-medium">{t("prop.description")}</th>
              <th className="text-left px-3 py-3 font-medium w-24">{t("doc.plan")}</th>
              <th className="text-right px-3 py-3 font-medium w-12">{t("prop.qty")}</th>
              <th className="text-right px-3 py-3 font-medium w-24">{t("prop.unit_price")}</th>
              <th className="text-left px-3 py-3 font-medium w-32">{t("doc.includes")}</th>
              <th className="text-right px-3 py-3 font-medium w-24">{t("prop.line_total")}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, gi) => (
              <GroupRows key={gi} group={group} gi={gi} fmt={fmt} />
            ))}
            {doc.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-paper-muted">
                  {t("doc.no_items")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
          </div>
        </section>
      </div>

      {/* Totals */}
      <div className="mt-6 flex justify-end">
        <div className="w-full sm:w-80 rounded-xl border border-paper-line overflow-hidden">
          <Row label={t("doc.subtotal")} value={fmt(subtotal)} />
          {doc.vat_enabled && <Row label={`${t("doc.vat")} (${doc.vat_rate}%)`} value={fmt(vat)} />}
          <div className="flex items-center justify-between px-4 py-3 bg-paper-navy text-white">
            <span className="text-[11px] uppercase tracking-[0.16em]">{t("doc.total")}</span>
            <span className="text-lg font-bold">{fmt(total)}</span>
          </div>
          {doc.billing_cycle && (
            <div className="px-4 py-2 text-[11px] text-paper-muted bg-paper-soft">
              {t("doc.billing")}: {t(`billing.${doc.billing_cycle}`)}
            </div>
          )}
        </div>
      </div>

      {/* Terms */}
      {doc.terms && (
        <div className="mt-10">
          <div className="text-[11px] uppercase tracking-[0.18em] text-paper-muted">{t("doc.terms")}</div>
          <p className="mt-3 text-sm leading-relaxed text-paper-ink/80 whitespace-pre-wrap">{doc.terms}</p>
        </div>
      )}

      {/* Signatures */}
      {doc.kind === "contract" && (
        <div className="mt-12 grid gap-10 sm:grid-cols-2">
          <Signature name="EB Services" role={t("doc.provider")} />
          <Signature name={doc.signer_name || doc.contact_person || doc.client} role={t("doc.client")} />
        </div>
      )}

      <div className="mt-12 border-t border-paper-line pt-4 text-center text-[11px] text-paper-muted">
        EB Services · AI-Powered Solutions · ebservicesks.com
      </div>
    </div>
  );
}

function GroupRows({
  group,
  gi,
  fmt,
}: {
  group: { label: string | null; items: DocData["items"] };
  gi: number;
  fmt: (n: number) => string;
}) {
  return (
    <>
      {group.label && (
        <tr>
          <td colSpan={6} className="bg-paper-navy px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white">
            {group.label}
          </td>
        </tr>
      )}
      {group.items.map((item, ii) => (
        <tr key={item.id ?? `${gi}-${ii}`} className="border-t border-paper-line even:bg-paper-soft">
          <td className="px-3 py-3 font-medium text-paper-ink">{item.description}</td>
          <td className="px-3 py-3">
            {item.plan_label ? (
              <span className={`inline-flex rounded-md px-2.5 py-1 text-[11px] font-semibold ${planChipClass(item.plan_label, ii)}`}>
                {item.plan_label}
              </span>
            ) : (
              <span className="text-paper-muted">—</span>
            )}
          </td>
          <td className="px-3 py-3 text-right text-paper-ink">{Number(item.quantity)}</td>
          <td className="px-3 py-3 text-right font-semibold text-paper-ink whitespace-nowrap">
            {fmt(Number(item.unit_price))}
            {item.period ? <span className="text-paper-muted"> / {item.period}</span> : null}
          </td>
          <td className="px-4 py-3 text-[12px] text-paper-muted">{item.includes || "—"}</td>
          <td className="px-4 py-3 text-right font-semibold text-paper-ink">
            {fmt(Number(item.quantity) * Number(item.unit_price))}
          </td>
        </tr>
      ))}
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.18em] text-paper-muted">{label}</div>
      <div className="mt-1 font-medium text-paper-ink">{value}</div>
    </div>
  );
}

function Party({ heading, lines }: { heading: string; lines: string[] }) {
  return (
    <div className="rounded-xl border border-paper-line bg-paper-soft p-4">
      <div className="text-[10px] uppercase tracking-[0.18em] text-paper-muted">{heading}</div>
      <div className="mt-2 space-y-0.5 text-sm text-paper-ink">
        {lines.map((l, i) => (
          <div key={i} className={i === 0 ? "font-semibold" : "text-paper-muted"}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5 text-sm bg-paper">
      <span className="text-paper-muted">{label}</span>
      <span className="font-medium text-paper-ink">{value}</span>
    </div>
  );
}

function Signature({ name, role }: { name: string; role: string }) {
  return (
    <div>
      <div className="h-12 border-b border-paper-ink/40" />
      <div className="mt-2 text-sm font-semibold text-paper-ink">{name}</div>
      <div className="text-[11px] uppercase tracking-[0.16em] text-paper-muted">{role}</div>
    </div>
  );
}
