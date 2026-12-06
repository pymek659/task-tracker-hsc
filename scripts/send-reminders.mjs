// Orbit reminder sender. Run by .github/workflows/reminders.yml every 10 minutes.
// For each account, reads users/{uid}/data/push (the upcoming reminders the app saved),
// sends any that are due as web push notifications, and records what it sent.
import admin from "firebase-admin";
import webpush from "web-push";

const need = ["FIREBASE_SERVICE_ACCOUNT", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"];
const missing = need.filter(k => !process.env[k]);
if (missing.length) {
  console.error(`Missing GitHub secrets: ${missing.join(", ")}. See SETUP-NOTIFICATIONS.md.`);
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:orbit-reminders@example.com",
  process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

const now = Date.now();
const EARLY = 5 * 60e3;        // send up to 5 minutes early, since runs are 10 minutes apart
const STALE = 3 * 60 * 60e3;   // drop anything more than 3 hours late
let users = 0, sentTotal = 0, failed = 0;

const userRefs = await db.collection("users").listDocuments();
for (const userRef of userRefs) {
  const ref = userRef.collection("data").doc("push");
  const snap = await ref.get();
  if (!snap.exists) continue;
  users++;
  const d = snap.data();
  const subs = Object.entries(d.subs || {});
  const sent = new Set(d.sent || []);
  const due = (d.queue || []).filter(q => q && q.id && q.at <= now + EARLY && q.at > now - STALE && !sent.has(q.id));
  const dead = new Set();

  for (const item of due) {
    const payload = JSON.stringify({ title: item.title, body: item.body, tag: item.id, url: item.url || "./app.html",
      ...(typeof item.badge === "number" ? { badge: item.badge } : {}) });
    for (const [id, sub] of subs) {
      if (dead.has(id)) continue;
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 3 * 3600, urgency: "high" });
        sentTotal++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) dead.add(id);   // device unsubscribed or app removed
        else { failed++; console.warn(`Send failed (${err.statusCode || err.message})`); }
      }
    }
    sent.add(item.id);
  }

  const update = { lastRun: now, sent: [...sent].slice(-300) };
  if (due.length) update.lastSent = now;
  for (const id of dead) update[`subs.${id}`] = admin.firestore.FieldValue.delete();
  await ref.update(update);
}
console.log(`Checked ${users} account(s). Sent ${sentTotal} notification(s). ${failed} failed.`);
