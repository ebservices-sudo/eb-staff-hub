# EB Services CRM

Build an internal CRM for EB Services (dental AI receptionist business). Same visual theme as ebservicesks.lovable.app: dark background #020819, primary #3794ff, accent #00bbf1, Inter font, glass/gradient cards, rounded-3xl, subtle glows. Albanian primary with English toggle.

Auth: Email + password login only (Lovable Cloud). No public signup — I'll create staff accounts manually.

Pages (all behind auth):

Dashboard — stats cards: total leads, leads by status, pipeline value (sum of open deals), deals won this month, conversion rate. Recent activity list.

Leads — table + "New Lead" dialog. Fields: name, clinic/company, phone, email, source (Instagram/WhatsApp/Referral/Website/Other), status (New/Contacted/Qualified/Lost), notes, created date. Filter by status, search by name.

Deals — kanban board with columns: Discovery → Proposal Sent → Negotiation → Won → Lost. Card shows client, value (€), expected close date. Drag between columns. Link each deal to a lead.

Proposals — list + "New Proposal" form. Fields: client, title, intro text, line items (description + qty + unit price, auto-total), status (Draft/Sent/Accepted/Rejected), valid-until date. Detail page renders a clean printable/PDF-style proposal with EB Services branding.

Layout: sidebar navigation (Dashboard, Leads, Deals, Proposals, Sign out) + top bar with language toggle and user email.

Use Lovable Cloud for auth + database. Enable RLS so only authenticated staff can read/write. Include a user_roles table with admin/staff enum for future permission control.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://eb-staff-hub.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/79ac3df6-c56a-4222-b726-9c4164b55a06).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
