# EB Staff Hub

Internal CRM of EB Services (Digital Growth Solutions): leads, calls, follow-ups, the price list (Çmimorja),
proposals, contracts, the business finder and Lead Score. Albanian first, English toggle.

- **Hosting:** Cloudflare Workers (free), built from `main` (`npm run build` → `npx wrangler deploy`; config in
  `wrangler.jsonc`). The old Netlify site (https://eb-staff-hub.netlify.app) is being retired.
- **Stack:** TanStack Start (React 19), Tailwind 4, shadcn/ui, Supabase (on Lovable Cloud)
- **Plan and status:** [`PLAN.md`](PLAN.md) · original Lovable brief: [`docs/original-brief.md`](docs/original-brief.md)

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Production build for Cloudflare: `npm run build` (default target), then `npx wrangler deploy`.

## Sign-in security (secret PIN)

After email + password, each user has a 4-digit secret PIN: created at the first sign-in, asked
again only from a network (IP) the user hasn't signed in from with the PIN before. The database
refuses all data to a session until that step is done. Owners reset PINs and unlock accounts on the
Team page. Details: `supabase/migrations/20261130120000_secret_pin.sql` and PLAN.md, phase 12.

Cloudflare needs one secret for it: **`SUPABASE_SERVICE_ROLE_KEY`** (Workers & Pages → eb-staff-hub →
Settings → Variables and Secrets → Add → type *Secret*).

## Where things are

| Path | What |
|---|---|
| `src/routes/pin.tsx`, `src/lib/pin/` | Secret PIN screen and server code |
| `src/routes/_authenticated/*` | App pages (leads, follow-ups, Çmimorja, proposals, contracts, finder, lead-score settings) |
| `supabase/functions/_shared/catalog.ts` | **The price list.** The only place prices live; the website and the server read it. |
| `supabase/functions/_shared/scoring.ts` | Lead Score rules (NEED × FIT). Same code runs in the browser and on the server. |
| `supabase/functions/lead-intel/` | Lead Score server function (Google, website, Instagram, Claude pitch) |
| `supabase/migrations/` | Database changes (additive only) |

---

## Lead Score ("Analizo")

> **Currently switched off** (`FEATURES.leadScore` in `src/lib/features.ts`) until the database is moved off
> Lovable Cloud. It works with **no paid keys**: PageSpeed runs without a key, Google Maps and Instagram numbers
> can be typed in by hand, and without a Claude key the pitch is written by rules in code
> (`supabase/functions/_shared/pitch-template.ts`). The keys below are optional and only make it automatic.

Open a lead → **Analizo**. In about 20 seconds it checks Google Business, the website and Instagram, scores the lead
0–100 (Hot / Warm / Cold) and writes the pitch: the 1–3 services that would help most, a WhatsApp opener, a call
opener and the two likely objections. Weights live in **Administrimi → Pikët e lead-it**.

### How it works

1. **Google Business:** Places API (New) Text Search → you pick the right match if there are several (saved on the
   lead) → Place Details: rating, reviews, photos, hours, website, phone, open/closed.
2. **Website:** PageSpeed Insights (mobile speed, mobile-friendly, Meta Pixel from the page's network requests) and one
   normal request to the homepage, like a visitor (call / WhatsApp / booking buttons, Instagram link). The homepage
   read can be switched off in settings. Facebook/Instagram/Linktree links are flagged as "not a real website".
3. **Instagram:** Graph API Business Discovery through our EB Services account: followers, posts in 30 days, last post,
   engagement. Only Business/Creator accounts can be read; others show "nuk u kontrollua".
4. **Meta ads:** manual Po / Jo / Nuk dihet + a button to Meta Ad Library.
5. **Score (in code, no AI):** every rule shows its points; anything not checked scores 0 and is left out of the maximum.
6. **Pitch (Claude `claude-sonnet-5-5`):** gets only the collected facts with ids and our catalog. The code drops any
   reason without a real fact id and any service not in the catalog, and recalculates prices from the catalog.

Results are kept 7 days (**Ri-analizo** runs again). **Analizo të gjitha** scores unscored open leads with a cost cap
(score only; the pitch is written when you open the lead). Every paid call is logged in `api_usage_log`, and the
server refuses new paid calls once the monthly cap is reached (default 20 $).

### What it costs (estimates — compare with your Google and Anthropic billing)

| | per analysis |
|---|---|
| Google Places Text Search + Place Details | ≈ 0.055 $ (Google's monthly free usage may cover our volume) |
| PageSpeed Insights | free |
| Instagram Graph API | free |
| Claude pitch | ≈ 0.02 $ |
| **Total** | **≈ 0.06–0.08 $** |

### Keys: what to get

1. **`GOOGLE_API_KEY`** (Places + PageSpeed)
   1. https://console.cloud.google.com → create a project "EB Staff Hub".
   2. **Billing** → link a billing account (required by Places). Add a **budget alert** (e.g. 10 $).
   3. **APIs & Services → Library** → enable **Places API (New)** and **PageSpeed Insights API**.
   4. **APIs & Services → Credentials → Create credentials → API key** → **Restrict key** → API restrictions: only
      those two APIs.
2. **`META_ACCESS_TOKEN`** and **`META_IG_USER_ID`** (Instagram)
   1. Make the EB Services Instagram a **Business** account and link it to the EB Services Facebook Page.
   2. https://developers.facebook.com → **Create app** → type **Business**.
   3. https://business.facebook.com → **Business settings → Users → System users** → add one (Admin) → **Assign
      assets**: the Facebook Page and the Instagram account.
   4. **Generate token** for your app with: `instagram_basic`, `pages_show_list`, `pages_read_engagement`,
      `business_management`. System-user tokens don't expire. (Meta renames permissions now and then; if one is
      missing, pick the closest Instagram/Pages read permission.)
   5. `META_IG_USER_ID`: open
      `https://graph.facebook.com/v23.0/me/accounts?fields=instagram_business_account&access_token=TOKEN`
      and copy the `instagram_business_account.id`.
3. **`ANTHROPIC_API_KEY`** (pitch)
   1. https://console.anthropic.com → **API Keys → Create key**.
   2. **Billing → Limits**: set a monthly spend limit (e.g. 20 $).

Optional: `MONTHLY_COST_CAP_USD` (default 20) and `META_GRAPH_VERSION` (default `v23.0`).

### Keys: where to paste them

Never in the website code, Netlify or chat. They go into the **Supabase Edge Function secrets** of this project.
The database runs on **Lovable Cloud**, so:

- **In Lovable:** open the project → **Cloud** → **Secrets** and add each name above with its value. (If you can't
  find it, ask Lovable's chat: "Add a secret named GOOGLE_API_KEY".)
- **If the project is ever moved to your own Supabase:** Supabase dashboard → **Project Settings → Edge Functions →
  Secrets**, or `supabase secrets set GOOGLE_API_KEY=...`.

### Turning it on (one time)

The code is in the repo; the database change and the server function still have to be applied to Lovable Cloud:

1. In Lovable's chat, ask:
   > Apply the SQL migration `supabase/migrations/20261129150000_lead_score.sql` exactly as written, then deploy the
   > edge function `supabase/functions/lead-intel` (it imports from `supabase/functions/_shared`).
2. Add the secrets above.
3. Open a lead → **Analizo**. Lead Score shows "nuk është aktivizuar ende" until steps 1–2 are done; the rest of the
   CRM works normally either way.

With your own Supabase and the CLI instead:

```bash
supabase db push
```
```bash
supabase functions deploy lead-intel
```
