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

/**
 * Draft service-contract text in Albanian. Filled in when a contract is created from a
 * proposal; always editable in the contract form. Have it reviewed before relying on it.
 */
export const CONTRACT_TERMS_DEFAULT = `1. Objekti i kontratës
Ofruesi i shërbimit i ofron Klientit shërbimet e listuara në këtë kontratë, me çmimet dhe kushtet e mëposhtme.

2. Kohëzgjatja
Kontrata fillon në datën e fillimit të shënuar në kontratë. Shërbimet mujore vazhdojnë çdo muaj derisa njëra palë ta ndërpresë kontratën. Për reklamat në Meta (Facebook dhe Instagram) kohëzgjatja minimale është 3 muaj, sepse muaji i parë shërben kryesisht për testim.

3. Pagesa
Shërbimet me pagesë një herë paguhen 50% para fillimit të punës dhe 50% në dorëzim. Shërbimet mujore paguhen në fillim të çdo muaji, brenda 7 ditëve nga data e faturës. Të gjitha çmimet janë në euro.

4. Buxheti i reklamave
Buxheti i reklamave paguhet nga Klienti direkt te Meta dhe nuk hyn në çmimet e kësaj kontrate.

5. Detyrimet e Klientit
Klienti i siguron në kohë informatat, fotot, qasjet në llogari (Facebook, Instagram, Google) dhe miratimet e nevojshme. Vonesat nga ana e Klientit mund ta shtyjnë afatin e dorëzimit.

6. Pronësia
Pas pagesës së plotë, website-i, domain-i dhe materialet e krijuara për Klientin i përkasin Klientit. Faqet në rrjete sociale dhe llogaritë e reklamave mbeten në pronësi të Klientit.

7. Konfidencialiteti
Palët i ruajnë si konfidenciale informatat e biznesit të palës tjetër, edhe pas përfundimit të kontratës.

8. Ndërprerja
Secila palë mund ta ndërpresë kontratën me njoftim me shkrim të paktën 30 ditë më parë, duke respektuar kohëzgjatjen minimale për reklamat. Shërbimet e kryera deri në ditën e ndërprerjes paguhen.

9. Mosmarrëveshjet
Palët përpiqen t'i zgjidhin mosmarrëveshjet me marrëveshje. Nëse kjo nuk arrihet, kompetente është gjykata në Prishtinë, sipas ligjeve të Republikës së Kosovës.`;
