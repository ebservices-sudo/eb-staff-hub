# EB Staff Hub: upgrade plan

Status: **waiting for approval**. No phase starts until you say OK.

## How you review each phase

- I work on the branch `claude/amazing-mccarthy-39hcc8`, never on `main`. The live site (eb-staff-hub.netlify.app) and Lovable only change when you approve a phase and it's merged into `main`.
- Each push builds a **preview link**: https://claude-amazing-mccarthy-39hcc8--eb-staff-hub.netlify.app. Open it on your laptop and your phone and log in with your normal account.
- **The preview uses the same live database.** So the app code can be previewed freely, but **database changes (migrations) only run after you OK them**. Every migration only adds columns or tables, so the live site keeps working while you review. Nothing is renamed or dropped until the final phase, and only with your OK.
- One commit per phase. Each phase ends with: a summary, manual steps for you, and a test checklist.

## What I found in the code (short)

| Area | Today |
|---|---|
| Stack | TanStack Start (React 19, SSR), Tailwind 4, shadcn/ui, Supabase, react-query |
| Tables | leads, calls, tasks (follow-ups), activities, proposals + items, contracts + items, deals (old, unused in nav), profiles, user_roles |
| Roles | `admin` / `staff` only. Euron should be admin via a migration, but the UI shows "Staff" because the role check is cached / the migration may not have run |
| Follow-ups | `tasks` with kind `followup`. Presets hard-code 10:00 (`src/lib/crm.ts` `presetDate`) |
| Pipeline card | shows `clinic` first, then industry (`pipeline.tsx:81`) |
| Industry | free text plus suggestions from existing values |
| Phones | stored as typed; WhatsApp link only strips non-digits |
| Documents | `brand-document.tsx` hard-codes "AI-Powered Solutions", hello@ebservicesks.com, "AI Automation for Dental Clinics" |
| Public links | server function using `SUPABASE_SERVICE_ROLE_KEY` on the web server |
| Dates | `toLocaleDateString()` → browser locale (US format on most devices) |
| Lovable badge | injected by lovable.app hosting, not by our code. Already gone on Netlify |
| Design reference | IDE-Cert: ink #141414, white/mist surfaces, 1px lines, Archivo body font, uppercase kickers |

## Key technical decisions

