# Student Assistant Evaluation

Supervisors score Student Assistants (SAs) and laboratories using the ITO evaluation sheet (`ITO_SA_Evaluation_Format.xlsx`): every criterion is scored in **points up to its maximum** and the six criteria add up to **100**. A public leaderboard shows the ranking and a per-criterion breakdown. Built with React, Tailwind CSS and Lucide icons (light and dark themes, mobile-first); Supabase stores the data.

## Two pages
- **`/` – Leaderboard** (public, for the student assistants): the ranking only (Student Assistants and Laboratories). No sign-in, no links to anything else.
- **`/evaluator`** (supervisors and admin; locally `/evaluator.html`): sign in, score, import, settings. Ratings feed the leaderboard through the same Supabase database. Share this link only with supervisors.
  - **Evaluate**: score students (Best Student Assistant) or laboratories (Best in Laboratory). The month picker lists the current month and every earlier month the supervisor has scored, so they can go back and correct a score. New scores can only be created for the current month.
  - **Import**: upload the ITO Excel file; names are read from column B of the "Best Student Assistant" and "Best in Laboratory" sheets (nothing is uploaded, it is read in the browser). Names already on the list are skipped. Replace the template's "Laboratory 1-6" placeholders with real names before importing.
  - **Admin** (admin only): deactivate or reactivate students and laboratories, and track each supervisor's progress.
  - **Settings**: account details and change password.

## Scoring
Best Student Assistant (100): Punctuality and attendance 20 · Responsibility in monitoring each class 20 · Accuracy and timely submission of Computer Room Report and Laboratory Status Report 20 · Handling of equipment and troubleshooting 15 · Professionalism and conduct 15 · Initiative and teamwork 10.

Best in Laboratory (100): Cleanliness and orderliness 20 · Condition and functionality of computers and equipment 20 · Laboratory Status Report 20 · Computer Room Report 20 · Timely reporting of issues, damages or missing items 10 · Safety and security 10.

Each supervisor's score = the sum of their six points. Overall = average of all supervisors' totals (every supervisor counts equally). Ties break by how many supervisors scored. One score per supervisor, item and month; saving again updates it.

## Roles
- **Supervisor** (3 accounts): scores students and laboratories, imports the lists; sees only their own scores.
- **Admin** (you): deactivates students and laboratories and tracks progress; cannot score.
- **Everyone (no login)**: sees the leaderboard (aggregates only; no comments, no supervisor names).

## Setup (about 15 minutes)

1. **Create a Supabase project** at supabase.com (free tier is fine).
2. **Run the schema**: Dashboard → SQL Editor → paste `supabase/schema.sql` → Run. (Running it again on an older install upgrades it; the old 1–5 star ratings are replaced because they cannot be converted to points.)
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
