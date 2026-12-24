import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { crmSq, crmEn } from "./i18n-crm";
import { docsSq, docsEn } from "./i18n-docs";
import { uiSq, uiEn } from "./i18n-ui";
import { pinSq, pinEn } from "./i18n-pin";
import { finSq, finEn } from "./i18n-finance";

export type Lang = "sq" | "en";

type Dict = Record<string, string>;

const sq: Dict = {
  "app.name": "EB Services CRM",
  "app.tagline": "Recepsioniste AI për klinikat dentare",
  "nav.dashboard": "Paneli",
  "nav.leads": "Lidhjet",
  "nav.deals": "Marrëveshjet",
  "nav.proposals": "Propozimet",
  "nav.signout": "Dilni",
  "auth.title": "Hyni në llogarinë tuaj",
  "auth.subtitle": "CRM i brendshëm i EB Services",
  "auth.email": "Email",
  "auth.password": "Fjalëkalimi",
  "auth.signin": "Hyni",
  "auth.signing_in": "Duke hyrë...",
  "auth.no_signup": "Vetëm stafi. Kontaktoni administratorin për akses.",
  "auth.error": "Kredencialet e pasakta",
  "dash.title": "Paneli kryesor",
  "dash.total_leads": "Gjithsej lidhje",
  "dash.leads_new": "Lidhje të reja",
  "dash.pipeline": "Vlera e pipelinit",
  "dash.won_month": "Fituar këtë muaj",
  "dash.conversion": "Norma e konvertimit",
  "dash.recent": "Aktiviteti i fundit",
  "dash.no_activity": "Ende asnjë aktivitet",
  "leads.title": "Lidhjet",
  "leads.new": "Lidhje e re",
  "leads.search": "Kërko sipas emrit...",
  "leads.filter_all": "Të gjitha statuset",
  "leads.name": "Emri",
  "leads.clinic": "Klinika / Kompania",
  "leads.phone": "Telefoni",
  "leads.email": "Email",
  "leads.source": "Burimi",
  "leads.status": "Statusi",
  "leads.notes": "Shënime",
  "leads.created": "Krijuar",
  "leads.save": "Ruaj",
  "leads.empty": "Asnjë lidhje. Krijoni të parën.",
  "leads.delete_confirm": "Fshi këtë lidhje?",
  "status.new": "E re",
  "status.contacted": "Kontaktuar",
  "status.qualified": "E kualifikuar",
  "status.lost": "Humbur",
  "source.instagram": "Instagram",
  "source.whatsapp": "WhatsApp",
  "source.referral": "Referim",
  "source.website": "Website",
  "source.other": "Tjetër",
  "deals.title": "Marrëveshjet",
  "deals.new": "Marrëveshje e re",
  "deals.client": "Klienti",
  "deals.value": "Vlera",
  "deals.close_date": "Data e mbylljes",
  "deals.lead": "Lidhja",
  "deals.empty": "Asnjë marrëveshje",
  "stage.discovery": "Zbulimi",
  "stage.proposal_sent": "Propozim i dërguar",
  "stage.negotiation": "Negocim",
  "stage.won": "Fituar",
  "stage.lost": "Humbur",
  "prop.title": "Propozimet",
  "prop.new": "Propozim i ri",
  "prop.client": "Klienti",
  "prop.heading": "Titulli",
  "prop.intro": "Hyrje",
  "prop.status": "Statusi",
  "prop.valid_until": "Vlen deri më",
  "prop.items": "Zërat",
  "prop.description": "Përshkrimi",
  "prop.qty": "Sasia",
  "prop.unit_price": "Çmimi/njësi",
  "prop.line_total": "Total",
  "prop.add_item": "Shto zë",
  "prop.total": "Totali i propozimit",
  "prop.save": "Ruaj propozimin",
  "prop.print": "Printo / PDF",
  "prop.back": "Kthehu",
  "prop.empty": "Asnjë propozim",
  "pstatus.draft": "Draft",
  "pstatus.sent": "Dërguar",
  "pstatus.viewed": "Shikuar",
  "pstatus.label": "Statusi i propozimit",
  "pstatus.accepted": "Pranuar",
  "pstatus.rejected": "Refuzuar",
  "common.cancel": "Anulo",
  "common.save": "Ruaj",
  "common.delete": "Fshi",
  "common.edit": "Ndrysho",
  "common.loading": "Duke ngarkuar...",
  "common.created_by": "Krijuar nga",
  "toast.saved": "U ruajt",
  "toast.deleted": "U fshi",
  "toast.error": "Ndodhi një gabim",
};

