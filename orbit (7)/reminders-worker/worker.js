// Orbit reminder sender — Cloudflare Worker.
// Runs every minute (Cron Trigger "* * * * *"). For each account it reads
// users/{uid}/data/push (the upcoming reminders the app saved), sends any that are
// due as Web Push notifications, and records what it sent.
//
// Secrets (Worker → Settings → Variables and Secrets):
//   FIREBASE_SERVICE_ACCOUNT  the whole service-account JSON file
//   VAPID_PUBLIC_KEY          from orbit-vapid-keys.txt
//   VAPID_PRIVATE_KEY         from orbit-vapid-keys.txt
//   VAPID_SUBJECT             mailto:you@example.com
//
// Visit https://<your-worker>.workers.dev/run to run a check by hand and see the result.

const EARLY_MS = 30e3;            // send up to 30 seconds early
const STALE_MS = 3 * 3600e3;      // skip anything more than 3 hours late
const HEARTBEAT_MS = 5 * 60e3;    // write "last checked" at most every 5 minutes when nothing was sent

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env).then(r => console.log(JSON.stringify(r))).catch(e => console.error(e.stack || e)));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/run") {
      try { return json(await run(env)); }
      catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
    }
    return new Response("Orbit reminders are running. Open /run to check now.", { headers: { "content-type": "text/plain" } });
  }
};

const json = (o, status = 200) => new Response(JSON.stringify(o, null, 2), { status, headers: { "content-type": "application/json" } });

/* ───────── main check ───────── */
export async function run(env, now = Date.now()) {
  for (const k of ["FIREBASE_SERVICE_ACCOUNT", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"])
    if (!env[k]) throw new Error(`Missing secret ${k}. See SETUP-NOTIFICATIONS.md.`);
  const sa = typeof env.FIREBASE_SERVICE_ACCOUNT === "string" ? JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) : env.FIREBASE_SERVICE_ACCOUNT;
  const token = await googleToken(sa);
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const fs = (path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers || {}) } });

  // every account (user docs only exist as parents of data/*, so include "missing" ones)
  const uids = [];
  let page = "";
  do {
    const r = await fs(`/users?showMissing=true&pageSize=300&mask.fieldPaths=__name__${page ? `&pageToken=${page}` : ""}`);
    if (!r.ok) throw new Error(`Listing users failed: ${r.status} ${await r.text()}`);
    const j = await r.json();
    (j.documents || []).forEach(d => uids.push(d.name.split("/").pop()));
    page = j.nextPageToken || "";
  } while (page);

  const vapid = await vapidKey(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  let accounts = 0, sent = 0, failed = 0;
  for (const uid of uids) {
    const r = await fs(`/users/${uid}/data/push`);
    if (r.status === 404) continue;
    if (!r.ok) { failed++; continue; }
    accounts++;
    const doc = decodeFields((await r.json()).fields || {});
    const subs = Object.entries(doc.subs || {});
    const done = new Set(doc.sent || []);
    const due = (doc.queue || []).filter(q => q && q.id && q.at <= now + EARLY_MS && q.at > now - STALE_MS && !done.has(q.id));
    const dead = new Set();

    for (const item of due) {
      const payload = JSON.stringify({ title: item.title, body: item.body, tag: item.id, url: item.url || "./app.html", ...(typeof item.badge === "number" ? { badge: item.badge } : {}) });
      for (const [id, sub] of subs) {
        if (dead.has(id) || !sub || !sub.endpoint || !sub.keys) continue;
        const res = await sendPush(sub, payload, vapid, env.VAPID_SUBJECT || "mailto:orbit-reminders@example.com");
        if (res.status === 404 || res.status === 410) dead.add(id);
        else if (res.ok) sent++;
        else { failed++; console.warn(`Push failed ${res.status}: ${await res.text().catch(() => "")}`); }
      }
      done.add(item.id);
    }

    if (due.length || dead.size || !doc.lastRun || now - doc.lastRun >= HEARTBEAT_MS) {
      const fields = { lastRun: now, sent: [...done].slice(-300) };
      if (due.length) fields.lastSent = now;
      const mask = Object.keys(fields).concat([...dead].map(id => `subs.${id}`));
      const qs = mask.map(m => `updateMask.fieldPaths=${encodeURIComponent(m)}`).join("&");
      const u = await fs(`/users/${uid}/data/push?${qs}`, { method: "PATCH", body: JSON.stringify({ fields: encodeFields(fields) }) });
      if (!u.ok) { failed++; console.warn(`Update failed ${u.status}: ${await u.text()}`); }
    }
  }
  return { ok: true, accounts, sent, failed, at: new Date(now).toISOString() };
}

/* ───────── Firestore value encoding ───────── */
function decodeValue(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return Date.parse(v.timestampValue);
  if ("mapValue" in v) return decodeFields(v.mapValue.fields || {});
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decodeValue);
  return null;
}
function decodeFields(f) { const o = {}; for (const k in f) o[k] = decodeValue(f[k]); return o; }
function encodeValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  return { mapValue: { fields: encodeFields(v) } };
}
function encodeFields(o) { const f = {}; for (const k in o) f[k] = encodeValue(o[k]); return f; }

/* ───────── helpers ───────── */
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };

/* Google access token from the service account (cached for 50 minutes when the Cache API is available) */
async function googleToken(sa) {
  const cacheKey = `https://orbit-reminders.internal/token/${encodeURIComponent(sa.client_email)}`;
  const cache = typeof caches !== "undefined" && caches.default;
  if (cache) { const hit = await cache.match(cacheKey); if (hit) return hit.text(); }
  const iat = Math.floor(Date.now() / 1000);
  const head = b64u(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64u(enc.encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 })));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${head}.${claim}`));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${head}.${claim}.${b64u(sig)}`
  });
  if (!r.ok) throw new Error(`Google sign-in failed: ${r.status} ${await r.text()}`);
  const { access_token } = await r.json();
  if (cache) await cache.put(cacheKey, new Response(access_token, { headers: { "cache-control": "max-age=3000" } }));
  return access_token;
}

/* VAPID signing key from the raw base64url keys */
async function vapidKey(pub, priv) {
  const p = fromB64u(pub);
  const jwk = { kty: "EC", crv: "P-256", x: b64u(p.slice(1, 33)), y: b64u(p.slice(33, 65)), d: priv, ext: true };
  return { pub, key: await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]) };
}
async function vapidHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin, exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const unsigned = `${b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64u(enc.encode(JSON.stringify({ aud, exp, sub: subject })))}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, vapid.key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64u(sig)}, k=${vapid.pub}`;
}

/* RFC 8291 message encryption (aes128gcm) */
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}
export async function encryptPayload(sub, payload) {
  const uaPublic = fromB64u(sub.keys.p256dh), authSecret = fromB64u(sub.keys.auth);
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(enc.encode(payload), new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt, 0); new DataView(header.buffer).setUint32(16, 4096); header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}
export async function sendPush(sub, payload, vapid, subject) {
  return fetch(sub.endpoint, {
    method: "POST",
    headers: {
      authorization: await vapidHeader(sub.endpoint, vapid, subject),
      "content-encoding": "aes128gcm", "content-type": "application/octet-stream",
      ttl: String(3 * 3600), urgency: "high"
    },
    body: await encryptPayload(sub, payload)
  });
}
