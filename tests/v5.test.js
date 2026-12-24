import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/index.js";
import { createDatabase } from "../server/db.js";
import { validGtin, rankProducts, sku } from "../client/src/v5/search.js";
let db, server, base, customer, owner, riverside, branch, product;
const req = async (p, method = "GET", body, token) => {
  const r = await fetch(base + p, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: r.status, data: await r.json() };
};
before(async () => {
  db = createDatabase(":memory:");
  server = createApp(db, "v5-test-secret-only-32-characters-min").listen(
    0,
    "127.0.0.1",
  );
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port + "/api";
  const login = async (email) =>
    (await req("/auth/login", "POST", { email, password: "MedLaneDemo!2026" }))
      .data.token;
  customer = await login("customer@medlane.demo");
  owner = await login("owner@medlane.demo");
  riverside = await login("riverside@medlane.demo");
  const shop = (await req("/v4/shop/medlane")).data;
  branch = shop.branches[0].id;
  product = shop.offers.find((p) => p.commerce_kind === "care");
  assert.ok(product && customer && owner && riverside);
});
after(() => {
  server.close();
  db.close();
});
test("V5 typo tolerant and synonym search returns real matching products only", async () => {
  const result = await req("/v5/products/search?q=paracetmol");
  assert.equal(result.status, 200);
  assert.ok(result.data.items.some((m) => m.ingredient === "Paracetamol"));
  assert.ok((await req("/v5/products/search?q=acetaminophen")).data.total > 0);
  assert.equal((await req("/v5/products/search?q=zzzzzzzzzzz")).data.total, 0);
  assert.ok((await req("/search?q=paracetmol")).data.results.length > 0);
});
test("V5 internal label encodes actual product reference and invalid barcode is never guessed", async () => {
  const a = await req("/v5/product/" + product.medicine_id + "/label");
  assert.equal(a.status, 200);
  assert.match(a.data.qr, /^data:image\/png;base64,/);
  assert.equal(a.data.sku, sku(product.medicine_id));
  const lookup = await req("/v5/products/search?q=" + a.data.sku);
  assert.equal(lookup.data.items[0].id, product.medicine_id);
  assert.equal(
    (await req("/v5/products/search?q=1234567890123")).data.total,
    0,
  );
  assert.equal(validGtin("4006381333931"), true);
  assert.equal(validGtin("4006381333932"), false);
});
test("V5 postcode/geocoded address lookup", async () => {
  const a = await req("/v5/locations?q=WC2N");
  assert.equal(a.status, 200);
  assert.ok(a.data.length);
  assert.ok(
    a.data.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)),
  );
});
test("V5 basket planner validates distinct IDs and compares branch-specific training stock/prices", async () => {
  const r = await req("/v5/planner", "POST", {
    items: [product.medicine_id, 1],
    lat: 51.5,
    lng: -0.12,
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.results.length, 2);
  assert.ok(r.data.results.every((x) => x.source === "training"));
  assert.ok(
    r.data.results.every(
      (x) =>
        x.total_pence ===
        x.offers
          .filter((i) => i.available)
          .reduce((a, b) => a + b.price_pence, 0),
    ),
  );
  assert.equal(
    (await req("/v5/planner", "POST", { items: [1, 1] })).status,
    400,
  );
  assert.equal(
    (await req("/v5/planner", "POST", { items: [999999] })).status,
    400,
  );
});
test("V5 authenticated stock alert detects genuine branch inventory transition and only owner can update stock", async () => {
  const id = product.medicine_id;
  assert.equal(
    (await req("/v5/alerts", "POST", { medicine_id: id, pharmacy_id: branch }))
      .status,
    401,
  );
  assert.equal(
    (
      await req(
        "/owner/inventory/" + id,
        "PUT",
        { quantity: 0, price_pence: product.price_pence },
        owner,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await req(
        "/v5/alerts",
        "POST",
        { medicine_id: id, pharmacy_id: branch },
        customer,
      )
    ).status,
    201,
  );
  assert.equal(
    (await req("/v5/alerts", "GET", undefined, customer)).data[0]
      .last_available,
    0,
  );
  assert.equal(
    (
      await req(
        "/owner/inventory/" + id,
        "PUT",
        { quantity: 9, price_pence: product.price_pence },
        owner,
      )
    ).status,
    200,
  );
  const a = (await req("/v5/alerts", "GET", undefined, customer)).data.find(
    (x) => x.medicine_id === id,
  );
  assert.ok(a.notified_at);
  assert.equal(a.quantity, 9);
  assert.equal(
    (await req("/v5/alerts/read", "POST", {}, customer)).status,
    200,
  );
  assert.ok(
    (await req("/v5/alerts", "GET", undefined, customer)).data[0]
      .acknowledged_at,
  );
  assert.ok(
    (await req("/v5/owner/movements", "GET", undefined, owner)).data.some(
      (x) => x.medicine_id === id && x.delta === 9,
    ),
  );
  assert.equal(
    (await req("/v5/owner/movements", "GET", undefined, riverside)).data.length,
    0,
  );
});
test("V5 consultation lifecycle and tenant isolation", async () => {
  const t = new Date(Date.now() + 86400000).toISOString();
  const a = await req(
    "/v5/consultations",
    "POST",
    { pharmacy_id: branch, topic: "general", requested_at: t },
    customer,
  );
  assert.equal(a.status, 201);
  assert.equal(
    (
      await req(
        "/v5/owner/consultations/" + a.data.id,
        "PATCH",
        { state: "confirmed" },
        riverside,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await req(
        "/v5/owner/consultations/" + a.data.id,
        "PATCH",
        { state: "completed" },
        owner,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await req(
        "/v5/owner/consultations/" + a.data.id,
        "PATCH",
        { state: "confirmed" },
        owner,
      )
    ).status,
    200,
  );
  assert.equal(
    (await req("/v5/consultations", "GET", undefined, customer)).data[0].state,
    "confirmed",
  );
  assert.equal(
    (
      await req(
        "/v5/owner/consultations/" + a.data.id,
        "PATCH",
        { state: "completed" },
        owner,
      )
    ).status,
    200,
  );
});
test("V5 supplier planning rejects cross-branch supplier and receipt does not silently alter stock", async () => {
  const s = await req(
    "/v5/owner/suppliers",
    "POST",
    { name: "Training supplier", contact: "Local test" },
    owner,
  );
  assert.equal(s.status, 201);
  const body = {
    supplier_id: s.data.id,
    medicine_id: product.medicine_id,
    quantity: 5,
  };
  assert.equal(
    (await req("/v5/owner/purchase-plans", "POST", body, riverside)).status,
    400,
  );
  const a = await req("/v5/owner/purchase-plans", "POST", body, owner);
  assert.equal(a.status, 201);
  const before = db
    .prepare(
      "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
    )
    .get(branch, product.medicine_id).quantity;
  assert.equal(
    (
      await req(
        "/v5/owner/purchase-plans/" + a.data.id,
        "PATCH",
        { state: "received" },
        owner,
      )
    ).status,
    200,
  );
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
      )
      .get(branch, product.medicine_id).quantity,
    before,
  );
});
test("V5 batch variance and honest forecast without enough observed data", async () => {
  const r = await req("/v5/owner/reconcile", "GET", undefined, owner);
  assert.equal(r.status, 200);
  assert.ok(r.data.length);
  const a = await req("/v5/owner/analytics", "GET", undefined, owner);
  assert.equal(a.status, 200);
  assert.equal(a.data.forecast, null);
  assert.equal(a.data.series.length, 14);
});
test("V5 order receipt is server-priced and inaccessible to another account", async () => {
  const r = await req(
    "/v4/orders",
    "POST",
    {
      pharmacy_id: branch,
      method: "collect",
      request_id: "receipt-test-001",
      items: [{ medicine_id: product.medicine_id, quantity: 1 }],
    },
    customer,
  );
  assert.equal(r.status, 201);
  const a = await req(
    "/v5/orders/" + r.data.id + "/receipt",
    "GET",
    undefined,
    customer,
  );
  assert.equal(a.status, 200);
  assert.equal(a.data.total_pence, r.data.total_pence);
  assert.equal(a.data.sandbox, true);
  assert.equal(
    (await req("/v5/orders/" + r.data.id + "/receipt", "GET", undefined, owner))
      .status,
    404,
  );
});
test("V5 recovery hashes single-use codes and invalidates all prior sessions on password change", async () => {
  const c = await req(
    "/v5/account/recovery-codes",
    "POST",
    { password: "MedLaneDemo!2026" },
    customer,
  );
  assert.equal(c.status, 200);
  assert.equal(c.data.codes.length, 6);
  assert.notEqual(
    db.prepare("SELECT code_hash FROM recovery_codes LIMIT 1").get().code_hash,
    c.data.codes[0],
  );
  const body = {
    email: "customer@medlane.demo",
    code: c.data.codes[0],
    password: "FreshTraining123!",
  };
  assert.equal((await req("/v5/account/recover", "POST", body)).status, 200);
  assert.equal((await req("/v5/account/recover", "POST", body)).status, 400);
  assert.equal((await req("/auth/me", "GET", undefined, customer)).status, 401);
  const login = await req("/auth/login", "POST", {
    email: body.email,
    password: body.password,
  });
  assert.equal(login.status, 200);
  const p = await req(
    "/v5/account/password",
    "POST",
    { current: body.password, password: "NewTrainingPass456!" },
    login.data.token,
  );
  assert.equal(p.status, 200);
  assert.equal(
    (await req("/auth/me", "GET", undefined, login.data.token)).status,
    401,
  );
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});
