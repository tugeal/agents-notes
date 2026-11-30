# Agent Notes

Client notes and saved replies for your inquiry support team. Built with Next.js, Supabase (database, sign-in, file storage), Tailwind CSS, and ready for Vercel.

The design is the approved prototype. The new part is **who can do what**:

| Access | What they can do |
| --- | --- |
| **Admin** | Everything, plus Manage Users (the button at the bottom of the sidebar). |
| **Can Edit** | Add, change and delete clients and notes, and upload images and videos. |
| **View Only** | Read notes and copy replies. No edit, delete or add buttons. |
| **No Access** | Signed up but not approved yet. Sees a "Waiting for approval" screen. |

The first account ever created becomes the Admin. Everyone who signs up after that starts with No Access until an Admin approves them.

---

## Before you start

You need three free accounts: **Supabase**, **GitHub** and **Vercel**. Sign up for Vercel and Supabase with your GitHub login to save time.

**Plans and limits (checked November 2026, check again before you rely on them)**

- **Vercel Hobby is free but only for personal, non-commercial use.** Vercel's rules say commercial use needs the Pro plan. Agent Notes is a work tool for client businesses, so plan on Vercel Pro for real use. The free plan is fine to test on.
- **Supabase Free** pauses a project after 1 week with no activity (you can unpause it in the dashboard), allows 500 MB of data and 1 GB of files, caps each upload at 50 MB, and has no automatic backups. Supabase Pro is $25 a month.

---

## Part 1. Supabase

1. Go to supabase.com, sign in, and select **New project**. Name it `agent-notes`, choose a strong database password (save it somewhere), and pick the region closest to you (for the Philippines, **Southeast Asia (Singapore)**). Select **Create new project** and wait a couple of minutes.
2. In the left sidebar open **SQL Editor** and select **New query**. Open the file `supabase/schema.sql` from this folder in any text editor, copy everything, paste it into the query box, and select **Run**. You should see "Success". This creates the tables, the permission rules, the storage for images and videos, and live updates.
3. In the left sidebar open **Authentication**, then **Sign In / Providers**, then **Email**. Turn **Confirm email** off and save. (New people then sign up without an email step, and you approve them inside the app instead.)
4. Open **Project Settings**, then **API Keys**. Select the **Publishable and secret API keys** tab. If there is no publishable key yet, select **Create new API keys**. Copy the **Publishable key** (it starts with `sb_publishable_`). Also copy your **Project URL** (it looks like `https://abcdefgh.supabase.co`; it is shown on the Project Settings API or Data API page).

Never put the **Secret key** in this project or share it. The publishable key is safe because the permission rules from step 2 protect your data.

---

## Part 2. GitHub

1. Go to github.com and select **New repository**. Name it `agent-notes`, choose **Private**, and select **Create repository**.
2. Select the **uploading an existing file** link. Unzip this project first, then drag in everything **inside** the `agent-notes` folder (the `app`, `components`, `lib` and `supabase` folders, `package.json`, and the other files). Do not drag in the outer folder itself, because `package.json` must be at the top of the repository.
3. Select **Commit changes**.

---

## Part 3. Vercel

1. Go to vercel.com, sign in with GitHub, select **Add New**, then **Project**, and import the `agent-notes` repository. Vercel detects **Next.js** by itself.
2. Open **Environment Variables** and add these two (exact names):
   - `NEXT_PUBLIC_SUPABASE_URL` = your Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = your publishable key
3. Select **Deploy**. After a minute or two Vercel shows your link, such as `https://agent-notes-xxxx.vercel.app`.
4. Back in Supabase, open **Authentication**, then **URL Configuration**, and set **Site URL** to your Vercel link.

---

## Part 4. First sign-in and your team

1. Open your Vercel link and select **Need an account? Create one**. Use your own name and email. You are the **Admin**.
2. Add your clients and notes.
3. Send your team the link. When they create an account they see "Waiting for approval".
4. Open **Manage Users** (bottom of the sidebar), find them, and choose **Can Edit** or **View Only**. Choose **No Access** to take access away from someone.

You cannot change your own access, so you can never lock yourself out.

---

## Updating the app later (without losing data)

Your data (clients, notes, users, uploaded files) lives in Supabase. The app code lives on Vercel. Putting a new version of the app on Vercel never touches your data.

Each update comes as a small bundle:

1. **A database script** (an `update-N` file in the `supabase` folder). You run it once in Supabase, in the SQL Editor. These scripts only add things and never delete or rewrite your data.
2. **App files.** Upload them to your GitHub repository (Add file, then Upload files, then Commit changes). Vercel redeploys on its own within a minute or two.

Always do them in that order: database script first, then the app files. Before a database update, export your tables as CSV from the Supabase Table Editor, because the free Supabase plan has no automatic backups.

For a brand-new project, run `supabase/schema.sql` first, then every `update-N` file in number order.

## What is in each update

- **Update 1** (`supabase/update-1-history-and-logs.sql`): Version History with Restore This Version on every note (Admin and Can Edit only), and a Logs screen for admins.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The page says **Setup Needed** | The two environment variables are missing or misspelled. Fix them in Vercel under Settings, Environment Variables, then open Deployments and Redeploy. |
| The Vercel build fails | Open the failed deployment, copy the red error text, and send it to Claude. |
| **Waiting for approval** | Expected for new accounts. An Admin approves them in Manage Users. |
| "Row-level security" or "permission" errors | That person is View Only or No Access. Change it in Manage Users. |
| Uploads fail | Check that step 2 of Part 1 ran without errors, and that the file is under 50 MB (images are limited to 10 MB in the app). |
| Changes by teammates do not appear | Run `supabase/schema.sql` again (section 7 turns on live updates). |
| The app was working, then stopped | A free Supabase project that sat unused for a week is paused. Open the Supabase dashboard and select **Restore project**. |

## Run it on your own computer (optional)

You need Node.js 20.9 or newer. Copy `.env.example` to `.env.local`, fill in the two values, then run `npm install` and `npm run dev`, and open http://localhost:3000.

## What copying can and cannot do

Browsers let a page copy text and one image to the clipboard. They do not allow copying a video file or several separate images at once. So videos have **Copy Video Link** (paste the link into the chat) and **Save Video** buttons, and images have **Copy Image** and **Save Image**.
