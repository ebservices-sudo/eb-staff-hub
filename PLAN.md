# EB Staff Hub: upgrade plan

Status (live on main):
- **Done:** design system, layout, login, mobile navigation, search (Ctrl/⌘+K), quick add, PWA, EU dates; Çmimorja (per-client price list + PDF, editable prices, website 350 €); proposals saved from the Çmimorja with status timeline, edit, delete; contracts in the new design with edit/delete and the price fix; Gjej biznese (OpenStreetMap) with lead quality; dark mode remembered per user.
- **Blocked on database access:** roles/invitations, new lead statuses, services table, AI features, public links, and **Phase 11 (Lead Score)** below.
- **Phase 11 (Lead Score) is built but switched OFF** (`src/lib/features.ts`). It now runs fully free (no paid keys: PageSpeed without a key, Google/Instagram facts typed in by hand, pitch written by rules in code). It is switched on only after the database is moved off Lovable Cloud and it is tested end to end.

Change of plan (your call): no localhost review; work goes straight to `main` on GitHub.

## Your rules (fixed)

1. **Your leads, calls and follow-ups stay exactly as they are.** I never edit, move, reassign, clean or delete any existing lead, call, follow-up or meeting. Database changes only **add** new, empty columns and new tables next to them, so nothing you've already saved changes. The old fields stay where they are.
2. **Nothing goes live without your word.** I work on the branch `claude/amazing-mccarthy-39hcc8`, never on `main`. The live site only changes when you say so.
3. **You check everything on localhost first.** After each phase you run the app on your own computer (`http://localhost:3000`, steps below) and approve or ask for changes.
4. **Hosting moves to Cloudflare (free)** at the very end, when you say go. Netlify gets switched off.
5. One commit per phase, and each phase ends with a summary, the manual steps for you, and a test checklist.

### Running it on localhost (once per phase)
You need Node.js 22 and Git installed. The first time:
```
git clone https://github.com/ebservices-sudo/eb-staff-hub.git
cd eb-staff-hub
git checkout claude/amazing-mccarthy-39hcc8
npm install
npm run dev
```
Then open http://localhost:3000. After that, for each new phase: `git pull`, then `npm install`, then `npm run dev`.
(Alternative: connect your computer to this session with Remote Control in the Claude desktop app, and I start it for you.)

**Localhost uses the same live database**, so you log in with your normal account. That's why rule 1 matters: new database tables and columns are added only after you OK them, and they never change existing rows.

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
| Design reference | Light inspiration from IDE-Cert's **admin panel**, not its website hero: dark sidebar, white cards with 1px borders, small uppercase labels, big tabular numbers, calm grey table headers. Brand colors and type come from your Çmimorja PDF |

## Key technical decisions

