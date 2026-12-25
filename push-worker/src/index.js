/**
 * JourKnows push worker: replaces the Firebase Cloud Function so Firebase can stay on the free Spark plan.
 * Runs on Cloudflare Workers (free plan). Sends through Firebase Cloud Messaging, which is free.
 *
 *   POST /register  { token }        subscribes this device to the "everyone" topic
 *   POST /notify    { room, id }     editors only: pushes the @everyone message with that id
 *   POST /test      { token }        sends one real push to that device (the bell button)
 *   GET  /s/<id>    link-preview page for a shared Breaking Update (topic, text, photo), then opens the chat
 *
 * Both calls need the caller's Firebase ID token in "Authorization: Bearer ...".
 * Secret: SERVICE_ACCOUNT (the Firebase service-account JSON). Vars: see wrangler.toml.
 */
const TOPIC = "everyone";
const ROOMS = {
  breaking: "Breaking Updates", lobby: "Welcome Lobby", news: "News Desk", sports: "Sports Desk",
  scitech: "Sci-Tech Desk", opinion: "Opinion Desk", pitch: "Pitch Corner", literacy: "Media Literacy",
  design: "Layout and Design", campus: "Campus Press Hub", features: "Features and Lifestyle Desk",
};
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const enc = new TextEncoder();
let cached = { token: "", exp: 0 };

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = s => b64u(enc.encode(s));

async function accessToken(env) {
  if (cached.token && Date.now() < cached.exp) return cached.token;
  const sa = JSON.parse(env.SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64uStr(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600,
  }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: unsigned + "." + b64u(sig) }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("service account auth failed: " + String(j.error_description || j.error || "no token").slice(0, 120));
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
  return cached.token;
}

const JWK_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let jwks = { at: 0, keys: [] };
const fromB64u = s => {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
};

/**
 * Verifies the Firebase ID token here (RS256 signature, audience, issuer, expiry) instead of calling
 * Google with the browser API key. That key is restricted to your websites, so a call from a worker
 * (which has no website referrer) would be refused and every push would fail with "sign in required".
 */
async function verifyUser(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  if (!m) return null;
  try {
    const parts = m[1].split(".");
    if (parts.length !== 3) return null;
    const dec = s => JSON.parse(new TextDecoder().decode(fromB64u(s)));
    const head = dec(parts[0]), claims = dec(parts[1]);
    if (head.alg !== "RS256" || !head.kid) return null;
    const now = Math.floor(Date.now() / 1000);
    if (!jwks.keys.some(k => k.kid === head.kid) || now - jwks.at > 3600) {
      const r = await fetch(JWK_URL);
      if (!r.ok) return null;
      jwks = { at: now, keys: (await r.json()).keys || [] };
    }
    const jwk = jwks.keys.find(k => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64u(parts[2]), enc.encode(parts[0] + "." + parts[1]));
    if (!ok) return null;
    if (claims.aud !== env.PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + env.PROJECT_ID) return null;
    if (!claims.sub || !(claims.exp > now) || !(claims.iat <= now + 60)) return null;
    if (claims.email_verified !== true) return null;
    return { uid: claims.sub };
  } catch (e) {
    return null;
  }
}

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const ok = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).includes(origin);
  return {
    ok,
    headers: {
      "Access-Control-Allow-Origin": ok ? origin : "null",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  };
}

const json = (o, status, h) => new Response(JSON.stringify(o), { status, headers: { ...h, "Content-Type": "application/json" } });

async function register(body, user, env) {
  const token = String(body.token || "");
  if (token.length < 20 || token.length > 4096) return [400, { error: "bad token" }];
  const at = await accessToken(env);
  const r = await fetch("https://iid.googleapis.com/iid/v1:batchAdd", {
    method: "POST",
    headers: { Authorization: "Bearer " + at, access_token_auth: "true", "Content-Type": "application/json" },
    body: JSON.stringify({ to: "/topics/" + TOPIC, registration_tokens: [token] }),
  });
  if (r.ok) {
    const j = await r.json().catch(() => ({}));
    const e = j && j.results && j.results[0] && j.results[0].error;
    if (e) return [502, { error: "subscribe failed", detail: "token rejected: " + String(e).slice(0, 100) }];
    // Remember whose device this is, for @name mentions
    await fetch(`${dbUrl(env)}/users/${user.uid}/tokens/${encodeURIComponent(token)}`, {
      method: "PATCH", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { uid: { stringValue: user.uid } } }),
    });
    return [200, { ok: true }];
  }
  return [502, { error: "subscribe failed", detail: r.status + " " + (await r.text().catch(() => "")).slice(0, 160) }];
}

