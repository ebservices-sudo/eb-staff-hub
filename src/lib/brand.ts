/**
 * Brand settings. Everything the app shows about the agency comes from here, so the
 * CRM can later be set up for a client ("Integrim CRM") by changing data, not code.
 * These are the defaults; once the `org_settings` table exists they are loaded from it.
 */
export interface Brand {
  name: string;
  appName: string;
  tagline: string;
  website: string;
  email: string;
  phones: string[];
  logo: string;
  logoMark: string;
  /** City used as the default for searches and new leads. */
  defaultCity: string;
}

export const DEFAULT_BRAND: Brand = {
  name: "EB Services",
  appName: "EB Staff Hub",
  tagline: "Digital Growth Solutions",
  website: "ebservicesks.com",
  email: "ebserviceks@gmail.com",
  phones: ["+383 49 972 442", "+383 45 181 836"],
  logo: "/eb-services-logo.png",
  logoMark: "/icons/icon-192.png",
  defaultCity: "Prishtinë",
};

export function useBrand(): Brand {
  return DEFAULT_BRAND;
}
