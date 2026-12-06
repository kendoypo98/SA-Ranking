# Student Assistant Evaluation

Supervisors score Student Assistants (SAs) and laboratories using the ITO evaluation sheet (`ITO_SA_Evaluation_Format.xlsx`): every criterion is scored in **points up to its maximum** and the six criteria add up to **100**. A public leaderboard shows the ranking and a per-criterion breakdown. Built with React, Tailwind CSS and Lucide icons (light and dark themes, mobile-first); Supabase stores the data.

## Two pages
- **`/` – Leaderboard** (public, for the student assistants): the ranking only (Student Assistants and Laboratories). No sign-in, no links to anything else.
- **`/evaluator`** (supervisors and admin; locally `/evaluator.html`): sign in, score, import, settings. Ratings feed the leaderboard through the same Supabase database. Share this link only with supervisors.
  - **Evaluate**: score students (Best Student Assistant) or laboratories (Best in Laboratory) **every day**. Pick the day (arrows or calendar); new scores can be added for today and yesterday, and any earlier day you already scored can be corrected. Each person's card shows your previous score, the form shows "Your previous scores" (with your running average) and a "Last time" hint beside every criterion. You can remove your own score for a day.
    The Evaluate screen is a **dashboard**: the student/laboratory cards on the left, and on the right the live **Leaderboard** (this month or all time), **Scoring progress** (how many each evaluator has scored on the chosen day, counts only) and **Recent activity**. On phones the panels sit below the list, with quick-jump buttons at the top.
  - **Import**: upload the ITO Excel file; names are read from column B of the "Best Student Assistant" and "Best in Laboratory" sheets (nothing is uploaded, it is read in the browser). Names already on the list are skipped. Replace the template's "Laboratory 1-6" placeholders with real names before importing.
  - **Manage**: rename names, switch them **inactive / active** (an inactive name is hidden from scoring and from the leaderboard but keeps its scores), and filter by All / Active / Inactive. Every evaluator can **delete** a name (the pop-up makes them type DELETE first, because it also removes that name's scores from every evaluator); inactive is the safer way to hide a name. Old `#names` / `#admin` links still open this tab.
  - **Accounts** (only ONE designated account sees this tab): create a new evaluator account with an email and a temporary password. It works at once, sends no email (so it does not use the email limit), and the new person is reminded to choose their own password. New accounts are always evaluators, never admins. The same account can also **delete** an evaluator: the list shows each account's email, score count and last sign-in, with a delete button on ordinary evaluators only (never itself, never an administrator, enforced in the database). Deleting an account removes its login and, if it has saved scores, those scores too (it shows how many and asks you to type the name first); this does not flood the activity history. The database lets at most one account hold this permission; the project owner gives it with SQL (see the notes at the end of `supabase/schema.sql`):
    `update public.profiles set can_create_evaluators = true where id = (select id from auth.users where email = 'SUPERVISOR2@EMAIL.COM');`
  - **Settings**: account details, change name / email / password, and **Sessions**: *Sign out* ends this device only; *Sign out of all devices* ends every device (and tells you if the server could not be reached, so you know the others are still signed in). Sign-out always removes the stored login from this browser, even when the network or server fails, and never waits more than a few seconds on a slow server.

## Pop-ups (SWAL)
Confirmations and results use a SweetAlert-style pop-up built for this app (`src/swal.js`, `src/Swal.jsx`), so it matches the design and works with the strict content-security-policy (the SweetAlert2 library injects inline styles, which that policy blocks). It has a spring-in card, a blurred fading backdrop, an animated icon (the check and the cross draw themselves; warning and delete wobble), a clean exit animation, an optional auto-close timer bar, and runs the action with a spinner and shows a failure inside the pop-up. Danger pop-ups focus "Cancel" first. It is used to: delete a name, remove a score, discard unsaved scores, sign out of all devices, and announce a finished import. Use it anywhere with `await swal.confirm({...})`, `swal.success({...})` or `swal.fire({ preConfirm })`.

## Semesters (Super Evaluator)

The one account flagged `can_create_evaluators` is the **Super Evaluator**. It gets a **Semester** tab:

- **Start semester**: name it (type START to confirm). Until a semester is running nobody can score and the public leaderboard is empty.
- **End semester**: type END SEMESTER to confirm. The rankings are saved (the Best Student Assistant and Best in Laboratory included), scoring stops, and the live leaderboard starts again from empty. Scores belong to the semester that was running when they were saved (`term_id`), so nothing is deleted.
- **Past semesters**: view the saved ranking, export it (**Results CSV**, or **All scores CSV** with every evaluator's scores and remarks), and **print a certificate** (A4 landscape) for the top 3 student assistants and the best laboratory. **Reopen** brings an ended semester back (only when none is running).
- Ended semesters are read-only: evaluators can no longer edit or remove their scores in them.
- Needs the latest `supabase/schema.sql` (it creates the `terms` table and the `start_term`, `end_term`, `reopen_term`, `list_terms`, `get_term`, `term_scores`, `current_term` functions). Existing scores become "Semester 1", which is left running. Until the SQL is run the app keeps working without semesters.

## Offline mode

If an evaluator loses signal while scoring, nothing is lost:

- A score (or a score removal) that cannot reach the server is kept on the device (`src/offline.js`) and the card shows "waiting to sync". An amber bar says you are offline.
- When the connection returns it is sent automatically (also every 15 s on a weak signal, or with the **Sync now / Try now** button) and a pop-up confirms what was synced. A score the server refuses (for example a day too old to add) is shown in a red bar to review, retry or discard.
- The names, your scores and your profile are remembered after each load, and a service worker (`public/sw.js`) keeps the page itself, so a reload without signal still opens. The remembered lists are wiped at sign-out; waiting scores are not, and only ever send for the account that saved them. Signing out with unsynced scores asks first.
- Limits: you must have opened the page online at least once; signing in, importing and managing names need a connection.

## Activity history and notifications
Evaluators can see **who scored whom, on which day and at what time** (for example "Sup Two scored MARIA SANTOS, 9:05 AM, for Dec 5"), including updates and removals. The history never contains points or remarks, so it cannot bias anyone. The header **bell** shows how many new updates other evaluators made since you last looked, and a pop-up appears when a colleague scores while you have the app open. Your own actions never notify you. The history is kept for 120 days and is only readable through the signed-in `recent_activity()` and `activity_page()` functions. The bell's **View full history** (and the same button on the dashboard card) opens a pop-up with the whole history: search by evaluator or person, filter students / laboratories, sort (newest, oldest, evaluator A-Z, person A-Z) and page through it. Paging, sorting and searching happen in the database, so it stays fast as the history grows.

Administrators don't score, so their Evaluate tab is an **Overview**: the leaderboard, who has scored today, and the activity history.

## Live leaderboard
The public leaderboard updates by itself. Saving a score (or changing the lists) bumps a one-row timestamp in the database (`leaderboard_pulse`); open leaderboards hear that instantly through Supabase Realtime and reload in place. As a safety net each page also checks that one row every 10 seconds and reloads only if it changed. No scores or names travel over the live channel, and the page keeps working (checking every 10 s) if Realtime is unavailable. Run `supabase/schema.sql` once to create it.

## Scoring
Best Student Assistant (100): Punctuality and attendance 20 · Responsibility in monitoring each class 20 · Accuracy and timely submission of Computer Room Report and Laboratory Status Report 20 · Handling of equipment and troubleshooting 15 · Professionalism and conduct 15 · Initiative and teamwork 10.

Best in Laboratory (100): Cleanliness and orderliness 20 · Condition and functionality of computers and equipment 20 · Laboratory Status Report 20 · Computer Room Report 20 · Timely reporting of issues, damages or missing items 10 · Safety and security 10.

### Daily scoring and the leaderboard percentage
Supervisors score each person **every day**: points per criterion, 100 in total for that day. The leaderboard shows a **percentage = points earned / points possible** over the days you look at. Example: Day 1 you give Juan 15 out of 20 (75%), Day 2 you give him 10 out of 20 (50%). The leaderboard shows (15 + 10) / (20 + 20) = **62.5%**. Each supervisor's own percentage is worked out first and then supervisors are averaged, so every supervisor counts equally. A day that totals 0 means "not scored" and is ignored. Ties break by how many supervisors scored. The leaderboard can be filtered by month or shown for all time, and each card says how many days it covers.

## Roles
- **Supervisor** (3 accounts): can open every page of the evaluator site; scores students and laboratories, imports and renames names, switches names on or off; sees only their own scores.
- **Admin** (you): same pages as a supervisor, plus deleting names and reading everyone's scores and remarks; cannot score.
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

## Emails (password reset, email change) and "email rate limit exceeded"
Supabase's built-in email sender is for testing only: it sends just a few emails per hour for the whole project, and changing an email address uses two (one to each address). When that runs out you see **"email rate limit exceeded"**. To fix it properly:
1. **Set up your own email sender**: Supabase > Authentication > Emails > SMTP Settings > enable custom SMTP (Resend, Brevo, SendGrid or Gmail with an app password all work).
2. Then raise **Authentication > Rate Limits > emails sent** (it can only be changed once custom SMTP is on).
3. **Redirect URLs**: add `https://YOUR-SITE/evaluator` under Authentication > URL Configuration, so reset and confirmation links land on the evaluator page.
4. "Secure email change" (Authentication > Sign In / Providers > Email) asks for confirmation from BOTH the old and the new address. Keep it on for real accounts. A demo account on a fake address (such as `@example.com`) can never confirm, so change that email directly under Authentication > Users instead.

### "Email address ... is invalid" on example.com addresses
Supabase will not send email to reserved placeholder domains (`example.com`, `example.net`, `example.org`, `*.test` ...), so a change of email (which also mails the old address) fails with *Email address "x@example.com" is invalid*. For an account whose current address is a placeholder, **Settings > Email address** therefore changes it **immediately** (after re-checking the password, in the database: `change_my_email`). Accounts with a real address keep the normal confirm-by-email flow, and typing a placeholder as the new address is stopped with an explanation. When creating accounts, a placeholder address shows a warning because that person cannot reset a forgotten password by email.

## Security notes
- The browser only holds the public anon/publishable key; Row Level Security in `schema.sql` enforces access. **Never** put the `service_role` / secret key in this project, in Netlify variables, or in chat.
- Strict headers (CSP limited to this site + your exact Supabase host, HSTS, no framing, nosniff, referrer and permissions policies) are set in `netlify.toml`. No third-party scripts, fonts or trackers, and no inline scripts.
- Login errors are generic, and password-reset requests never reveal whether an email exists. Changing the email or password re-checks the current password.
- Rating remarks are visible only to the supervisor who wrote them and to admins. Supervisors can only see their own scores.
- Every evaluator can delete names (deleting removes their scores, so it asks to type DELETE) and rename them. Lists are capped (1000 students, 300 laboratories) so a stolen account cannot flood the database.
- Keep dependencies current (`npm audit`, `npm update`) before each release.

## Security checklist (do these in the dashboards)
**Supabase** (Authentication, Sign In / Providers, and Settings):
1. **Turn OFF "Allow new users to sign up"** and **OFF "Allow anonymous sign-ins"**. New accounts get the supervisor role automatically, so open sign-up would let anyone in.
2. Delete any demo accounts (for example `@example.com` users) and check **Authentication > Users** shows only people you know. Run `select email, created_at from auth.users order by created_at;` to be sure.
3. Minimum password length 12; turn on leaked-password protection (Pro plan) and email confirmation.
4. Enable **MFA** (TOTP) and use it on your own admin account. Enable **CAPTCHA** (Cloudflare Turnstile or hCaptcha) under Authentication > Attack Protection.
5. **URL Configuration**: set Site URL to your Netlify address and list only that address under Redirect URLs (stops password-reset links being redirected elsewhere).
6. **Database > Advisors > Security Advisor**: run it and fix anything flagged. Check **Authentication > Rate Limits**.
7. Use a strong, unique password for the Supabase account itself and turn on its 2FA.

**Netlify and GitHub**:
1. Turn on 2FA for both accounts. Keep the repository **private** if you can (names of students are personal data).
2. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` belong in Netlify's environment variables.
3. Protect `main` (GitHub > Settings > Branches) and enable Dependabot alerts.
4. Share the `/evaluator` link only with supervisors, and never commit the Excel file with real names.