/** Sends a real push straight to ONE device token, so a person can prove push works on their phone. */
async function test(body, user, env) {
  const token = String(body.token || "");
  if (token.length < 20 || token.length > 4096) return [400, { error: "bad token" }];
  const at = await accessToken(env);
  const send = await fetch(`https://fcm.googleapis.com/v1/projects/${env.PROJECT_ID}/messages:send`, {
    method: "POST",
    headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        data: { title: "\u2705 Phone alerts work", body: "This is a real push test from JourKnows Community.", room: "", url: env.APP_URL },
        webpush: { headers: { Urgency: "high", TTL: "300" } },
      },
    }),
  });
  if (send.ok) return [200, { ok: true }];
  return [502, { error: "send failed", detail: send.status + " " + (await send.text().catch(() => "")).slice(0, 160) }];
}

const dbUrl = env => `https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents`;

// POST /mention { room, id, uids }: pushes to the devices of people @named in the caller's own message
async function mention(body, user, env) {
  const room = String(body.room || ""), id = String(body.id || "");
  const uids = [...new Set(Array.isArray(body.uids) ? body.uids.map(String) : [])].filter(u => /^[A-Za-z0-9]{1,128}$/.test(u)).slice(0, 5);
  if (!ROOMS[room] || !ID_RE.test(id) || !uids.length) return [400, { error: "bad request" }];
  const auth = { Authorization: "Bearer " + await accessToken(env), "Content-Type": "application/json" };
  const docUrl = `${dbUrl(env)}/rooms/${room}/messages/${id}`;
  const r = await fetch(docUrl, { headers: auth });
  if (!r.ok) return [404, { error: "message not found" }];
  const doc = await r.json(), f = doc.fields || {};
  if (!f.uid || f.uid.stringValue !== user.uid) return [403, { error: "not your message" }];
  if (f.mentioned || Date.now() - Date.parse(doc.createTime) > 10 * 60 * 1000) return [200, { ok: true, skipped: true }];
  const claim = await fetch(`${docUrl}?updateMask.fieldPaths=mentioned&currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}`,
    { method: "PATCH", headers: auth, body: JSON.stringify({ fields: { mentioned: { booleanValue: true } } }) });
  if (!claim.ok) return [200, { ok: true, skipped: true }];
  const text = String((f.t && f.t.stringValue) || ""), low = text.toLowerCase();
  const sender = String((f.u && f.u.stringValue) || "").slice(0, 40);
  let sent = 0;
  // A thread reply also alerts the author of the parent message (looked up here, not trusted from the sender)
  const pid = f.ref?.mapValue?.fields?.pid?.stringValue || "";
  let parentUid = "";
  if (ID_RE.test(pid)) {
    const pr = await fetch(`${dbUrl(env)}/rooms/${room}/messages/${pid}`, { headers: auth });
    if (pr.ok) parentUid = (await pr.json()).fields?.uid?.stringValue || "";
  }
  for (const uid of uids) {
    const p = await fetch(`${dbUrl(env)}/profiles/${uid}`, { headers: auth });
    const name = p.ok ? (await p.json()).fields?.name?.stringValue : "";
    const reply = uid === parentUid;
    if (!reply && (!name || !low.includes("@" + name.toLowerCase()))) continue;
    const t = await fetch(`${dbUrl(env)}/users/${uid}/tokens?pageSize=5`, { headers: auth });
    for (const d of (t.ok && (await t.json()).documents) || []) {
      const token = decodeURIComponent(d.name.split("/").pop());
      const s = await fetch(`https://fcm.googleapis.com/v1/projects/${env.PROJECT_ID}/messages:send`, {
        method: "POST", headers: auth,
        body: JSON.stringify({ message: { token,
          data: { title: `💬 ${sender} ${reply ? "replied to you" : "mentioned you"} · ${ROOMS[room]}`, body: text.replace(/\s+/g, " ").slice(0, 140), room, url: env.APP_URL },
          webpush: { headers: { Urgency: "high", TTL: "3600" } } } }),
      });
      if (s.ok) sent++;
      else if (s.status === 404) await fetch(`https://firestore.googleapis.com/v1/${d.name}`, { method: "DELETE", headers: auth });
    }
  }
  return [200, { ok: true, sent }];
}

