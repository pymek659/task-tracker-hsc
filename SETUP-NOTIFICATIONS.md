# Setting up reminders while Orbit is closed

Orbit shows reminders by itself while it's open. To get them when it's closed (phone locked, app swiped away),
a small reminder service runs on GitHub every 10 minutes and sends them as push notifications.
It's free for public repos. This is a one-off setup that takes about 10 minutes.

You'll need: your GitHub repo, the Firebase console for project **hsc-tracker-21723**, and the file
**orbit-vapid-keys.txt** that came with this update (keep that file private and don't upload it).

## 1. Get a Firebase service account key

1. Go to https://console.firebase.google.com and open **hsc-tracker-21723**.
2. Click the gear icon → **Project settings** → **Service accounts**.
3. Click **Generate new private key**, then **Generate key**. A `.json` file downloads.
4. Keep it private. Anyone with this file has full access to your Firebase project. Never upload it to the repo.

## 2. Add four secrets to GitHub

In your repo: **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Add each of these:

| Name | Value |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Open the `.json` file from step 1 in a text editor and paste **all** of it |
| `VAPID_PUBLIC_KEY` | The public key from `orbit-vapid-keys.txt` |
| `VAPID_PRIVATE_KEY` | The private key from `orbit-vapid-keys.txt` |
| `VAPID_SUBJECT` | `mailto:` followed by your email, e.g. `mailto:you@example.com` |

## 3. Add the workflow file

GitHub's upload page skips folders that start with a dot, so create this one by hand:

1. In your repo, click **Add file** → **Create new file**.
2. For the name, type exactly: `.github/workflows/reminders.yml`
3. Paste everything between the lines below, then **Commit changes**.

```yaml
name: Send Orbit reminders

on:
  schedule:
    - cron: "*/10 * * * *"   # every 10 minutes (GitHub may run it a few minutes late)
  workflow_dispatch:          # lets you run it by hand from the Actions tab

concurrency:
  group: orbit-reminders
  cancel-in-progress: false

jobs:
  send:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Install
        working-directory: scripts
        run: npm install --no-audit --no-fund
      - name: Send due reminders
        working-directory: scripts
        env:
          FIREBASE_SERVICE_ACCOUNT: ${{ secrets.FIREBASE_SERVICE_ACCOUNT }}
          VAPID_PUBLIC_KEY: ${{ secrets.VAPID_PUBLIC_KEY }}
          VAPID_PRIVATE_KEY: ${{ secrets.VAPID_PRIVATE_KEY }}
          VAPID_SUBJECT: ${{ secrets.VAPID_SUBJECT }}
        run: node send-reminders.mjs
```

Also make sure the `scripts` folder (with `send-reminders.mjs` and `package.json`) is uploaded.

## 4. Run it once to check

1. Open the **Actions** tab. If asked, click **I understand my workflows, go ahead and enable them**.
2. Click **Send Orbit reminders** → **Run workflow** → **Run workflow**.
3. After about a minute it should show a green tick. Open it and the last step says how many accounts it checked.
4. In Orbit, open **Settings → Notifications**. Under "Reminder service" it should say **Working**.

## Good to know

- Reminders can arrive up to about 15 minutes late, because GitHub doesn't always start scheduled runs on time.
- GitHub pauses scheduled workflows in a repo with no activity for 60 days, and emails you first. Re-enable it from the Actions tab.
- Each phone or computer needs notifications turned on separately (Settings → Notifications → Turn on).
- On iPhone, Orbit must be added to the Home Screen first (Safari → Share → Add to Home Screen), on iOS 16.4 or later.
- Your Firestore rules need to let each signed-in user read and write their own `users/{uid}/data/push` document.
  If your rules already allow `users/{userId}/{document=**}` for that user, you don't need to change anything:

```
match /users/{userId}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == userId;
}
```
