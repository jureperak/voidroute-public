// Receives the contact form from voidroute.dev and emails it through Resend.
// Stores nothing, and logs no personal data.

const PROJECTS = {
  web: "Web stranica",
  auto: "Automatizacija procesa",
  eracun: "eRačun",
  ai: "AI integracija",
  other: "Nešto drugo",
};
const BUDGETS = {
  lt1k: "do 1.000 €",
  "1k3k": "1.000 – 3.000 €",
  "3k8k": "3.000 – 8.000 €",
  gt8k: "više od 8.000 €",
  unknown: "još ne zna",
};
const MAX_BODY = 20_000;
const EMAIL = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]{2,}$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";
    const allowed = env.ALLOWED_ORIGINS.split(",").includes(origin);
    const reply = (status, body) =>
      new Response(body && JSON.stringify(body), {
        status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          Vary: "Origin",
          ...(allowed && {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
          }),
        },
      });

    if (new URL(request.url).pathname !== "/api/contact") return reply(404, { error: "not_found" });
    if (!allowed) return reply(403, { error: "origin" });
    if (request.method === "OPTIONS") return reply(204);
    if (request.method !== "POST") return reply(405, { error: "method" });

    const { success } = await env.LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
    if (!success) return reply(429, { error: "rate" });

    let data;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: "too_large" });
      data = JSON.parse(text);
    } catch {
      return reply(400, { error: "json" });
    }

    const { form, fields } = validate(data);
    if (fields.length) return reply(422, { error: "fields", fields });
    // The hidden field is filled in only by bots. Say so instead of pretending the message was sent:
    // if a browser ever fills it for a real person, they must not think we got it.
    if (data.reference) return reply(400, { error: "spam" });

    try {
      if (!(await isHuman(data.token, env))) return reply(403, { error: "captcha" });
      await send(form, env);
    } catch (error) {
      console.error(error.message);
      return reply(502, { error: "send" });
    }
    return reply(200, { ok: true });
  },
};

export function validate(data) {
  const line = (key) => (typeof data?.[key] === "string" ? data[key].replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim() : "");
  const form = {
    name: line("name"),
    email: line("email"),
    phone: line("phone"),
    project: line("project"),
    budget: line("budget"),
    message: typeof data?.message === "string" ? data.message.trim() : "",
  };
  const bad = {
    name: !form.name || form.name.length > 100,
    email: form.email.length > 254 || !EMAIL.test(form.email),
    phone: form.phone.length > 40,
    project: !Object.hasOwn(PROJECTS, form.project),
    budget: form.budget !== "" && !Object.hasOwn(BUDGETS, form.budget),
    message: !form.message || form.message.length > 5000,
    consent: data?.consent !== true,
  };
  return { form, fields: Object.keys(bad).filter((key) => bad[key]) };
}

async function isHuman(token, env) {
  if (typeof token !== "string" || !token) return false;
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(8000),
  });
  const result = await response.json();
  // A wrong secret is our fault, not the visitor's.
  if (result["error-codes"]?.some((code) => code.includes("secret"))) throw new Error("Turnstile rejected the secret");
  return result.success === true;
}

async function send(form, env) {
  const text = [
    `Ime: ${form.name}`,
    `E-mail: ${form.email}`,
    `Telefon: ${form.phone || "-"}`,
    `Projekt: ${PROJECTS[form.project]}`,
    `Budžet: ${BUDGETS[form.budget] ?? "-"}`,
    "",
    form.message,
  ].join("\n");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [env.MAIL_TO],
      reply_to: form.email,
      subject: `Upit: ${PROJECTS[form.project]}, ${form.name}`,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