1. **Supabase does the secure work.** Claude, Google Places, invitations and public client links all run in **Supabase Edge Functions**. API keys are stored only in Supabase secrets. The web server and browser never hold a secret. (This also means Netlify no longer needs the service-role key.)
2. **Brand and settings live in the database**, in one `org_settings` row (name, tagline, logo, colors, phones, email, website, terms). The UI reads them through one `useBrand()` hook, so nothing says "EB Services" in code. Tables get no `org_id` yet, but nothing blocks adding it later.
3. **Prices come only from `services`.** Offers copy the price at save time (so old offers don't change if prices change later) and keep a link to the service.
4. **Audit log via database triggers.** Status, price, deletion and role changes are recorded by Postgres itself (`audit_log`), so no screen can forget to log.
5. **PDF = print-ready HTML.** The offer/proposal is a real A4 HTML page with print CSS. "Shkarko PDF" opens the print dialog with "Save as PDF" preselected, which gives crisp vector text identical to the screen. (A one-click server-side PDF needs a headless browser; I can add that later if the print flow isn't enough.)
6. **Fonts:** Bricolage Grotesque for headings, **Inter** for body text (better for dense tables and numbers than Archivo; switching is a one-line change).
7. **Claude model:** `claude-sonnet-5-5` (latest Sonnet), via the official Anthropic SDK inside the Edge Function, with structured JSON output validated against a schema. The function rejects any service not in the catalog and recalculates every price from the catalog, so Claude cannot invent services or prices.

---

## Phase 1: Plan + backup
- This plan.
- **Full backup before any migration:** every table exported to JSON + CSV (plus the user list), delivered to you as a zip. The backup contains client phone numbers, so it is **not** committed to git.
- How I take it depends on database access (see "What I need from you" #1).

## Phase 2: Design system, login, roles, navigation, PWA
- Design tokens (CSS variables) for light + dark, default light: navy `#0F1020`, EB blue accent (taken from the logo), white/grey surfaces, 1px borders, soft shadows. Theme toggle saved per user.
- Logo used exactly as the file in `public/`. Favicon, apple-touch and PWA icons are **cropped** from it (the three circles on their own gradient), not redrawn.
- New login page: Google sign-in, email/password, "Më mbaj mend", password reset by email.
- Roles: add `owner`. Euron + Elias → Owner. Owners invite by email (Edge Function) and change roles in "Ekipi". Google sign-in only works for invited emails; anyone else sees "Nuk keni qasje".
- Profile page: name, avatar (Storage), phone, language, weekly call target.
- `audit_log` table + triggers, with an "Historiku i ndryshimeve" view for owners.
- New app shell: sidebar on desktop, **bottom navigation on mobile** (Sot · Lead-et · + · Thirrjet · Më shumë).
- Command palette (Ctrl/Cmd+K): search leads, calls, offers, contracts; quick actions. Keyboard shortcuts (`N` new lead, `L` log call, `/` search, `G then D/L/P` go to…), with a `?` help sheet.
- Quick-add lead (name + phone only). One-tap Call / WhatsApp button component used everywhere.
- Installable PWA: manifest + small service worker (caches the app shell only, never client data).
- Shared building blocks: empty states, skeletons, toasts with clear Albanian copy, EU dates (`DD.MM.YYYY`, 24h), `€` formatting.
- SQ/EN: every string goes through the dictionary; I'll fill in missing EN keys and fix SQ spelling.

## Phase 3: Leads, follow-ups, pipeline + data cleanup
Schema (all additive):
- Stage `former_client`. `lost_reason` limited to: Own team / Budget / Timing, not now / Already has a provider / Not interested / Wrong number / No answer. `recontact_at` date → shows in Follow-ups when due. `client_ended_at` for former clients.
- `industries` table (sq/en names, order, active), seeded with your 9 entries, editable by owners. `leads.industry_id`; the old text kept as `industry_legacy`.
- `contact_name` + `contact_role` (old `contact_person` kept until cleanup is approved).
- `available_hours` (weekly windows, e.g. Mon–Fri 09:00–14:00). The follow-up picker suggests the first free slot inside them instead of 10:00, and warns if you pick a time outside them.
- `phone` stored as `+383XXXXXXXX`; validation in the form; `phone_needs_review` flag.
- Salesperson defaults to whoever creates the lead, or whoever logs the first call.

Behaviour:
- Saving Contacted / Responded / Interested / Meeting **requires** a next follow-up (Nesër · 3 ditë · 1 javë · Zgjidh).
- Completing a Meeting follow-up asks for the outcome and moves the stage (e.g. → Proposal, → Lost with reason).
- Lost clears open follow-ups; Former client asks for the end date and an optional re-contact date.
- Pipeline cards: industry, deal value, priority, salesperson, next follow-up, plus drag & drop (desktop) and a "move to" menu (mobile).
- Bulk actions in the leads list: assign, change stage, set follow-up.

**Data cleanup:** an owner-only review screen. Each proposed change appears as a row (lead · field · old → new) with a checkbox, and nothing is applied until you press "Apply":
- industry spellings → the 9 industries (unmatched → "Other" + flagged);
- phones → +383; the +377 number and leads without a phone → flagged for manual review, not guessed;
- role words ("pronari", "Recepsionistja", …) moved from contact name to contact role;
- follow-ups cleared on Lost leads;
- NIL Dental Studio → Former client (ended 11.2026);
- salesperson → whoever logged most calls on each lead;
- the 4 Alba Dent test proposals → archived (`archived_at`, hidden). **Only after your explicit OK.**

## Phase 4: Dashboard
- "Sot" labels on all tiles; "Kë të kontaktoj sot" list at the top (overdue + today + re-contact dates), with Call/WhatsApp buttons.
- Weekly activity: calls per person per week vs. their target, last 12 weeks, red warning on weeks below target (the Oct–Nov gap would show as empty red weeks).
- Funnel New → Contacted → Meeting → Proposal → Won with conversion %; win rate by industry.
- "Answered / reached" counts `connected`, `callback` and `not_interested`.
- MRR = sum of monthly services on active (Won) clients' accepted offers.

## Phase 5: Services & price list ("Shërbimet & Çmimet")
- `services` (name sq/en, description sq/en, includes list, price, billing: one-time / monthly / per location, recommended flag, active, order) seeded with exactly your 9 prices.
- `service_terms` (editable rules) seeded with the 3 terms (ad budget paid to Meta, 3-month minimum for ads, combinations + bundle offers).
- Owner-only editing; price changes go to the audit log.

## Phase 6: AI offer builder ("Krijo çmimore")
- Button on every lead + its own page.
- Edge Function `offer-ai`: sends Claude the lead, industry, notes, every call + notes, website/Instagram, the full catalog + terms, and our recommendation rules. Claude returns JSON: services + quantities, discount, an Albanian intro tailored to the client, and its reasoning.
- Chat next to a live A4 preview. Each instruction ("hiqe chatbotin", "shto Google Maps për 2 lokacione", "bëje 10% zbritje në paketë", "çmimi total mos me kalu 250 €") returns an updated JSON, and the preview re-renders instantly. Server-side guard: catalog services only, catalog prices only, discounts always shown as a separate line.
- Template matching your "Çmimorja" PDF: navy cover with a big Bricolage title, service chips and a bottom contact bar; white service pages with "pagesë njëherëshe / pagesë mujore" headers and price cards (the recommended one navy with a "Rekomandohet" badge, the others light grey, blue check-marks); final page "Kushtet" + call to action. A4, print CSS.
- Export: PDF, a client link (tokenized, read-only, expires after 30 days by default), save as a draft linked to the lead. Saving → lead moves to Proposal and deal value is set.

## Phase 7: Proposals & contracts
- Same design language as the price list. Footer "EB Services · Digital Growth Solutions", ebserviceks@gmail.com, both phones (from `org_settings`). "Vlen deri" defaults to +30 days. Prices from the catalog.
- Every proposal/contract must have a lead (enforced in the UI now; in the database once the test data is archived).
- "Krijo kontratë nga oferta": an Albanian service contract filled with the client's details, services and prices, billing schedule, 3-month ads minimum, ad budget clause, start date and signature blocks. The legal text is an editable template in settings.
- Public link: the client can **accept online** (name + date + checkbox) or reject. Accepting → lead becomes Won, deal value is set, and you're offered "create contract".
- Status timeline Draft → Sent → Viewed → Accepted / Rejected; "Viewed" is recorded the first time the link opens.

## Phase 8: AI Business Finder ("Gjej biznese")
- Pick a niche and a city (default Prishtina) → Edge Function `places-search` → Google **Places API (New) Text Search** (official API only, no scraping), with a field mask limited to what we show.
- Results: name, category, address, rating, review count, phone, website, Maps link; "Already a lead" badge (match on normalized phone or name).
- Claude scores each business 1–10 against your criteria and writes a one-line Albanian pitch angle.
- "Shto te lead-et" / "Shto të zgjedhurit" (fills industry, phone, website, address, source = AI Finder).
- Helper links: ARBK search (arbk.rks-gov.net) and Meta Ad Library search.
- Cache: the same niche + city within 30 days is served from the database at no cost; the cost estimate is shown before and after each search.

## Phase 9: Polish, QA, README
- Mobile pass on every page, both themes, SQ/EN, Albanian spelling check (ë, ç) across the dictionary.
- RLS review of every table (owner/admin see all; staff see their own leads plus those leads' calls, tasks and offers; public access only through Edge Functions).
- README: setting `ANTHROPIC_API_KEY` and `GOOGLE_PLACES_API_KEY`, deploying Edge Functions, how the AI features work and what they cost.

---

## Expected running costs (estimates, verified in phases 6 and 8)
- **Claude Sonnet 5.5**: $2 per million input tokens, $10 per million output tokens.
  - New offer (lead + call history + catalog ≈ 8–12k tokens in, ~2k out): **≈ $0.04–0.06**.
  - One chat edit: **≈ $0.02–0.04** (cheaper with prompt caching).
  - Scoring 20 businesses: **≈ $0.03–0.05**.
- **Google Places Text Search (New)**: about **$0.035 per search of up to 20 results** at the field level we need, after Google's monthly free usage. Cached repeats cost $0.
- Realistic monthly total for two people: **under $10**.

## What I need from you before starting

1. **Database access (blocking).** Is the Supabase project (`kwqlhypukufnwgtrkgre`) **Lovable Cloud**, or **your own Supabase account**?
   - **Own Supabase account:** give me a Supabase **access token** through the secure form I'll open (never paste it in chat). Then I can take the backup, run approved migrations, deploy Edge Functions and you set the AI keys in Supabase.
   - **Lovable Cloud:** there's no direct access for me, and disconnecting Lovable would leave you without a way to manage the database. I'd recommend moving to your own free Supabase project first (I can do the move with you; it's half a day of work and also gives you real backups).
2. **The "Çmimorja" PDF** you use in client meetings (or screenshots of each page), so I can match it exactly.
3. **Your OK on this plan**, including: Inter as body font, print-to-PDF, re-contact dates showing in Follow-ups, and archiving (not deleting) the Alba Dent proposals.
4. Later (Phase 2, I'll give exact steps): a Google OAuth client for "Sign in with Google", and adding the preview + live URLs to Supabase's allowed redirect URLs.
