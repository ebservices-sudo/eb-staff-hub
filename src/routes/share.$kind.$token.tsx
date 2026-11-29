import { createFileRoute, notFound } from "@tanstack/react-router";
import { getPublicDoc } from "@/lib/public-docs.functions";
import { BrandDocument } from "@/components/brand-document";
import { Download } from "lucide-react";
import { useEffect } from "react";
import { CmimorjaPreview } from "@/components/cmimorja-preview";
import { itemsToOffer } from "@/lib/offer-store";

export const Route = createFileRoute("/share/$kind/$token")({
  loader: async ({ params }) => {
    if (params.kind !== "proposal" && params.kind !== "contract") throw notFound();
    const doc = await getPublicDoc({ data: { kind: params.kind, token: params.token } });
    if (!doc) throw notFound();
    return { doc };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Dokumenti nuk u gjet · EB Services" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${loaderData.doc.title} — ${loaderData.doc.client} | EB Services`;
    const description = `${loaderData.doc.kind === "contract" ? "Kontratë" : "Ofertë"} nga EB Services për ${loaderData.doc.client}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  errorComponent: () => <Unavailable />,
  notFoundComponent: () => <Unavailable />,
  component: PublicDocPage,
});

function Unavailable() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border bg-card p-10 text-center shadow-soft">
        <img src="/icons/icon-192.png" alt="" className="mx-auto h-10 w-10 rounded-full" />
        <h1 className="mt-4 text-xl font-bold">EB Services</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Dokumenti nuk u gjet ose lidhja ka skaduar. Na kontaktoni për një lidhje të re.
        </p>
      </div>
    </div>
  );
}

function PublicDocPage() {
  const { doc } = Route.useLoaderData();
  // Proposals made from the price list are shown in the Çmimorja design.
  const offer =
    doc.kind === "proposal"
      ? itemsToOffer({
          id: doc.id,
          lead_id: null,
          client: doc.client,
          title: doc.title,
          intro: doc.intro ?? null,
          valid_until: doc.valid_until ?? null,
          status: doc.status,
          public_token: doc.public_token ?? "",
          created_at: doc.created_at,
          proposal_items: doc.items.map((i) => ({
            group_label: i.group_label ?? null,
            plan_label: i.plan_label ?? null,
            description: i.description,
            includes: i.includes ?? null,
            period: i.period ?? null,
            quantity: i.quantity,
            unit_price: i.unit_price,
            position: i.position,
          })),
        })
      : null;

  useEffect(() => {
    if (!offer) return;
    document.body.classList.add("cm-mode");
    return () => document.body.classList.remove("cm-mode");
  }, [offer]);

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-[900px]">
        <div className="cm-noprint mb-4 flex justify-end print:hidden">
          <button
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#322ebd] px-4 text-sm font-medium text-white"
          >
            <Download className="h-4 w-4" /> Shkarko PDF
          </button>
        </div>
        {offer ? <CmimorjaPreview offer={offer} /> : <BrandDocument doc={doc} />}
      </div>
    </div>
  );
}