async function notify(body, user, env) {
  const room = String(body.room || ""), id = String(body.id || "");
  if (!ROOMS[room] || !ID_RE.test(id)) return [400, { error: "bad request" }];
  const at = await accessToken(env);
  const docUrl = `https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents/rooms/${room}/messages/${id}`;
  const r = await fetch(docUrl, { headers: { Authorization: "Bearer " + at } });
  if (!r.ok) return [404, { error: "message not found" }];
  const doc = await r.json(), f = doc.fields || {};
  const text = (f.t && f.t.stringValue) || "";
  // The security rules only let real editors write ed=true, so ed=true plus the caller's own uid proves an editor sent it.
  if (!f.uid || f.uid.stringValue !== user.uid) return [403, { error: "not your message" }];
  if (!f.ed || f.ed.booleanValue !== true) return [403, { error: "editors only" }];
  if (f.sys && f.sys.booleanValue === true) return [400, { error: "system message" }];
  if (f.pushed) return [200, { ok: true, duplicate: true }];
  if (!/(^|[^\w@])@everyone\b/i.test(text)) return [400, { error: "no @everyone" }];
  if (Date.now() - Date.parse(doc.createTime) > 10 * 60 * 1000) return [400, { error: "too old" }];

  // Claim the message first (fails if anyone else already did), so a message is never pushed twice.
  const claim = await fetch(`${docUrl}?updateMask.fieldPaths=pushed&currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { pushed: { booleanValue: true } } }),
  });
  if (!claim.ok) return [200, { ok: true, duplicate: true }];

  const clean = text.replace(/\s+/g, " ").trim().slice(0, 140);
  const sender = String((f.u && f.u.stringValue) || "").slice(0, 40);
  const send = await fetch(`https://fcm.googleapis.com/v1/projects/${env.PROJECT_ID}/messages:send`, {
    method: "POST",
    headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        topic: TOPIC,
        data: { title: `📣 @everyone · ${ROOMS[room]}`, body: `${sender}: ${clean}`, room, url: env.APP_URL },
        webpush: { headers: { Urgency: "high", TTL: "3600" } },
      },
    }),
  });
  if (send.ok) return [200, { ok: true }];
  return [502, { error: "send failed", detail: send.status + " " + (await send.text().catch(() => "")).slice(0, 160) }];
}

// ---------------------------------------------------------------------------------------------------------------
// Share links for Breaking Updates:  GET /s/<messageId>   and   GET /s/<messageId>/image
// Link previews (iMessage, WhatsApp, Facebook, Telegram, X) do not run JavaScript, so the preview has to be written
// by a server. This reads the update from Firestore and returns a tiny page whose preview tags carry the update's
// topic, text and photo; people who open it are sent on to the community chat.
// Only editor-posted updates in the Breaking Updates room are ever shown.
// ---------------------------------------------------------------------------------------------------------------
const escHtml = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const FALLBACK_IMG = "https://jourknowsph.com/icons/icon-512.png";

