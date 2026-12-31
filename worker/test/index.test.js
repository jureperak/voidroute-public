import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import worker from "../src/index.js";

const ORIGIN = "https://voidroute.dev";
const valid = {
  name: "Ana Anić",
  email: "ana@example.com",
  phone: "",
  project: "web",
  budget: "",
  message: "Trebam stranicu.\nHvala!",
  consent: true,
  reference: "",
  token: "token",
};

let calls, turnstile, resendStatus, limited;
const realFetch = globalThis.fetch;
const realError = console.error;

beforeEach(() => {
  calls = [];
  turnstile = { success: true };
  resendStatus = 200;
  limited = false;
  console.error = () => {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    return url.includes("turnstile") ? Response.json(turnstile) : Response.json({}, { status: resendStatus });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

async function post(body, { origin = ORIGIN, method = "POST", path = "/api/contact" } = {}) {
  const response = await worker.fetch(
    new Request(`https://worker.test${path}`, {
      method,
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    }),
    {
      ALLOWED_ORIGINS: ORIGIN,
      MAIL_FROM: "voidroute <obrazac@voidroute.dev>",
      MAIL_TO: "info@voidroute.dev",
      RESEND_API_KEY: "key",
      TURNSTILE_SECRET: "secret",
      LIMITER: { limit: async () => ({ success: !limited }) },
    },
  );
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null, headers: response.headers };
}
const sent = () => calls.find((call) => call.url.includes("resend"));

test("sends a valid message with the visitor as the reply address", async () => {
  const result = await post(valid);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const mail = sent().body;
  assert.deepEqual(mail.to, ["info@voidroute.dev"]);
  assert.equal(mail.reply_to, "ana@example.com");
  assert.equal(mail.subject, "Upit: Web stranica, Ana Anić");
  assert.match(mail.text, /Trebam stranicu\.\nHvala!/);
});

test("names every wrong field and sends nothing", async () => {
  const result = await post({ name: " ", email: "ana@", project: "toString", budget: "x", message: "", consent: "yes", phone: "1".repeat(41) });
  assert.equal(result.status, 422);
  assert.deepEqual(result.json.fields.sort(), ["budget", "consent", "email", "message", "name", "phone", "project"]);
  assert.equal(calls.length, 0);
});

test("keeps line breaks out of the subject and reply address", async () => {
  await post({ ...valid, name: "Ana\r\nBcc: x@example.com" });
  assert.doesNotMatch(sent().body.subject, /[\r\n]/);
  assert.equal((await post({ ...valid, email: "a@example.com, b@example.com" })).status, 422);
});

test("rejects bots without claiming success", async () => {
  assert.equal((await post({ ...valid, reference: "x" })).status, 400);
  assert.equal((await post({ ...valid, token: "" })).status, 403);
  turnstile = { success: false, "error-codes": ["invalid-input-response"] };
  assert.equal((await post(valid)).status, 403);
  assert.equal(sent(), undefined);
});

test("reports a failure when the email or our own setup fails", async () => {
  resendStatus = 500;
  assert.equal((await post(valid)).status, 502);
  turnstile = { success: false, "error-codes": ["invalid-input-secret"] };
  assert.equal((await post(valid)).status, 502);
});

test("refuses other sites, methods, paths, bad JSON, big bodies and floods", async () => {
  const foreign = await post(valid, { origin: "https://evil.example" });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal((await post(null, { method: "GET" })).status, 405);
  assert.equal((await post(null, { method: "OPTIONS" })).status, 204);
  assert.equal((await post(valid, { path: "/" })).status, 404);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("null")).status, 422);
  assert.equal((await post({ ...valid, message: "x".repeat(21_000) })).status, 413);
  limited = true;
  assert.equal((await post(valid)).status, 429);
  assert.equal(calls.length, 0);
});
