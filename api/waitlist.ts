// @ts-nocheck
// Server-side waitlist endpoint. Validates, honeypot, optional Turnstile,
// duplicate-safe insert into Supabase waitlist table.
// Uses SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY when present, otherwise falls
// back to the existing VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY env vars
// (anon insert subject to RLS). Turnstile is skipped when no secret is set.
declare const process: { env: Record<string, string | undefined> };
const URLSearchParamsCtor = (globalThis as any).URLSearchParams;
const hits = new Map<string, number[]>();
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0];
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (list.length >= 5) return res.status(429).json({ error: "Too many tries. Wait a minute." });
  list.push(now); hits.set(ip, list);
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (b.website) return res.status(200).json({ ok: true }); // honeypot
  const email = String(b.email || "").trim().toLowerCase();
  const phone = String(b.phone || "").trim();
  const name = String(b.fullName || b.name || "").trim();
  const city = String(b.city || b.location || "").trim();
  const role = b.role === "brainworker" ? "brainworker" : "customer";
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.length < 10 || !city || !b.consent_at)
    return res.status(400).json({ error: "Check your details and try again." });
  if (process.env.TURNSTILE_SECRET_KEY) {
    const f = new URLSearchParamsCtor({ secret: process.env.TURNSTILE_SECRET_KEY, response: String(b.turnstileToken || "") });
    const t = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: f }).then((x) => x.json()).catch(() => null);
    if (!t?.success) return res.status(400).json({ error: "Verification failed. Try again." });
  }
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(503).json({ error: "Waitlist is not configured yet." });
  const referral_code = "BBJ-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const row = { full_name: name, phone, email, location: city, role,
    preferred_cities: Array.isArray(b.preferred_cities) ? b.preferred_cities : [city],
    trade: b.trade || undefined, referral_code, referred_by: b.ref || b.referred_by || undefined };
  const r = await fetch(`${url}/rest/v1/waitlist`, { method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify(row) });
  if (r.status === 409) return res.status(200).json({ ok: true, duplicate: true });
  if (!r.ok) return res.status(502).json({ error: "We could not save your place. Try again." });
  return res.status(200).json({ ok: true, referral_code });
}