1. **Supabase does the secure work.** Claude, Google Places, invitations and public client links all run in **Supabase Edge Functions**. API keys are stored only in Supabase secrets. The web server and browser never hold a secret. (This also means the web host never needs the service-role key.)
2. **Brand and settings live in the database**, in one `org_settings` row (name, tagline, logo, colors, phones, email, website, terms). The UI reads them through one `useBrand()` hook, so nothing says "EB Services" in code. Tables get no `org_id` yet, but nothing blocks adding it later.
3. **Prices come only from `services`.** Offers copy the price at save time (so old offers don't change if prices change later) and keep a link to the service.
4. **Audit log via database triggers.** Status, price, deletion and role changes are recorded by Postgres itself (`audit_log`), so no screen can forget to log.
5. **PDF = print-ready HTML.** The offer/proposal is a real A4 HTML page with print CSS. "Shkarko PDF" opens the print dialog with "Save as PDF" preselected, which gives crisp vector text identical to the screen. (A one-click server-side PDF needs a headless browser; I can add that later if the print flow isn't enough.)
6. **Fonts:** in the CRM, Bricolage Grotesque for headings and **Inter** for body text (easier to read in dense tables and numbers). Offers, proposals and contracts use Bricolage throughout, exactly like the Çmimorja PDF.
7. **Claude model:** `claude-sonnet-5-5` (latest Sonnet), via the official Anthropic SDK inside the Edge Function, with structured JSON output validated against a schema. The function rejects any service not in the catalog and recalculates every price from the catalog, so Claude cannot invent services or prices.

---

## Phase 1: Plan + backup
- This plan.
- **Full backup before any migration:** every table exported to JSON + CSV (plus the user list), delivered to you as a zip. The backup contains client phone numbers, so it is **not** committed to git.
- How I take it depends on database access (see "What I need from you" #1).

## Phase 2: Design system, login, roles, navigation, PWA
- Design tokens (CSS variables) for light + dark, default light, taken from the Çmimorja PDF: navy `#0D0D1C`, heading indigo `#1C1C65`, accent `#322EBD`, card grey `#F5F7FC`, soft blue `#DDE6F6`, lines `#E2E7F1`, muted text `#5A6378`. 1px borders, soft shadows, no flashy effects. Theme toggle saved per user.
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

## Phase 3: Leads, follow-ups, pipeline (existing data untouched)
Schema (all additive: new empty columns/tables, existing rows untouched):
- Stage `former_client`. `lost_reason` limited to: Own team / Budget / Timing, not now / Already has a provider / Not interested / Wrong number / No answer. `recontact_at` date → shows in Follow-ups when due. `client_ended_at` for former clients.
- `industries` table (sq/en names, order, active), seeded with your 9 entries, editable by owners. New column `leads.industry_id` used for new/edited leads; existing leads keep showing their current industry text until you pick one yourself.
- `contact_name` + `contact_role` for new/edited leads; existing leads keep showing their current contact text.
- `available_hours` (weekly windows, e.g. Mon–Fri 09:00–14:00). The follow-up picker suggests the first free slot inside them instead of 10:00, and warns if you pick a time outside them.
- Phone validation in the form: new or edited numbers are saved as `+383XXXXXXXX`. Existing numbers stay as typed; the Call/WhatsApp buttons convert them on the fly (`049 972 442` → `+38349972442`), so they work without touching the data.
- Salesperson defaults to whoever creates the lead, or whoever logs the first call.

Behaviour:
- Saving Contacted / Responded / Interested / Meeting **requires** a next follow-up (Nesër · 3 ditë · 1 javë · Zgjidh).
- Completing a Meeting follow-up asks for the outcome and moves the stage (e.g. → Proposal, → Lost with reason).
- When **you** mark a lead Lost, the app asks for the reason and whether to cancel its open follow-ups (cancelled, never deleted). Former client asks for the end date and an optional re-contact date.
- Pipeline cards: industry, deal value, priority, salesperson, next follow-up, plus drag & drop (desktop) and a "move to" menu (mobile).
- Bulk actions in the leads list: assign, change stage, set follow-up.

**No automatic data cleanup.** Per your rule, I don't change any existing lead, call or follow-up: no phone rewriting, no industry merging, no contact splitting, no reassigning, no clearing dates. Instead:
- A **"Kërkon kontroll"** (needs review) filter in the leads list shows leads with an unrecognised industry, a phone that isn't +383, no phone, or a Lost status with an open follow-up. You fix them yourself, one by one, if and when you want.
- NIL Dental Studio → Former client: you do it yourself with the new status (one click), or tell me explicitly to do it.
- The 4 Alba Dent test **proposals** (not leads) → archived, hidden but not deleted. **Only after your explicit OK.**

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
- Template matching your "Çmimorja" PDF: navy cover with a big Bricolage title, service chips and a bottom contact bar; white service pages with "Pagesë një herë / Pagesë mujore" headers (same wording as your PDF) and price cards (the recommended one navy with a "Rekomandohet" badge, the others light grey, blue check-marks); final page "Kushtet" + call to action. A4, print CSS.
- Export: PDF, a client link (tokenized, read-only, expires after 30 days by default), save as a draft linked to the lead. Saving → lead moves to Proposal and deal value is set.

## Phase 7: Proposals & contracts
- Same design language as the price list. Footer "EB Services · Digital Growth Solutions", ebserviceks@gmail.com, both phones (from `org_settings`). "Vlen deri" defaults to +30 days. Prices from the catalog.
- Every new proposal/contract must be linked to a lead (required in the form).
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

## Phase 10: Move hosting to Cloudflare (only when you say go)
- The app already builds for Cloudflare Workers out of the box, so no code changes are needed. Deploy to the free Workers plan.
- Domain: free `*.workers.dev` address, or `crm.ebservicesks.com` if that domain's DNS is on Cloudflare (also free).
- Add the new address to Supabase's allowed login URLs, test, then turn off the Netlify site so it stops using credits.

---

## Phase 11: Lead Score ("Analizo") — built, switched off

**Goal:** open a lead, press **Analizo**, and in about 20 seconds see what's holding the business back online, how we'd help them get more clients, and a 0–100 score that says who to call first. For us only.

### How it runs
- One Supabase Edge Function, `lead-intel`, does each step on the server with the secret keys. The browser calls it step by step, so the step list is live and you can answer questions halfway (pick the right Google match, confirm the Instagram handle):
  `Google ✓ → Website ✓ → Instagram ✓ → Pikët ✓ → Pitch ✓`
- Each step can end as ✓ done, ✕ failed, or **"nuk u kontrollua"** (not checked). Not checked is never treated as a weakness and scores 0 points.
- Steps run in parallel where possible (Google + website + PageSpeed), so the target is about 20 s. PageSpeed is the slowest; after 40 s it is marked "nuk u kontrollua" instead of blocking the rest.
- Results are kept 7 days ("Ri-analizo" forces a fresh run). Every API call is logged with its cost.

### What gets checked (official APIs only)
| Source | API | What we read |
|---|---|---|
| Google Business | Places API (New): Text Search, then Place Details | rating, review count, photo count, opening hours, website, phone, open/closed status, Maps link. Profile counts as **complete** with hours + phone + website + ≥10 photos. With several matches you pick one; the choice is saved on the lead (`google_place_id`) so it's never asked again. |
| Website | PageSpeed Insights API (mobile) | speed score, mobile-friendly (viewport, tap targets), **Meta Pixel installed** (seen in the page's network requests, which is official data, not scraping) |
| Website | one normal page request, like a visitor opening the homepage | call link, WhatsApp link, booking button or form, links to Instagram/Facebook. **Your OK needed:** this reads only the business's own homepage, once per analysis. Without it, contact/booking detection is "nuk u kontrollua". |
| Website = social link | rule | flagged when the "website" is only Facebook / Instagram / Linktree / similar |
| Instagram | Graph API Business Discovery (via our EB Services account) | followers, posts per month, last post date, engagement rate (average likes + comments of the last 12 posts ÷ followers). Handle taken from the lead, else found on the website; **you confirm it** before it's used. Only works for Business/Creator accounts; for personal or private ones it shows "nuk u kontrollua". |
| Meta ads | manual | field **Po / Jo / Nuk dihet** + button to Meta Ad Library for this business (the API doesn't reliably cover Kosovo) |

### Scoring (in code, explainable, tunable)
Two scores, each 0–100:
- **NEED**: how much we can help them grow.
- **FIT**: a good client for us (popular, in our niches, can pay).

Combined: `score = NEED × 0.5 + FIT × 0.5` → **Hot ≥ 70 · Warm 45–69 · Cold < 45**. Extra rule: if FIT < 30, the lead can't be Hot (a needy business that can't pay isn't a priority).

Default rules (all weights and thresholds editable in **Cilësimet → Pikët e lead-it**):

| NEED rule | Points | FIT rule | Points |
|---|---|---|---|
| No website | 25 | Core niche (dental, aesthetic, polyclinic/lab) | 25 |
| "Website" is only a social/Linktree link | 20 | Other target niche (physio, chiro, vet, rent a car, fitness) | 15 |
| Slow on mobile (PageSpeed < 50) | 10 | ≥ 100 Google reviews | 20 |
| Medium speed (50–69) | 5 | 40–99 reviews | 12 |
| No call/WhatsApp/booking button | 10 | 15–39 reviews | 6 |
| No Meta Pixel (has a website) | 8 | Rating ≥ 4.5 | 8 |
| < 20 Google reviews | 10 | Several locations | 10 |
| Rating < 4.2 | 5 | Instagram ≥ 2,000 followers | 8 |
| Google profile incomplete | 8 | Instagram 500–1,999 followers | 4 |
| No Instagram business account | 10 | Already runs Meta ads (they spend) | 8 |
| Last Instagram post > 30 days ago | 10 | Own-domain website (they invested) | 6 |
| < 4 posts per month | 6 | Complete Google profile | 5 |
| Engagement < 1% | 4 | Business closed (Google) | FIT = 0 |
| Not running Meta ads | 8 | | |

- Each score = points earned ÷ points possible **among the rules that could be checked**. So missing data neither helps nor hurts, and a coverage line shows e.g. "3 nga 4 burime u kontrolluan".
- "Pse ky score" lists every rule, fired or not, with its points, and unchecked ones as "nuk u kontrollua · 0".
- The same scoring code runs in the browser (live preview when you change weights) and on the server (batch).

### The pitch (Claude API, `claude-sonnet-5-5`)
Claude gets only the collected facts, each with an id (e.g. `google.reviews = 12`), plus our catalog and terms. It returns structured JSON:
- **1–3 services** that would grow them most. Each has a short reason that **must cite fact ids**, and a suggested package with prices from our catalog.
- **WhatsApp opener** (button "Hap në WhatsApp" with the text filled in) and a **30-second call opener**.
- **The 2 most likely objections**, each with an answer.

Guards in code: a reason citing a fact id that doesn't exist is dropped; a service not in the catalog is dropped; prices are always recalculated from the catalog, so Claude can't invent facts, services or prices. Albanian by default; English is the default when the phone isn't +383, and there's a toggle.

### Across the CRM
- Score badge (e.g. **82 Hot**) on lead cards, the leads list and the pipeline; sort by score so the hottest are on top.
- **Analizo të gjitha** (owners): analyzes leads without a score, with a cost cap you set per run (default 5 $). It skips leads with an unclear Google match and puts them in a "duhet zgjedhur" list.
- **Ri-analizo** button; results cached 7 days; API cost logged per lead and per month.

### Database (additive only — existing data untouched)
- `lead_analyses`: one row per run, with facts, rules, scores, pitch, cost, steps and expiry. History is kept.
- `leads`: new empty columns `google_place_id`, `instagram_handle`, `meta_ads` (po/jo/nuk dihet), `lead_score`, `lead_tier`, `scored_at`. Nothing existing is changed.
- `scoring_settings`: one row of weights and thresholds; owners can edit.
- `api_usage_log`: provider, units, cost per call.
- RLS on all of them: the team reads, owners change settings, only the Edge Function writes costs.

### Cost per analysis (estimates; checked against real billing during testing)
| | ≈ per lead |
|---|---|
| Google Places (search + details) | 0.04–0.06 $ (Google's free monthly allowance may cover our volume) |
| PageSpeed | free |
| Instagram Graph | free |
| Claude pitch (≈ 4k tokens in, 1.5k out) | ≈ 0.02 $ |
| **Total** | **≈ 0.06–0.08 $** · all ~60 leads ≈ 5 $ |

### Keys you need and where they go
All of them go into **Supabase → Project Settings → Edge Functions → Secrets**. Never into the website, Netlify, or chat.

1. **Google** (`GOOGLE_API_KEY`): console.cloud.google.com → new project "EB Staff Hub" → add a billing account (Places requires one; set a budget alert of e.g. 10 $) → **APIs & Services → Library**, enable **Places API (New)** and **PageSpeed Insights API** → **Credentials → Create API key** → restrict it to those two APIs.
2. **Meta / Instagram** (`META_ACCESS_TOKEN`, `META_IG_USER_ID`):
   - the EB Services Instagram set as a **Business** account and linked to the EB Services Facebook Page;
   - developers.facebook.com → **Create app** (type Business);
   - in **Business Settings → System users**, create a system user, give it the Page and the Instagram account, and generate a token with `instagram_basic`, `pages_show_list`, `pages_read_engagement`, `business_management` (this kind of token doesn't expire). Meta changes these permission names now and then, so I'll confirm the exact list with you during setup.
   - I look up `META_IG_USER_ID` with the token.
3. **Anthropic** (`ANTHROPIC_API_KEY`): console.anthropic.com → API Keys → create; set a monthly spend limit (e.g. 20 $) under Billing.

### Testing (before I call it done)
On 5 real leads from our list, I compare every fact shown with the raw API answers, and you confirm the Google rating/reviews against Google Maps (my network can't open Google Maps). I report anything that didn't match.
For this I need: database access (see below), the keys above, and one approval so my session can reach our Supabase project.

### Ideas to make it sell better (tell me which you want)
1. **"Thirr së pari" on the dashboard:** today's call list = Hot/Warm leads ordered by score and days since last contact, with the WhatsApp/call opener one tap away.
2. **Pitch → Çmimore in one click:** the suggested package opens the Çmimorja prefilled, so the offer is ready during the call.
3. **What changed since last time:** on re-analysis, show differences ("tani ka website", "+40 recensione") as a reason to call again.
4. **Score in Gjej biznese:** analyze a found business before adding it, so only Hot/Warm ones become leads.
5. **Does the score work?** A dashboard of win rate by Hot/Warm/Cold. If Hot doesn't win more, we tune the weights.
6. **Objection log:** after a call, tick which objection came up; the pitch learns which ones are common in each niche.

### Status
- Built: scoring engine, Edge Function `lead-intel`, migration, lead panel, badges + score sorting in the list and
  pipeline, settings page with live preview and recalculation, "Analizo të gjitha" with cost cap, pitch → Çmimore.
- Tested with simulated API answers (whole flow, Google picker, Instagram confirm, "not set up" state).
- **Not yet tested on real leads**: needs the server function deployed to the new Supabase project (see README → "Turning it on").

## Phase 12: Secret PIN (second step after the password) — built, goes live with the new database
No email or SMS, no paid service. Migration `20261130120000_secret_pin.sql` (applied to the new project only).

- **Flow:** email + password as before → the server reads the real IP (`cf-connecting-ip`, then
  `x-forwarded-for`, `x-real-ip`) → no PIN yet: create one (typed twice) · known IP: straight in ·
  new IP: enter the PIN. A correct PIN saves the IP as known.
- **Server-enforced:** each session's `session_id` must be in `auth_session_gate` (written only by
  the server). A RESTRICTIVE policy on every table raises 42501 (API answers 403) for any other
  session, so a password-only session reads and writes nothing, even through the API directly.
- **PIN:** exactly 4 digits; repeated digits and runs (1234, 4321, 0123, 9876 …) blocked; bcrypt
  (cost 10, pgcrypto) in `user_pin_secrets`, which no client role can read.
- **Locks:** 5 wrong in a row → 15 min; 10 wrong since the last PIN success → locked until an owner
  unlocks; 10 wrong per IP per hour across accounts; every failure logged (`pin_failed_attempts`).
  A locked account can't enter even from a known IP.
- **Change / reset:** Profili im → Siguria (password + current PIN + new PIN twice). Owners on the
  Team page: reset PIN, unlock, clear known networks, see sign-ins. PIN change/reset and any
  password change clear the known IPs.
- **Needs on Cloudflare:** secret `SUPABASE_SERVICE_ROLE_KEY` (new project).
- **Tested:** database rules live on the new project with test users (pending session blocked,
  weak PINs, known/new IP, 5 → lock, 10 → owner lock, per-IP limit, owner actions, change/reset,
  password change); screens in the browser with mocked server answers.

## Phase 13: Financat (owners only) — built
Migration `20261224120000_finance.sql`: accounts (Online, Kesh) with starting balances, income and
expense entries in euros, and monthly entries booked by a daily job (`finance-recurring`) and when
an owner opens the page; foreign-currency ones are flagged to confirm the euro amount.
RLS: owners only plus the verified-session rule. The figures live only in the database.

## Moving off Lovable (in progress)
0. ✅ Code: no Lovable packages or code left (plain Vite config, Lovable error reporting and preview login broker removed, lockfile no longer downloads from Lovable's package mirror).
1. ✅ New Supabase project `fcoynkpuhxgvkoezpxxq` (EB Services, Frankfurt, free plan): all 11 migrations applied, RLS on every table, new-user trigger in place.
2. ✅ "Eksporto të dhënat" on Profili im (read-only JSON of every table).
3. ⏳ You: in the new project set Site URL / Redirect URLs, turn off public sign-ups, add the two users.
4. ✅ Export received (30.11.2026) and imported: 2 users (same ids), 48 leads, 56 calls, 23 tasks, 221 activities; verified identical row by row. Both owners are admin.
5. ⏳ Me: switch the site (`.env` + Cloudflare) to the new project, check counts together. The secret PIN goes live with this step (needs `SUPABASE_SERVICE_ROLE_KEY` on Cloudflare).
6. ⏳ You: disconnect Lovable from GitHub, then delete the Lovable project. Revoke the Supabase access token.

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
2. **Your OK on this plan**, including: Inter as body font in the CRM, print-to-PDF, and archiving (not deleting) the Alba Dent test proposals.
3. Later (Phase 2, I'll give exact steps): a Google OAuth client for "Sign in with Google", and adding `http://localhost:3000` + the final live URL to Supabase's allowed redirect URLs.
4. At the end (Phase 10): a Cloudflare account, and an API token entered through a secure form.
