# Update 1: Version History, Restore and Logs

## What you get

- **Version History** button next to "Last Updated By" on every note, for **Admin** and **Can Edit** users. View Only users do not see it. It lists every saved version, newest first, with who changed it, when, and exactly what changed. You can open any version in full and use **Restore This Version**.
- **Logs** button in the sidebar, for **Admin** only. It lists who added, edited, restored and deleted notes, plus clients added, renamed or deleted, access changes, and new sign-ups. You can search it and filter by person or action. Nobody can edit or delete log entries from the app.

## What this update does not touch

Your clients, notes, users and uploaded images and videos stay exactly as they are. The database script only adds new tables and rules.

## How it behaves

- **History starts today.** Earlier edits can't be recovered. Every existing note gets one starting version ("Existing note when history started") with its current content and its current "Last Updated By" stamp.
- **Restoring is safe.** When you restore an older version, the note goes back to that content, and the content it had just before is kept as a version. So a restore can be undone with another restore.
- **Uploaded images and videos are now kept.** Before this update, removing an image from a note also deleted the file. Now the file stays, so old versions can still show it. This means storage slowly grows. The free Supabase plan has 1 GB. If it fills up, we can add a clean-up tool.
- **Saving without changing anything** no longer changes "Last Updated By" and does not create a version.

## Step 0. Back up (5 minutes)

In Supabase, open **Table Editor**. For each of the tables `clients`, `notes` and `profiles`, use the table's export option (look for **Export** or the three-dot menu) and save the CSV file on your computer. Your uploaded files stay safe in Storage.

## Step 1. Database script

1. In Supabase, open **SQL Editor**, then **New query**.
2. Open `supabase/update-1-history-and-logs.sql` from this bundle, copy everything, paste it in, and select **Run**.
3. You should see "Success". It is safe to run twice.

## Step 2. App files

1. Unzip this bundle.
2. Open your repository on GitHub, select **Add file**, then **Upload files**.
3. Drag in the `app`, `components`, `lib` and `supabase` folders. GitHub replaces files that already exist and adds the new ones.
4. Select **Commit changes**. Vercel starts a new deployment by itself. Wait for it to show **Ready** (a minute or two).

## Step 3. Check it

1. Open your site and open any note. You should see **Version History** next to "Last Updated By". Open it: you should see "Version 1, Existing note when history started".
2. Edit the note and save. Open Version History again: there is now a Version 2 that shows what you changed.
3. As admin, open **Logs** in the sidebar. Your edit is listed.
4. Sign in as a View Only user (or ask a teammate). They should see no Version History button and no Logs button.

## If something goes wrong

- **A red error in the Vercel build:** copy it and send it to Claude.
- **Version History says it could not load:** the database script in Step 1 did not run. Run it again.
- **You want to go back to the old app:** in Vercel, open **Deployments**, open the previous deployment, and promote it back to production. Your data is not affected, and the old app keeps working with the new tables in place.
