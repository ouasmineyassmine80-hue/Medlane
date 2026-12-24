import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { seed } from "../server/seed.js";
import { createApp } from "../server/index.js";
import { createDatabase, distance, isOpen, equivalents } from "../server/db.js";
let db, server, base, owner, customer;
const request = async (path, method = "GET", body, token) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, data: await res.json() };
};
before(async () => {
  db = createDatabase(":memory:");
  server = createApp(db, "test-secret-long-enough-for-testing-only").listen(
    0,
    "127.0.0.1",
  );
  await new Promise((r) => server.once("listening", r));
  base = "http://127.0.0.1:" + server.address().port + "/api";
});
after(() => {
  server.close();
  db.close();
});
test("U1 identical coordinates distance zero", () =>
  assert.equal(distance(35, 139, 35, 139), 0));
test("U2 one latitude degree approximately 111 km", () =>
  assert.ok(Math.abs(distance(35, 139, 36, 139) - 111.2) < 0.5));
test("U3 London time open at start of interval", () =>
  assert.equal(
    isOpen(
      [{ weekday: 1, opens: 540, closes: 600 }],
      new Date("2026-12-21T09:00:00Z"),
    ),
    true,
  ));
test("U4 closing boundary is exclusive", () =>
  assert.equal(
    isOpen(
      [{ weekday: 1, opens: 540, closes: 600 }],
      new Date("2026-12-21T10:00:00Z"),
    ),
    false,
  ));
test("U7 London observes BST during summer", () =>
  assert.equal(
    isOpen(
      [{ weekday: 1, opens: 540, closes: 600 }],
      new Date("2026-07-06T08:00:00Z"),
    ),
    true,
  ));
test("U8 London DST boundary and midnight day rollover", () =>
  assert.equal(
    isOpen(
      [{ weekday: 2, opens: 0, closes: 60 }],
      new Date("2026-07-06T23:15:00Z"),
    ),
    true,
  ));
test("U5 equivalents reject strength mismatch", () =>
  assert.equal(
    equivalents(
      { id: 1, ingredient_id: 1, strength: "500 mg" },
      { id: 2, ingredient_id: 1, strength: "200 mg" },
    ),
    false,
  ));
test("U6 equivalent matching formulation", () =>
  assert.equal(
    equivalents(
      {
        id: 1,
        ingredient_id: 1,
        strength: "500 mg",
        form: "Tablet",
        route: "Oral",
        release_type: "Standard",
      },
      {
        id: 2,
        ingredient_id: 1,
        strength: "500 mg",
        form: "Tablet",
        route: "Oral",
        release_type: "Standard",
      },
    ),
    true,
  ));
test("F01 health", async () =>
  assert.equal((await request("/health")).status, 200));
test("F02 seeded catalog and foreign keys", async () => {
  assert.equal((await request("/catalog")).data.length, 78);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
});
test("F03 search ingredient and positive stock", async () => {
  const r = await request("/search?q=Paracetamol");
  assert.equal(r.data.results.length, 2);
  assert.ok(
    r.data.results.every((x) => x.pharmacies.every((p) => p.quantity > 0)),
  );
});
test("F04 Japanese search", async () =>
  assert.equal(
    (await request("/search?q=" + encodeURIComponent("ロラタジン"))).data
      .results.length,
    2,
  ));
test("F05 no matches", async () =>
  assert.equal(
    (await request("/search?q=unknown-xyz")).data.results.length,
    0,
  ));
test("F06 alternate formulation excluded", async () => {
  const r = await request("/search?id=1");
  assert.equal(r.data.suggestions.length, 0);
  const ib = (await request("/catalog")).data.find((m) =>
    m.name.startsWith("Nurofen Pain Relief 200mg Tablets"),
  );
  const alt = (await request("/search?id=" + ib.id)).data.suggestions;
  assert.ok(alt.length >= 2);
  assert.ok(
    alt.every(
      (m) =>
        m.strength === "200 mg" &&
        m.form === "Tablet" &&
        m.ingredient === "Ibuprofen",
    ),
  );
});
test("F07 invalid geolocation", async () =>
  assert.equal((await request("/search?lat=999")).status, 400));