const en: Dict = {
  "app.name": "EB Services CRM",
  "app.tagline": "AI receptionist for dental clinics",
  "nav.dashboard": "Dashboard",
  "nav.leads": "Leads",
  "nav.deals": "Deals",
  "nav.proposals": "Proposals",
  "nav.signout": "Sign out",
  "auth.title": "Sign in to your account",
  "auth.subtitle": "EB Services internal CRM",
  "auth.email": "Email",
  "auth.password": "Password",
  "auth.signin": "Sign in",
  "auth.signing_in": "Signing in...",
  "auth.no_signup": "Staff only. Contact your admin for access.",
  "auth.error": "Invalid credentials",
  "dash.title": "Dashboard",
  "dash.total_leads": "Total leads",
  "dash.leads_new": "New leads",
  "dash.pipeline": "Pipeline value",
  "dash.won_month": "Won this month",
  "dash.conversion": "Conversion rate",
  "dash.recent": "Recent activity",
  "dash.no_activity": "No activity yet",
  "leads.title": "Leads",
  "leads.new": "New lead",
  "leads.search": "Search by name...",
  "leads.filter_all": "All statuses",
  "leads.name": "Name",
  "leads.clinic": "Clinic / Company",
  "leads.phone": "Phone",
  "leads.email": "Email",
  "leads.source": "Source",
  "leads.status": "Status",
  "leads.notes": "Notes",
  "leads.created": "Created",
  "leads.save": "Save",
  "leads.empty": "No leads yet. Create the first one.",
  "leads.delete_confirm": "Delete this lead?",
  "status.new": "New",
  "status.contacted": "Contacted",
  "status.qualified": "Qualified",
  "status.lost": "Lost",
  "source.instagram": "Instagram",
  "source.whatsapp": "WhatsApp",
  "source.referral": "Referral",
  "source.website": "Website",
  "source.other": "Other",
  "deals.title": "Deals",
  "deals.new": "New deal",
  "deals.client": "Client",
  "deals.value": "Value",
  "deals.close_date": "Expected close",
  "deals.lead": "Lead",
  "deals.empty": "No deals",
  "stage.discovery": "Discovery",
  "stage.proposal_sent": "Proposal Sent",
  "stage.negotiation": "Negotiation",
  "stage.won": "Won",
  "stage.lost": "Lost",
  "prop.title": "Proposals",
  "prop.new": "New proposal",
  "prop.client": "Client",
  "prop.heading": "Title",
  "prop.intro": "Intro text",
  "prop.status": "Status",
  "prop.valid_until": "Valid until",
  "prop.items": "Line items",
  "prop.description": "Description",
  "prop.qty": "Qty",
  "prop.unit_price": "Unit price",
  "prop.line_total": "Total",
  "prop.add_item": "Add item",
  "prop.total": "Proposal total",
  "prop.save": "Save proposal",
  "prop.print": "Print / PDF",
  "prop.back": "Back",
  "prop.empty": "No proposals",
  "pstatus.draft": "Draft",
  "pstatus.sent": "Sent",
  "pstatus.viewed": "Viewed",
  "pstatus.label": "Proposal status",
  "pstatus.accepted": "Accepted",
  "pstatus.rejected": "Rejected",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.loading": "Loading...",
  "common.created_by": "Created by",
  "toast.saved": "Saved",
  "toast.deleted": "Deleted",
  "toast.error": "Something went wrong",
};

const dicts: Record<Lang, Dict> = { sq: { ...sq, ...crmSq, ...docsSq, ...uiSq, ...pinSq, ...finSq }, en: { ...en, ...crmEn, ...docsEn, ...uiEn, ...pinEn, ...finEn } };

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<Ctx>({ lang: "sq", setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("sq");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem("eb.lang") as Lang | null;
    if (saved === "sq" || saved === "en") setLangState(saved);
  }, []);
  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") window.localStorage.setItem("eb.lang", l);
  };
  const t = (key: string) => dicts[lang][key] ?? key;
  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useT() {
  return useContext(I18nContext);
}
