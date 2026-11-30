# EB Staff Hub: notes for coding agents

- Hosting: Cloudflare Workers, built automatically from `main` (`bun run build` → `npx wrangler deploy`).
  Every push to `main` goes live, so keep `main` building and ask before pushing to it.
- Database and login: Supabase (project `fcoynkpuhxgvkoezpxxq`). Schema changes are additive migrations
  in `supabase/migrations/`; every table has RLS, plus the "verified session" rule of the secret PIN.
- Never put secret keys in the code or in `.env`; only the public publishable key belongs there.
- Avoid rewriting pushed history (no force pushes, no rebasing/amending pushed commits).