async function loadUpdate(id, env) {
  const at = await accessToken(env);
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents/rooms/breaking/messages/${id}`, {
    headers: { Authorization: "Bearer " + at },
  });
  if (!r.ok) return null;
  const doc = await r.json(), f = doc.fields || {};
  if (f.sys && f.sys.booleanValue === true) return null;
  if (!f.ed || f.ed.booleanValue !== true) return null;
  return { text: String((f.t && f.t.stringValue) || ""), img: String((f.img && f.img.stringValue) || ""), time: doc.createTime || "" };
}

/** The topic is the first line (or first sentence) of the update, trimmed to a headline length. */
function topicOf(text) {
  const clean = text.replace(/[ \t]+/g, " ").trim();
  let first = clean.split(/\n/)[0].trim();
  const m = /^(.{12,}?[.!?:])(\s|$)/.exec(first);
  if (m) first = m[1].replace(/[:]$/, "");
  if (first.length > 110) first = first.slice(0, 107).replace(/\s+\S*$/, "") + "...";
  return first || "Breaking update";
}

function page({ title, desc, image, url, big, appUrl, body }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(desc)}">
<meta name="theme-color" content="#000E4B">
<meta property="og:type" content="article"><meta property="og:site_name" content="JourKnows PH">
<meta property="og:title" content="${escHtml(title)}"><meta property="og:description" content="${escHtml(desc)}">
<meta property="og:url" content="${escHtml(url)}"><meta property="og:image" content="${escHtml(image)}">
<meta name="twitter:card" content="${big ? "summary_large_image" : "summary"}"><meta name="twitter:title" content="${escHtml(title)}">
<meta name="twitter:description" content="${escHtml(desc)}"><meta name="twitter:image" content="${escHtml(image)}">
<style>body{font:17px/1.5 system-ui,-apple-system,sans-serif;color:#000E4B;margin:0;padding:40px 20px;text-align:center}main{max-width:520px;margin:0 auto}
.tag{display:inline-block;background:#ff3b30;color:#fff;font-weight:800;font-size:12px;letter-spacing:.08em;padding:4px 10px;border-radius:6px}
h1{font-size:22px;margin:14px 0 8px}p{margin:8px 0 22px;color:#334}a.b{display:inline-block;background:#00198D;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px}</style>
<script>setTimeout(function(){location.replace(${JSON.stringify(appUrl)})},60)</script>
</head><body><main>${body}<a class="b" href="${escHtml(appUrl)}">Open JourKnows Community</a></main></body></html>`;
}

