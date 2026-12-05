# SA Ranking — Student Assistant performance leaderboard

Supervisors rate Student Assistants (SAs) on 6 criteria with 1–5 stars. A public leaderboard shows the ranking and a per-criterion breakdown. React powers sign-in and the rating form; Vue powers the leaderboard and admin panel; Supabase stores the data.

## How scoring works
Each supervisor's score = average of their 6 star ratings. Overall = average of all supervisors' scores (every supervisor counts equally). Ties break by how many supervisors rated. One rating per supervisor, student and month; saving again updates it.

## Roles
- **Supervisor** (3 accounts): rates students; sees only their own ratings.
- **Admin** (you): adds or deactivates students and tracks progress; cannot rate.
- **Everyone (no login)**: sees the leaderboard (aggregates only; no comments, no supervisor names).

## Setup (about 15 minutes)

1. **Create a Supabase project** at supabase.com (free tier is fine).
2. **Run the schema**: Dashboard → SQL Editor → paste `supabase/schema.sql` → Run.
3. **Auth settings** (Authentication → Sign In / Providers → Email): turn **off** "Allow new users to sign up". Turn on leaked-password protection and require a minimum length of 10. Consider enabling MFA.
4. **Invite users**: Authentication → Users → Invite user. Invite your 3 supervisors and yourself.
5. **Promote yourself to admin** (SQL Editor):
   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'YOU@example.com');
   ```
   Optionally set display names: `update public.profiles set full_name = 'Mr. Reyes' where id = (select id from auth.users where email = 'sup1@example.com');`
6. **Redirect URLs**: Authentication → URL Configuration → set Site URL to your Netlify URL (used by password-reset emails).
7. **Local run** (optional): copy `.env.example` to `.env`, fill in the Project URL and the **anon** key (Project Settings → API), then `npm install` and `npm run dev`.

## Deploy to Netlify
1. Push this folder to a Git repository (the `.gitignore` already excludes `.env`).
2. Netlify → Add new site → Import from Git. Build command `npm run build`, publish directory `dist` (already in `netlify.toml`).
3. Site settings → Environment variables: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Redeploy.
4. Tighten the CSP: in `netlify.toml` replace `https://*.supabase.co wss://*.supabase.co` with your exact project host.

## Security notes
- The browser only holds the public anon key; Row Level Security in `schema.sql` enforces access. **Never** put the `service_role` key in this project or in Netlify variables for the front end.
- Strict headers (CSP, HSTS, no framing, nosniff, referrer and permissions policies) are set in `netlify.toml`. No third-party scripts, fonts or trackers.
- Login errors are generic, and password-reset requests never reveal whether an email exists.
- Rating comments are visible only to the supervisor who wrote them and to admins.
- Keep dependencies current (`npm audit`, `npm update`) before each release.
