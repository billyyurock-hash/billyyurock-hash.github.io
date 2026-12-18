/**
 * Email breach check proxy for billyyurock-hash.github.io
 *
 * Takes { "email": "..." } from the website, asks Have I Been Pwned which
 * public breaches the address appears in, and returns breach names, dates and
 * the kinds of data exposed. It never returns the breached data itself, and it
 * does not store or log email addresses.
 *
 * Secrets / settings (see README.md):
 *   HIBP_API_KEY     secret, from haveibeenpwned.com/API/Key
 *   ALLOWED_ORIGINS  comma-separated list of sites allowed to call this Worker
 *   PER_IP, GLOBAL   rate-limit bindings (wrangler.toml)
 */

const HIBP_URL = "https://haveibeenpwned.com/api/v3/breachedaccount/";
const USER_AGENT = "billyyu-site-breach-check";
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,63}$/;

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, headers || {})
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    const originOk = allowed.includes(origin);
    const cors = originOk
      ? { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400", vary: "Origin" }
      : { vary: "Origin" };

    if (request.method === "OPTIONS") return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);
    if (!originOk) return json({ error: "origin_not_allowed" }, 403, cors);
    if (!env.HIBP_API_KEY) return json({ error: "not_configured" }, 503, cors);

    // Rate limits: per visitor, and overall so the HIBP plan limit is never exceeded.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (env.PER_IP) {
      const { success } = await env.PER_IP.limit({ key: ip });
      if (!success) return json({ error: "rate_limited", retryAfter: 60 }, 429, Object.assign({ "retry-after": "60" }, cors));
    }
    if (env.GLOBAL) {
      const { success } = await env.GLOBAL.limit({ key: "all" });
      if (!success) return json({ error: "busy", retryAfter: 10 }, 429, Object.assign({ "retry-after": "10" }, cors));
    }

    let email = "";
    try {
      const body = await request.json();
      email = String(body.email || "").trim().toLowerCase();
    } catch (e) {
      return json({ error: "bad_request" }, 400, cors);
    }
    if (email.length > 254 || !EMAIL_RE.test(email)) return json({ error: "invalid_email" }, 400, cors);

    const res = await fetch(HIBP_URL + encodeURIComponent(email) + "?truncateResponse=false", {
      headers: { "hibp-api-key": env.HIBP_API_KEY, "user-agent": USER_AGENT }
    });

    if (res.status === 404) return json({ breaches: [] }, 200, cors);
    if (res.status === 429) {
      const wait = res.headers.get("retry-after") || "10";
      return json({ error: "busy", retryAfter: Number(wait) || 10 }, 429, Object.assign({ "retry-after": wait }, cors));
    }
    if (res.status === 400) return json({ error: "invalid_email" }, 400, cors);
    if (!res.ok) return json({ error: "upstream_error" }, 502, cors);

    const data = await res.json();
    const breaches = data.map((b) => ({
      name: b.Name,
      title: b.Title,
      domain: b.Domain,
      date: b.BreachDate,
      count: b.PwnCount,
      dataClasses: b.DataClasses || [],
      verified: !!b.IsVerified,
      spamList: !!b.IsSpamList,
      logo: b.LogoPath || ""
    })).sort((a, b) => String(b.date).localeCompare(String(a.date)));

    return json({ breaches }, 200, cors);
  }
};