async function sharePage(req, url, env) {
  const parts = url.pathname.split("/").filter(Boolean); // ["s", id, "image"?]
  const id = parts[1] || "";
  const wantImage = parts[2] === "image";
  const app = env.APP_URL || "https://jourknowsph.com/community/";
  const generic = status => new Response(page({
    title: "JourKnows Community", desc: "Community chat for campus journalists. Journalism for All.", image: FALLBACK_IMG,
    url: app, big: false, appUrl: app, body: `<h1>JourKnows Community</h1><p>Community chat for campus journalists.</p>`,
  }), { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
  if (!id) return generic(200); // bare /s/ just opens the chat
  if (!ID_RE.test(id)) return generic(404);
  let u = null;
  try { u = await loadUpdate(id, env); } catch (e) { return generic(502); }
  if (!u) return generic(404);

  if (wantImage) {
    const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+\/=]+)$/.exec(u.img);
    if (!m) return Response.redirect(FALLBACK_IMG, 302);
    const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
    return new Response(bytes, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=3600" } });
  }
  const topic = topicOf(u.text);
  const flat = u.text.replace(/\s+/g, " ").trim();
  const rest = flat.length > topic.length + 4 ? flat : "";
  const desc = (rest ? rest.slice(0, 200) + (rest.length > 200 ? "..." : "") : "Live update from the JourKnows PH desk.") ;
  const hasImg = /^data:image\//.test(u.img);
  const self = url.origin + "/s/" + id;
  const appUrl = app + (app.includes("?") ? "&" : "?") + "m=" + encodeURIComponent(id);
  return new Response(page({
    title: "\u{1F6A8} BREAKING: " + topic, desc, image: hasImg ? self + "/image" : FALLBACK_IMG, url: self, big: hasImg, appUrl,
    body: `<span class="tag">BREAKING</span><h1>${escHtml(topic)}</h1><p>${escHtml(flat.slice(0, 400))}</p>`,
  }), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}

// POST /publish { id }: writes a static preview page (and photo) into the website repo, served at /s/<id>/
async function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`, {
    ...init,
    headers: { Authorization: "Bearer " + env.GITHUB_TOKEN, Accept: "application/vnd.github+json", "User-Agent": "jourknows-push" },
  });
}
const utf8b64 = s => { let b = ""; for (const x of enc.encode(s)) b += String.fromCharCode(x); return btoa(b); };
async function put(env, path, content) {
  const r = await gh(env, path, { method: "PUT", body: JSON.stringify({ message: "Share page: " + path, content, branch: "main" }) });
  if (!r.ok && r.status !== 422) throw new Error("GitHub write failed: " + r.status); // 422 = already there
}
async function publish(body, user, env) {
  const id = String(body.id || "");
  if (!ID_RE.test(id)) return [400, { error: "bad request" }];
  if (!env.GITHUB_TOKEN) return [500, { error: "GITHUB_TOKEN secret is not set" }];
  const u = await loadUpdate(id, env); // editor-posted Breaking Updates only
  if (!u) return [404, { error: "update not found" }];
  const dir = "public/community/s/" + id;
  const there = await gh(env, dir + "/index.html?ref=main");
  if (there.ok) return [200, { ok: true, created: false }];
  if (there.status !== 404) return [502, { error: "GitHub check failed: " + there.status }];
  const site = "https://jourknowsph.com", url = `${site}/community/s/${id}/`;
  let image = FALLBACK_IMG, big = false;
  const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+\/=]+)$/.exec(u.img);
  if (m) {
    const name = "image." + (m[1] === "jpeg" ? "jpg" : m[1]);
    await put(env, `${dir}/${name}`, m[2]);
    image = url + name; big = true;
  }
  const topic = topicOf(u.text), flat = u.text.replace(/\s+/g, " ").trim();
  const html = page({
    title: "\u{1F6A8} BREAKING: " + topic, desc: flat.slice(0, 200) || "Live update from the JourKnows PH desk.",
    image, url, big, appUrl: `${env.APP_URL}?m=${id}`,
    body: `<span class="tag">BREAKING</span><h1>${escHtml(topic)}</h1><p>${escHtml(flat.slice(0, 400))}</p>`,
  });
  await put(env, dir + "/index.html", utf8b64(html));
  return [200, { ok: true, created: true }];
}

export default {
  async fetch(req, env) {
    const reqUrl = new URL(req.url);
    // chat.jourknowsph.com is this worker's own address: share links live under /s/, anything else opens the chat.
    if ((req.method === "GET" || req.method === "HEAD") && reqUrl.hostname === "chat.jourknowsph.com" && !reqUrl.pathname.startsWith("/s/")) {
      return Response.redirect(env.APP_URL || "https://jourknowsph.com/community/", 302);
    }
    if ((req.method === "GET" || req.method === "HEAD") && reqUrl.pathname.startsWith("/s/")) {
      const res = await sharePage(req, reqUrl, env);
      const h = new Headers(res.headers);
      h.set("X-JK-Share", "worker"); // lets you check that jourknowsph.com/s/* really reaches this worker
      return new Response(res.body, { status: res.status, headers: h });
    }
    const c = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: c.ok ? 204 : 403, headers: c.headers });
    if (req.method !== "POST" || !c.ok) return json({ error: "forbidden" }, 403, c.headers);
    const path = new URL(req.url).pathname;
    if (path !== "/register" && path !== "/notify" && path !== "/test" && path !== "/publish" && path !== "/mention") return json({ error: "not found" }, 404, c.headers);
    try {
      const user = await verifyUser(req, env);
      if (!user) return json({ error: "sign in required" }, 401, c.headers);
      const body = await req.json().catch(() => ({}));
      const [status, out] = path === "/mention" ? await mention(body, user, env) : path === "/publish" ? await publish(body, user, env) : path === "/register" ? await register(body, user, env) : path === "/test" ? await test(body, user, env) : await notify(body, user, env);
      return json(out, status, c.headers);
    } catch (e) {
      return json({ error: "server error", detail: String((e && e.message) || e).slice(0, 160) }, 500, c.headers);
    }
  },
};
