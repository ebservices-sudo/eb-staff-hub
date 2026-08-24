import { createFileRoute, notFound } from "@tanstack/react-router";
import { getPublicDoc } from "@/lib/public-docs.functions";
import { BrandDocument } from "@/components/brand-document";
import { Printer } from "lucide-react";

export const Route = createFileRoute("/share/$kind/$token")({
  loader: async ({ params }) => {
    if (params.kind !== "proposal" && params.kind !== "contract") throw notFound();
    const doc = await getPublicDoc({ data: { kind: params.kind, token: params.token } });
    if (!doc) throw notFound();
    return { doc };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: "Document unavailable — EB Services" }, { name: "robots", content: "noindex" }] };
    }
    const title = `${loaderData.doc.title} — ${loaderData.doc.client} | EB Services`;
    const description = `${loaderData.doc.kind === "contract" ? "Contract" : "Proposal"} from EB Services for ${loaderData.doc.client}.`;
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
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="glass-card p-10 text-center max-w-md">
        <h1 className="text-xl font-semibold">EB Services</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Document not found or the link has expired.
        </p>
      </div>
    </div>
  );
}

function PublicDocPage() {
  const { doc } = Route.useLoaderData();
  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-4 flex justify-end print:hidden">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-2xl brand-gradient px-4 py-2 text-sm font-medium text-white"
          >
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
        <BrandDocument doc={doc} />
      </div>
    </div>
  );
}
