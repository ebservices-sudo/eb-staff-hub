/**
 * Service catalog: the single source of prices. Copied word for word from the
 * "Çmimorja" PDF (website raised to 350 € as the default). Later this moves to the `services` table so owners can edit it
 * in the app; until then, change prices only here.
 */

export type Billing = "one_time" | "monthly" | "per_location";
export type GroupId = "online" | "social" | "automation";

export interface Service {
  id: string;
  group: GroupId;
  name: string;
  price: number;
  billing: Billing;
  description: string;
  includes: string[];
  /** Shows the "Rekomandohet" badge. */
  recommended?: boolean;
  /** Small highlighted line at the bottom of the card. */
  note?: string;
  /** A bundle replaces the services listed here. */
  replaces?: string[];
}

export interface ServiceGroup {
  id: GroupId;
  title: string;
  paymentLabel: string;
}

export interface Term {
  title: string;
  text: string;
}

export const GROUPS: ServiceGroup[] = [
  { id: "online", title: "Website dhe prania online", paymentLabel: "Pagesë një herë" },
  { id: "social", title: "Social media dhe reklama", paymentLabel: "Pagesë mujore" },
  { id: "automation", title: "Chatbot dhe CRM", paymentLabel: "Pagesë mujore" },
];

export const SERVICES: Service[] = [
  {
    id: "website",
    group: "online",
    name: "Website + domain",
    price: 350,
    billing: "one_time",
    description: "Website profesional që punon shpejt dhe duket mirë në telefon.",
    includes: [
      "Dizajn modern në ngjyrat e brendit tuaj",
      "Domain për biznesin",
      "Butoni i WhatsApp-it për rezervime",
      "SEO bazë për Google",
    ],
  },
  {
    id: "google_maps",
    group: "online",
    name: "Google Maps",
    price: 50,
    billing: "per_location",
    description:
      "Profil në Google Business, që biznesi të dalë kur ju kërkojnë në Google dhe Maps.",
    includes: [
      "Kategoria, oraret, telefoni dhe fotot",
      "Ndihmë me verifikimin te Google",
      "Udhëzime për të mbledhur vlerësime",
    ],
  },
  {
    id: "facebook",
    group: "online",
    name: "Rregullimi i faqes në Facebook",
    price: 30,
    billing: "one_time",
    description: "Faqja e Facebookut e rregulluar, e saktë dhe e lidhur me Instagramin.",
    includes: [
      "Informatat, adresat dhe oraret",
      "Foto e profilit dhe kopertina",
      "Lidhja me Instagramin në Meta Business Suite",
    ],
    note: "Falas me çdo paketë mujore",
  },
  {
    id: "meta_design",
    group: "social",
    name: "Meta Ads + dizajn",
    price: 150,
    billing: "monthly",
    description: "Postime dhe reklama nga një ekip, me një strategji të vetme.",
    includes: [
      "4 postime në muaj, 1 në javë",
      "Strategji marketingu",
      "Krijimi dhe menaxhimi i reklamave në Facebook dhe Instagram",
      "Raport mujor",
    ],
    recommended: true,
  },
  {
    id: "meta_only",
    group: "social",
    name: "Vetëm Meta Ads",
    price: 100,
    billing: "monthly",
    description: "Për biznese që i kanë vetë dizajnet, por duan reklama që sjellin klientë.",
    includes: [
      "Strategji marketingu",
      "Krijimi dhe menaxhimi i reklamave në Facebook dhe Instagram",
      "Raport mujor",
    ],
  },
  {
    id: "design_only",
    group: "social",
    name: "Vetëm dizajn",
    price: 50,
    billing: "monthly",
    description: "Për biznese që duan faqe aktive dhe të bukura, pa reklama.",
    includes: [
      "4 postime në muaj, 1 në javë",
      "Për Facebook dhe Instagram",
      "Në ngjyrat dhe stilin e brendit tuaj",
    ],
  },
  {
    id: "chatbot",
    group: "automation",
    name: "Chatbot AI",
    price: 120,
    billing: "monthly",
    description: "Asistent që u përgjigjet klientëve tuaj në çdo orë, në gjuhën e tyre.",
    includes: [
      "Përgjigje 24/7 në WhatsApp, Instagram dhe Messenger",
      "Pyetjet e shpeshta, oraret dhe shërbimet",
      "Mbledh kërkesat për termine",
      "I mësuar me informatat e biznesit tuaj",
      "E kalon bisedën te stafi kur duhet",
    ],
  },
  {
    id: "crm",
    group: "automation",
    name: "Integrim CRM",
    price: 130,
    billing: "monthly",
    description: "Një vend i vetëm ku ruhet dhe ndiqet çdo klient që ju shkruan.",
    includes: [
      "Çdo kontakt nga reklamat dhe mesazhet ruhet automatikisht",
      "Shihni nga cili kanal erdhi çdo klient",
      "Statusi i çdo klienti: i ri, në bisedë, me termin",
      "Kujtesa për klientët që duhen ndjekur",
    ],
  },
  {
    id: "chatbot_crm",
    group: "automation",
    name: "Chatbot AI + Integrim CRM",
    price: 250,
    billing: "monthly",
    description: "Chatbot-i i dërgon vetë kontaktet në CRM, pa punë me dorë.",
    includes: [],
    replaces: ["chatbot", "crm"],
  },
];

