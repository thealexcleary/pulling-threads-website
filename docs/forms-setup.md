# Voice notes and merch emails: one-time setup (Alex, about 3 minutes)

Both forms on the site send to one small Google Apps Script. Voice notes go to **Pulling Threads Voice Notes / _Inbox** in
alex@alexcleary.com's Drive, and merch emails go to the sheet
[Pulling Threads — Merch list](https://docs.google.com/spreadsheets/d/1yMZrN3Q5LouYh8VR9RlhoN7NSG9VIL8j369yjU578TM/edit).
The podcast pipeline then transcribes each note, files it by segment and emails Alex.

## Steps

1. Open https://script.google.com logged in as **alex@alexcleary.com** and click **New project**.
2. Delete what's there and paste everything in [`apps-script/Code.gs`](../apps-script/Code.gs).
3. Pick **setup** in the toolbar dropdown and press **Run**. Approve the permissions. If Google says it hasn't verified
   the app, click **Advanced**, then **Go to (project name)**: it's your own script.
4. **Deploy** > **New deployment** > gear icon > **Web app**. Execute as **Me**. Who has access: **Anyone**. **Deploy**.
5. Copy the web app URL (it ends in `/exec`) and send it to Claude, or run:

```bash
gh variable set VOICE_ENDPOINT --repo thealexcleary/pulling-threads-website --body "THE_EXEC_URL"
gh workflow run deploy.yml --repo thealexcleary/pulling-threads-website
```

Run club sign-ups (/runclub/) go to a **Run club** tab in the same sheet. The script makes the tab on the first sign-up.

To change the script later: paste the new code, then **Deploy** > **Manage deployments** > pencil > **New version**. That
keeps the same URL.

## What it can and can't do

- The `/exec` address is public. All it can do is add a recording to `_Inbox` an email or a run club sign-up to the sheet, 30 of each an hour.
  It can't list, read or delete anything.
- It turns away: no tick on "You can play this on the podcast", anything that isn't a sound or phone video file, anything
  over 15 MB, and bots that fill in the hidden field.
- The site says "Got it" only when the script answers that it's saved. If it fails, the listener keeps the recording.
