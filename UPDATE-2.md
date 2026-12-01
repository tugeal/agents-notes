# Update 2: Proof

## What you get

A **Proof** section on every note, under the saved replies. It holds screenshots (for example, your Viber conversation) that show the client confirmed the note.

- A note with at least one proof shows a green **Confirmed** tag in the notes list and a **Confirmed by Client** tag at the top of the note.
- Every proof shows who added it and when. Click a screenshot to enlarge it.
- Proof shows in the admin **Logs** ("added proof to the note", "removed proof from the note").

## Who can do what

| Access | Proof |
| --- | --- |
| **Admin** | Add and remove proof. |
| **Can Edit** | See and enlarge proof. |
| **View Only** | See and enlarge proof. |

Only admins add or remove proof, so agents can trust that it is real. Tell Claude if Can Edit users should be able to add it too.

## How to add proof (admin)

1. Take the screenshot and copy it. On Windows press **Windows key + Shift + S**, drag over the part of Viber you want, and it is copied for you. On a Mac press **Command + Control + Shift + 4**.
2. Open the note. Press **Ctrl + V** (Command + V on a Mac). If nothing happens, click the dashed box in the Proof section first, then press Ctrl + V.
3. A window shows the screenshot. Select **Add Proof** to save it.

You can also drop an image onto the dashed box, or select **Add Screenshot** to pick pictures from your computer or phone gallery.

## Privacy

Proof pictures are stored in a **private** area. They only open for people who are signed in and approved, through links that expire after a few hours. Everyone with access to the app can see them, so crop or blur anything private (such as phone numbers) before you paste.

## Good to know

- Proof is not part of Version History, so restoring an older version of a note never removes proof. Adding and removing proof is recorded in Logs.
- Deleting a note deletes its proof too.
- Each screenshot can be up to 10 MB. Proof pictures count toward your Supabase storage (1 GB on the free plan).

## Step 1. Database script

1. In Supabase, open **SQL Editor**, then **New query**.
2. Open `supabase/update-2-proof.sql` from this bundle, copy everything, paste it in, and select **Run**.
3. You should see "Success". It only adds things, never touches your existing data, and is safe to run twice.

## Step 2. App files

1. Unzip this bundle.
2. Open your repository on GitHub, select **Add file**, then **Upload files**.
3. Drag in the `app`, `components`, `lib` and `supabase` folders. GitHub replaces files that already exist and adds the new ones.
4. Select **Commit changes** and wait for Vercel to show **Ready**.

Do Step 1 before Step 2. (If the app files go live first, nothing breaks. The Proof section just stays hidden until the database script has run.)

## Step 3. Check it

1. Sign in as admin, open a note, and find the **Proof** section under the saved replies.
2. Paste or add a screenshot and select **Add Proof**. The note now shows **Confirmed by Client**, and the list shows **Confirmed**.
3. Sign in as a Can Edit or View Only user (or ask a teammate): they should see the screenshot but no dashed box and no Remove button.
4. As admin, open **Logs**. You should see "added proof to the note".

## If something goes wrong

- **No Proof section:** the database script in Step 1 has not run yet. Run it.
- **Pasting does nothing:** click the dashed box first, then press Ctrl + V. Make sure you copied a picture (a screenshot), not a file.
- **"Could not upload the screenshot":** the database script did not finish. Run it again. If it still fails, open your browser's DevTools, go to the **Network** tab, select the red request, copy the message in its **Response** tab, and send it to Claude.