test("F08 unauthenticated owner denied", async () =>
  assert.equal((await request("/owner/inventory")).status, 401));
test("F09 invalid login", async () =>
  assert.equal(
    (await request("/auth/login", "POST", { email: "no", password: "bad" }))
      .status,
    401,
  ));
test("F10 owner login", async () => {
  const r = await request("/auth/login", "POST", {
    email: "owner@medlane.demo",
    password: "MedLaneDemo!2026",
  });
  assert.equal(r.status, 200);
  owner = r.data.token;
  assert.equal(r.data.user.role, "owner");
});
test("F11 customer registration ignores forged owner role", async () => {
  const r = await request("/auth/register", "POST", {
    email: "customer@example.test",
    password: "Password2026!",
    role: "owner",
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, "customer");
  customer = r.data.token;
});
test("F12 duplicate registration", async () =>
  assert.equal(
    (
      await request("/auth/register", "POST", {
        email: "customer@example.test",
        password: "Password2026!",
      })
    ).status,
    409,
  ));
test("F13 customer forbidden from inventory", async () =>
  assert.equal(
    (await request("/owner/inventory", "GET", undefined, customer)).status,
    403,
  ));
test("F14 favorite create/read/delete", async () => {
  assert.equal(
    (await request("/favorites/1", "PUT", undefined, customer)).status,
    200,
  );
  assert.deepEqual(
    (await request("/favorites", "GET", undefined, customer)).data,
    [1],
  );
  assert.equal(
    (await request("/favorites/1", "DELETE", undefined, customer)).status,
    200,
  );
  assert.deepEqual(
    (await request("/favorites", "GET", undefined, customer)).data,
    [],
  );
});
test("F15 owner inventory rejects invalid values", async () =>
  assert.equal(
    (
      await request(
        "/owner/inventory/1",
        "PUT",
        { price_pence: -1, quantity: 2 },
        owner,
      )
    ).status,
    400,
  ));
test("F16 unknown medicine denied", async () =>
  assert.equal(
    (
      await request(
        "/owner/inventory/9999",
        "PUT",
        { price_pence: 500, quantity: 2 },
        owner,
      )
    ).status,
    404,
  ));
test("F17 stock update visible in public search and audited", async () => {
  assert.equal(
    (
      await request(
        "/owner/inventory/1",
        "PUT",
        { price_pence: 777, quantity: 6 },
        owner,
      )
    ).status,
    200,
  );
  const r = await request("/search?id=1");
  assert.equal(
    r.data.results[0].pharmacies.find((p) => p.id === 1).price_pence,
    777,
  );
  assert.equal(
    (await request("/owner/audit", "GET", undefined, owner)).data[0].new_price,
    777,
  );
});
test("F18 delete listing removes search result", async () => {
  assert.equal(
    (await request("/owner/inventory/1", "DELETE", undefined, owner)).status,
    200,
  );
  assert.ok(
    !(await request("/search?id=1")).data.results[0].pharmacies.some(
      (p) => p.id === 1,
    ),
  );
});
test("F19 recreate inventory", async () =>
  assert.equal(
    (
      await request(
        "/owner/inventory/1",
        "PUT",
        { price_pence: 500, quantity: 9 },
        owner,
      )
    ).status,
    200,
  ));
test("F20 invalid hours denied", async () =>
  assert.equal(
    (
      await request(
        "/owner/hours",
        "PUT",
        { hours: [{ weekday: 1, opens: 660, closes: 600 }] },
        owner,
      )
    ).status,
    400,
  ));
test("F24 watchlist create, read, update and delete", async () => {
  assert.equal(
    (await request("/watchlist/1", "PUT", { target_pence: 800 }, customer))
      .status,
    200,
  );
  assert.equal(
    (await request("/watchlist", "GET", undefined, customer)).data[0]
      .target_pence,
    800,
  );
  assert.equal(
    (await request("/watchlist/1", "PUT", { target_pence: 900 }, customer))
      .status,
    200,
  );
  assert.equal(
    (await request("/watchlist", "GET", undefined, customer)).data[0]
      .target_pence,
    900,
  );
  assert.equal(
    (await request("/watchlist/1", "DELETE", undefined, customer)).status,
    200,
  );
  assert.deepEqual(
    (await request("/watchlist", "GET", undefined, customer)).data,
    [],
  );
});
test("F25 favorites update note and cascade deletion", async () => {
  await request("/favorites/1", "PUT", undefined, customer);
  assert.equal(
    (await request("/favorites/1", "PATCH", { note: "Test" }, customer)).status,
    200,
  );
  assert.equal(
    (await request("/favorite-notes", "GET", undefined, customer)).data[0].note,
    "Test",
  );
  await request("/favorites/1", "DELETE", undefined, customer);
  assert.deepEqual(
    (await request("/favorite-notes", "GET", undefined, customer)).data,
    [],
  );
});
test("F21 logout revokes token", async () => {
  assert.equal(
    (await request("/auth/logout", "POST", {}, customer)).status,
    200,
  );
  assert.equal(
    (await request("/auth/me", "GET", undefined, customer)).status,
    401,
  );
});
test("F22 database enforces orphan rejection", () =>
  assert.throws(() =>
    db
      .prepare("INSERT INTO inventory VALUES(999,1,500,2,?)")
      .run(new Date().toISOString()),
  ));
test("F23 re-seeding does not duplicate data", () => {
  seed(db);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM pharmacies").get().n, 1236);
});

test("F26 London districts, default search and GBP metadata", async () => {
  const h = (await request("/health")).data;
  assert.equal(h.currency, "GBP");
  assert.equal(h.timezone, "Europe/London");
  const ds = (await request("/districts")).data;
  assert.equal(ds.length, 18);
  assert.equal(ds[0].name, "Trafalgar Square");
  assert.ok(
    ds.every(
      (d) => d.lat > 51.45 && d.lat < 51.6 && d.lng > -0.25 && d.lng < 0,
    ),
  );
  const ps = (await request("/pharmacies")).data;
  assert.equal(ps[0].district, "Trafalgar Square");
  assert.ok(ps[0].distance < 0.2);
  assert.ok(ps.every((p) => p.address.includes("London, United Kingdom")));
  const r = (await request("/search?id=1")).data;
  assert.ok(
    r.results[0].pharmacies.every(
      (p) => Number.isInteger(p.price_pence) && p.price_pence > 0,
    ),
  );
});

test("F27 every catalogue record has a real local packshot and documented source", async () => {
  const c = (await request("/catalog")).data;
  const hashes = new Set();
  for (const m of c) {
    assert.ok(m.image_path.startsWith("/products/"));
    const image = fs.readFileSync(
      new URL("../client/public" + m.image_path, import.meta.url),
    );
    assert.equal(image[0], 255);
    assert.equal(image[1], 216);
    assert.ok(m.product_source_url.startsWith("https://www.chemist-4-u.com/"));
    assert.ok(m.image_source_url.includes("/media/catalog/product/"));
    assert.ok(
      Number.isInteger(m.reference_price_pence) && m.reference_price_pence > 0,
    );
    hashes.add(m.image_path);
  }
  assert.equal(hashes.size, c.length);
});
test("F28 directory identifies actual OSM provenance and separates training pharmacy", async () => {
  const ps = (await request("/pharmacies")).data;
  assert.equal(ps.filter((p) => p.source_kind === "osm").length, 1234);
  assert.equal(ps.filter((p) => p.source_kind === "training").length, 2);
  assert.ok(
    ps
      .filter((p) => p.source_kind === "osm")
      .every((p) => p.osm_id && p.osm_type),
  );
  assert.ok(ps.some((p) => p.openNow === null));
});
test("F29 seeded customer login and session identity", async () => {
  const r = await request("/auth/login", "POST", {
    email: "customer@medlane.demo",
    password: "MedLaneDemo!2026",
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.user.role, "customer");
  assert.equal(
    (await request("/auth/me", "GET", undefined, r.data.token)).status,
    200,
  );
});
test("V4 orders and wallet QR: authoritative price, reservation, idempotence, payment, collection and tenant isolation", async () => {
  const login = (email) =>
    request("/auth/login", "POST", { email, password: "MedLaneDemo!2026" });
  const c = (await login("customer@medlane.demo")).data.token;
  const o = (await login("owner@medlane.demo")).data.token;
  const other = (await login("riverside@medlane.demo")).data.token;
  const shop = (await request("/v4/shop/medlane")).data;
  const item = shop.offers.find(
    (x) => x.commerce_kind === "care" && x.quantity >= 2,
  );
  assert.ok(item);
  const body = {
    pharmacy_id: shop.branches[0].id,
    method: "alipay",
    request_id: "wallet-test-1",
    items: [{ medicine_id: item.medicine_id, quantity: 2, price_pence: 1 }],
  };
  const a = await request("/v4/orders", "POST", body, c);
  assert.equal(a.status, 201, JSON.stringify(a.data));
  assert.equal(a.data.total_pence, item.price_pence * 2);
  assert.equal(
    (await request("/v4/orders", "POST", body, c)).data.id,
    a.data.id,
  );
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
      )
      .get(body.pharmacy_id, item.medicine_id).quantity,
    item.quantity - 2,
  );
  const qr = await request(
    "/v4/orders/" + a.data.id + "/payment",
    "POST",
    {},
    c,
  );
  assert.equal(qr.status, 200);
  assert.match(qr.data.qr, /^data:image\/png;base64,/);
  assert.equal(qr.data.real_money, false);
  assert.equal(
    (await request("/v4/orders/" + a.data.id + "/demo-confirm", "POST", {}, c))
      .data.status,
    "paid",
  );
  assert.equal(
    (
      await request(
        "/v4/owner/orders/" + a.data.id,
        "PATCH",
        { action: "ready" },
        other,
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "/v4/owner/orders/" + a.data.id,
        "PATCH",
        { action: "ready" },
        o,
      )
    ).data.status,
    "ready",
  );
  assert.equal(
    (
      await request(
        "/v4/owner/orders/" + a.data.id,
        "PATCH",
        { action: "collect", code: "wrong" },
        o,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await request(
        "/v4/owner/orders/" + a.data.id,
        "PATCH",
        { action: "collect", code: a.data.pickup_code },
        o,
      )
    ).data.status,
    "collected",
  );
  assert.equal(
    (await request("/v4/owner/orders", "GET", undefined, other)).data.length,
    0,
  );
});
test("V4 blocks restricted medicine, mapped-store orders and excess stock, restores cancellation", async () => {
  const c = (
    await request("/auth/login", "POST", {
      email: "customer@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const shop = (await request("/v4/shop/riverside")).data,
    b = shop.branches[0].id;
  const product = shop.offers.find((x) => x.commerce_kind === "care");
  const req = (id, quantity, key, pharmacy_id = b, acknowledge = false) =>
    request(
      "/v4/orders",
      "POST",
      {
        pharmacy_id,
        method: "wechat",
        request_id: key,
        acknowledge,
        items: [{ medicine_id: id, quantity }],
      },
      c,
    );
  assert.equal((await req(2, 1, "blocked-001")).status, 400);
  assert.equal((await req(1, 2, "blocked-002", b, true)).status, 400);
  assert.equal((await req(1, 1, "blocked-003")).status, 400);
  assert.equal(
    (await req(product.medicine_id, 1, "blocked-004", 2)).status,
    400,
  );
  assert.equal((await req(product.medicine_id, 6, "blocked-005")).status, 400);
  const r = await req(product.medicine_id, 1, "wechat-order-test");
  assert.equal(r.status, 201);
  const p = await request(
    "/v4/orders/" + r.data.id + "/payment",
    "POST",
    {},
    c,
  );
  assert.match(p.data.qr, /^data:image\/png;base64,/);
  assert.equal(
    (await request("/v4/orders/" + r.data.id + "/cancel", "POST", {}, c)).data
      .status,
    "cancelled",
  );
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
      )
      .get(b, product.medicine_id).quantity,
    product.quantity,
  );
});
test("V4 bulk import and key-scoped external inventory sync", async () => {
  const o = (
    await request("/auth/login", "POST", {
      email: "riverside@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const b = (await request("/v4/shop/riverside")).data.branches[0].id;
  const before = db
    .prepare(
      "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=1",
    )
    .get(b).quantity;
  const invalid = await request(
    "/v4/owner/import",
    "POST",
    {
      rows: [
        { medicine_id: 1, price_pence: 499, quantity: 11 },
        { medicine_id: 999999, price_pence: 100, quantity: 1 },
      ],
    },
    o,
  );
  assert.equal(invalid.status, 400);
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=1",
      )
      .get(b).quantity,
    before,
  );
  const k = (await request("/v4/owner/sync-key", "POST", {}, o)).data.key;
  const r = await fetch(base + "/v4/inventory/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-medlane-sync-key": k },
    body: JSON.stringify({
      rows: [{ medicine_id: 1, price_pence: 314, quantity: 10 }],
    }),
  });
  assert.equal(r.status, 200);
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=1",
      )
      .get(b).quantity,
    10,
  );
  assert.equal(
    (await request("/v4/owner/sync-key", "DELETE", undefined, o)).status,
    200,
  );
  const unauthorized = await fetch(base + "/v4/inventory/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-medlane-sync-key": k },
    body: JSON.stringify({ rows: [] }),
  });
  assert.equal(unauthorized.status, 401);
});
test("V4 cookie session survives reload and logout revokes token", async () => {
  const r = await fetch(base + "/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "customer@medlane.demo",
      password: "MedLaneDemo!2026",
    }),
  });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  assert.match(r.headers.get("set-cookie"), /HttpOnly/i);
  assert.equal(
    (await fetch(base + "/auth/me", { headers: { cookie } })).status,
    200,
  );
  assert.equal(
    (
      await fetch(base + "/auth/logout", {
        method: "POST",
        headers: { cookie },
      })
    ).status,
    200,
  );
  assert.equal(
    (await fetch(base + "/auth/me", { headers: { cookie } })).status,
    401,
  );
});
test("V4 card and collection methods do not collect card details", async () => {
  const c = (
    await request("/auth/login", "POST", {
      email: "customer@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const shop = (await request("/v4/shop/medlane")).data,
    offer = shop.offers.find((x) => x.commerce_kind === "care");
  for (const method of ["visa", "mastercard", "collect"]) {
    const r = await request(
      "/v4/orders",
      "POST",
      {
        pharmacy_id: 1,
        method,
        request_id: "method-test-" + method,
        items: [{ medicine_id: offer.medicine_id, quantity: 1 }],
      },
      c,
    );
    assert.equal(r.status, 201, JSON.stringify(r.data));
    if (method === "collect") assert.equal(r.data.status, "requested");
    else {
      const p = await request(
        "/v4/orders/" + r.data.id + "/payment",
        "POST",
        {},
        c,
      );
      assert.equal(p.data.provider, "demo");
      assert.equal(p.data.qr, null);
      assert.equal(p.data.real_money, false);
    }
    assert.equal(
      (await request("/v4/orders/" + r.data.id + "/cancel", "POST", {}, c)).data
        .status,
      "cancelled",
    );
  }
});
test("V4 expired demo order returns stock", async () => {
  const c = (
    await request("/auth/login", "POST", {
      email: "customer@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const item = (await request("/v4/shop/medlane")).data.offers.find(
    (x) => x.commerce_kind === "care",
  );
  const r = await request(
    "/v4/orders",
    "POST",
    {
      pharmacy_id: 1,
      method: "visa",
      request_id: "expire-test-123",
      items: [{ medicine_id: item.medicine_id, quantity: 1 }],
    },
    c,
  );
  assert.equal(r.status, 201);
  db.prepare("UPDATE collection_orders SET expires_at=? WHERE id=?").run(
    "2000-01-01T00:00:00.000Z",
    r.data.id,
  );
  assert.equal(
    (await request("/v4/orders/" + r.data.id, "GET", undefined, c)).data.status,
    "expired",
  );
  assert.equal(
    db
      .prepare(
        "SELECT quantity FROM inventory WHERE pharmacy_id=1 AND medicine_id=?",
      )
      .get(item.medicine_id).quantity,
    item.quantity,
  );
});
test("V4 owner branding and holiday schedule are branch isolated", async () => {
  const o = (
    await request("/auth/login", "POST", {
      email: "riverside@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const result = await request(
    "/v4/owner/branding",
    "PUT",
    { name: "Riverside Test", accent: "#334455", tagline: "Test only" },
    o,
  );
  assert.equal(result.status, 200);
  assert.equal(
    (await request("/v4/shop/riverside")).data.organization.name,
    "Riverside Test",
  );
  assert.equal(
    (await request("/v4/shop/medlane")).data.organization.name,
    "MedLane",
  );
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  assert.equal(
    (
      await request(
        "/v4/owner/exceptions",
        "PUT",
        { date, label: "Test closure", is_closed: true },
        o,
      )
    ).status,
    200,
  );
  const branch = (await request("/v4/shop/riverside")).data.branches[0].id;
  assert.equal((await request("/pharmacies/" + branch)).data.openNow, false);
});
test("V4 authenticator setup and sign-in enforce valid unused codes", async () => {
  const { totp } = await import("../server/modules/security.js");
  const o = (
    await request("/auth/login", "POST", {
      email: "riverside@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const s = await request("/v4/owner/security/setup", "POST", {}, o);
  assert.equal(s.status, 200);
  const counter = Math.floor(Date.now() / 30000);
  assert.equal(
    (
      await request(
        "/v4/owner/security/enable",
        "POST",
        { code: totp(s.data.manual_key, counter - 1) },
        o,
      )
    ).status,
    200,
  );
  const login = (otp) =>
    request("/auth/login", "POST", {
      email: "riverside@medlane.demo",
      password: "MedLaneDemo!2026",
      otp,
    });
  assert.equal((await login("")).status, 401);
  assert.equal((await login(totp(s.data.manual_key, counter))).status, 200);
  assert.equal((await login(totp(s.data.manual_key, counter))).status, 401);
});
test("V4 branch owner can provision and revoke manager without cross-tenant escalation", async () => {
  const o = (
    await request("/auth/login", "POST", {
      email: "owner@medlane.demo",
      password: "MedLaneDemo!2026",
    })
  ).data.token;
  const r = await request(
    "/v4/owner/team",
    "POST",
    { email: "manager@medlane.demo", password: "TrainingManager#2026" },
    o,
  );
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const m = (
    await request("/auth/login", "POST", {
      email: "manager@medlane.demo",
      password: "TrainingManager#2026",
    })
  ).data.token;
  assert.equal(
    (await request("/v4/owner/summary", "GET", undefined, m)).status,
    200,
  );
  assert.equal(
    (await request("/v4/owner/sync-key", "POST", {}, m)).status,
    403,
  );
  assert.equal(
    (await request("/v4/owner/team/" + r.data.id, "DELETE", undefined, o))
      .status,
    200,
  );
  assert.equal(
    (await request("/v4/owner/summary", "GET", undefined, m)).status,
    403,
  );
});