export const TERMS: Term[] = [
  {
    title: "Buxheti i reklamave",
    text: "Paguhet nga klienti direkt te Meta, dhe nuk hyn në çmimet tona.",
  },
  {
    title: "Kohëzgjatja",
    text: "Reklamat kërkojnë minimum 3 muaj: muaji i parë shërben kryesisht për testim.",
  },
  {
    title: "Paketat",
    text: "Shërbimet kombinohen lirshëm. Për më shumë shërbime bashkë, bëjmë ofertë të veçantë.",
  },
];

export const PAGE_COPY = {
  coverTitle: "Çmimorja",
  coverIntro:
    "Shërbimet tona dhe çmimet, të qarta që në fillim. Çdo shërbim merret edhe veç e veç.",
  servicesKicker: "Shërbimet",
  servicesTitle: "Prania online dhe reklamat",
  servicesSub:
    "Nga vendi ku klientët ju gjejnë, te reklamat që i sjellin. Të gjitha çmimet janë në euro.",
  automationKicker: "Automatizim",
  automationTitle: "Asnjë klient pa përgjigje",
  automationSub:
    "Kur reklamat sjellin shumë mesazhe, shpejtësia e përgjigjes vendos nëse klienti rezervon. Këto dy shërbime merren veç e veç ose bashkë.",
  ctaTitle: "Le të gjejmë bashkë çka i duhet biznesit tuaj",
  ctaText: "Na shkruani ose na thirrni, dhe ju përgatisim një plan të shkurtër për biznesin tuaj.",
  chips: ["Website", "Google Maps", "Meta Ads", "Dizajn", "Chatbot AI", "Integrim CRM"],
};

/** Short chip label for the cover. */
export const CHIP: Record<string, string> = {
  website: "Website",
  google_maps: "Google Maps",
  facebook: "Faqja në Facebook",
  meta_design: "Meta Ads + dizajn",
  meta_only: "Meta Ads",
  design_only: "Dizajn",
  chatbot: "Chatbot AI",
  crm: "Integrim CRM",
  chatbot_crm: "Chatbot AI + CRM",
};

export const PRICE_SUFFIX: Record<Billing, string> = {
  one_time: "një herë",
  monthly: "/ muaj",
  per_location: "për lokacion",
};

export const serviceById = (id: string) => SERVICES.find((s) => s.id === id);
export const isMonthly = (s: Service) => s.billing === "monthly";
