# Orbit

Tasks and money for uni and everyday life. Redesign of the HSC Task Tracker.

## Files
- `index.html` landing page
- `auth.html` sign in / create account (same Firebase email + password auth as before)
- `app.html` the app: Life, Finances, Settings
- `assets/orbit.css` shared design tokens, `assets/app.css` app styles
- `assets/app.js` core, Life tab, Settings · `assets/finance.js` Finances tab
- `hsc-tracker-v2.html` redirects old bookmarks to `app.html`

## Install on a phone
Open the site in Safari (iPhone) or Chrome (Android), then Share → Add to Home Screen.
`manifest.webmanifest`, `sw.js` and `assets/icons/` make this work.

## Notifications
`assets/notify.js` handles reminders in the app. Reminders while the app is closed are sent every minute
by a free Cloudflare Worker (`reminders-worker/worker.js`). Setup: see `SETUP-NOTIFICATIONS.md`.

## Data
Same Firestore project and document (`users/{uid}/data/tracker`). Old HSC subjects, tasks and assessments
are not carried over: the first save in Orbit replaces them with a fresh start.
Profile photos are resized to 256×256 JPEG and stored in the same document.

## Tax estimate
Uses 2026–27 Australian resident rates, LITO and the Medicare levy. HECS-HELP compulsory repayments use the 2026–27 marginal thresholds. Super is excluded.
