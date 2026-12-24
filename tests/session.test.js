import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDatabase } from "../server/db.js";
import { createApp } from "../server/index.js";
import { once } from "node:events";

let db, server, base;
before(async () => {
  db = createDatabase(":memory:");
  server = createApp(db, "local-test-secret-for-sessions-only").listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => {
  server.close();
  db.close();
});
const user = {
  email: "Mixed.Case@example.org",
  password: "Local-only-pass-123",
};
function send(path, body, cookie = "", extra = {}) {
  return fetch(base + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", cookie, ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
}
const session = (response) => response.headers.get("set-cookie").split(";")[0];
test("Registration sets a usable HttpOnly cookie and normalises email", async () => {
  const r = await send("auth/register", user);
  assert.equal(r.status, 201);
  assert.match(r.headers.get("set-cookie"), /HttpOnly/);
  const self = await send("auth/me", null, session(r));
  assert.equal((await self.json()).email, user.email.toLowerCase());
});
test("Returning customer can sign in with mixed case and revoke the cookie", async () => {
  const r = await send("auth/login", {
    ...user,
    email: " " + user.email.toUpperCase() + " ",
  });
  assert.equal(r.status, 200);
  const cookie = session(r);
  assert.equal((await send("auth/logout", {}, cookie)).status, 200);
  assert.equal((await send("auth/me", null, cookie)).status, 401);
});
test("Staff sign-in gate declines customer credentials", async () => {
  const r = await send("auth/login", { ...user, staff: true });
  assert.equal(r.status, 403);
  assert.equal(r.headers.has("set-cookie"), false);
});
test("Registration blocks cross-site submissions", async () => {
  assert.equal(
    (await send("auth/register", user, "", { "sec-fetch-site": "cross-site" }))
      .status,
    403,
  );
});
test("Empty price is rejected without changing inventory", async () => {
  const r = await send("auth/login", {
    email: "owner@medlane.demo",
    password: "MedLaneDemo!2026",
  });
  const before = db.prepare(
    "select * from inventory where medicine_id=1 and pharmacy_id=1",
  );
  const previous = before.get();
  const res = await fetch(base + "/api/owner/inventory/1", {
    method: "PUT",
    headers: { cookie: session(r), "Content-Type": "application/json" },
    body: JSON.stringify({ price_pence: "", quantity: 3 }),
  });
  assert.equal(res.status, 400);
  assert.deepEqual(before.get(), previous);
});
test("Catalogue lookup omits simulated inventory, with identical product results", async () => {
  const listing = await (
    await send("search?q=paracetamol&catalogOnly=1")
  ).json();
  const comparison = await (await send("search?q=paracetamol")).json();
  assert.deepEqual(
    listing.results.map((r) => r.medicine.id),
    comparison.results.map((r) => r.medicine.id),
  );
  assert.ok(
    listing.results.length > 0 &&
      listing.results.every((r) => !r.pharmacies.length),
  );
  assert.ok(comparison.results.some((r) => r.pharmacies.length > 0));
});
