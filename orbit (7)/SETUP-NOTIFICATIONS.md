# Setting up reminders while Orbit is closed

Orbit shows reminders by itself while it's open on screen. To get them when it's closed or your phone is locked,
a small reminder service runs on Cloudflare (free, no credit card) and checks every minute. Reminders arrive within
about a minute of their time. This is a one-off setup that takes about 15 minutes, all in your web browser.

You'll need: the Firebase console for project **hsc-tracker-21723**, and the file **orbit-vapid-keys.txt** that came
with this update (keep it private and don't upload it anywhere).

## 1. Get a Firebase service account key

1. Go to https://console.firebase.google.com and open **hsc-tracker-21723**.
2. Click the gear icon → **Project settings** → **Service accounts**.
3. Click **Generate new private key**, then **Generate key**. A `.json` file downloads.
4. Keep it private. Anyone with this file has full access to your Firebase project. Never upload it to GitHub.

## 2. Create the Worker on Cloudflare

1. Sign up (free) at https://dash.cloudflare.com/sign-up and verify your email.
2. In the dashboard, open **Workers & Pages** and click **Create**, then **Create Worker** (the "Hello World" starter is fine).
3. Name it `orbit-reminders` and click **Deploy**.
4. Click **Edit code**. Delete everything in the editor, paste the whole of `reminders-worker/worker.js`
   from the Orbit files, and click **Deploy**.

## 3. Add the four secrets

In your Worker, open **Settings** → **Variables and Secrets** → **Add**. For each one, choose type **Secret**:

| Name | Value |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Open the `.json` file from step 1 in a text editor and paste **all** of it |
| `VAPID_PUBLIC_KEY` | The public key from `orbit-vapid-keys.txt` |
| `VAPID_PRIVATE_KEY` | The private key from `orbit-vapid-keys.txt` |
| `VAPID_SUBJECT` | `mailto:` followed by your real email, e.g. `mailto:you@gmail.com` (Apple rejects made-up addresses) |

Click **Deploy** (or **Save and deploy**) when you're done.

## 4. Run it every minute

1. In your Worker, open **Settings** → **Trigger Events** (sometimes called **Triggers**).
2. Click **Add** → **Cron Triggers**, enter `* * * * *` (five stars with spaces, meaning every minute), and save.

## 5. Check it works

1. Open your Worker's address with `/run` on the end, e.g. `https://orbit-reminders.yourname.workers.dev/run`
   (the address is shown on the Worker's overview page).
2. You should see `"ok": true` and `"accounts": 1` or more. If you see an error, it says which step to fix.
3. In Orbit, open **Settings → Notifications**. "Reminder service" should say **Working** within a few minutes.
4. To try it end to end: on your iPhone, add a task due in 20 minutes with the reminder set to 15 minutes before,
   close Orbit, and lock your phone. The reminder should arrive about 5 minutes later.

## Good to know

- Each phone or computer needs notifications turned on separately (Settings → Notifications → Turn on).
- On iPhone, Orbit must be added to the Home Screen first (Safari → Share → Add to Home Screen), on iOS 16.4 or later.
- Orbit saves the next 7 days of reminders each time you open it, so open it at least once a week.
- The free Cloudflare plan easily covers a check every minute. If you ever see "exceeded CPU" in the Worker's logs,
  it's occasional and the next minute's check catches up.
- If you set up the earlier GitHub version, you can delete the `scripts` folder from your repo. It's no longer used.
- Your Firestore rules need to let each signed-in user read and write their own `users/{uid}/data/push` document.
  If your rules already allow `users/{userId}/{document=**}` for that user, you don't need to change anything:

```
match /users/{userId}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == userId;
}
```
