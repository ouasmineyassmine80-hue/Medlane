import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { once } from "node:events";
import express from "express";
import { createApp } from "../server/index.js";
import { catalogSQL, createDatabase } from "../server/db.js";
import { registerRoutes } from "../server/modules/routes.js";
import { clock, openAt, boundList } from "../client/src/v7/visit.js";
import { guidance } from "../client/src/v7/guide.js";
import { rankProducts } from "../client/src/v5/search.js";
let db, server, url, products;
const match = (q) => rankProducts(products, q);
const get = (p) => fetch(url + p);
before(async () => {
  db = createDatabase(":memory:");
  products = db.prepare(catalogSQL).all();
  server = createApp(db, "temporary-local-test-secret-v7-qa").listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  url = "http://127.0.0.1:" + server.address().port + "/api/";
});
after(() => {
  server.close();
  db.close();
});
test("U09 exact strengths exclude wrong numbers", () => {
  for (const q of ["paracetamol 50 mg", "ibuprofen 20mg", "paracetamol 0.5mg"])
    assert.equal(match(q).length, 0);
});
test("U10 mg spacing is immaterial", () => {
  assert.deepEqual(match("ibuprofen 200mg"), match("ibuprofen 200 mg"));
  assert.equal(match("paracetamol 500mg").length, 2);
});
test("U11 suspension denominator is required", () => {
  assert.equal(match("ibuprofen 100 mg/5 ml").length, 4);
  assert.equal(match("ibuprofen 100mg/10ml").length, 0);
  assert.equal(match("ibuprofen 100mg").length, 1);
});
test("U12 toothpaste does not expand to unrelated categories", () => {
  assert.equal(match("toothpaste").length, 2);
  assert.ok(match("toothpaste").every((x) => /toothpaste/i.test(x.name)));
});
test("U13 scheduled arrival checks close boundary and unknown hours", () => {
  const p = { hours: [{ weekday: 1, opens: 600, closes: 615 }] };
  assert.equal(openAt(p, clock(new Date("2026-07-06T09:14Z"))), true);
  assert.equal(openAt(p, clock(new Date("2026-07-06T09:15Z"))), false);
  assert.equal(openAt({}, clock(new Date())), null);
});
test("U14 midnight rollover and exceptions are date-specific", () => {
  const c = clock(new Date("2026-07-06T23:05Z"));
  assert.equal(c.date, "2026-07-07");
  const p = {
    hours: [{ weekday: 2, opens: 0, closes: 100 }],
    special_hours: { date: "2026-07-06", is_closed: 1 },
  };
  assert.ok(openAt(p, c));
  p.special_hours.date = c.date;
  assert.equal(openAt(p, c), false);
});
test("U15 unknown hours never qualify as confirmed open", () => {
  assert.equal(
    boundList([{ phone: "01", distance: 0.25 }], {
      phone: true,
      later: true,
      when: clock(new Date()),
    }).length,
    0,
  );
});
test("U16 every seeded pack has uses, warnings and a source", () => {
  for (const p of products) {
    const g = guidance(p);
    assert.ok(g.uses && g.check && g.pregnancy);
    assert.ok(g.url.startsWith("https://"));
    if (g.medical)
      assert.ok(
        ["www.nhs.uk", "www.medicines.org.uk"].includes(
          new URL(g.url).hostname,
        ),
      );
  }
  assert.equal(guidance({ id: 99223 }), null);
});
test("F30 nearby list respects radius and sorts by distance", async () => {
  const a = await (await get("v7/places?radius=1")).json();
  assert.ok(
    a.length > 0 &&
      a.every(
        (x, i) =>
          x.distance <= 1 &&
          (!i || x.distance >= a[i - 1].distance) &&
          !("quantity" in x),
      ),
  );
});
test("F31 unknown sample pack and invalid radius return errors", async () => {
  assert.equal((await get("v7/sample/9999")).status, 404);
  assert.equal((await get("v7/places?radius=-1")).status, 400);
});
test("F32 price layer is marked simulated and contains one product only", async () => {
  let a = await (await get("v7/sample/1")).json();
  assert.equal(a.medicine_id, 1);
  assert.ok(
    a.simulated &&
      a.items.length > 0 &&
      a.items.every((x) => x.quantity > 0 && x.price_pence > 0),
  );
});
test("F33 routes reject fictitious stores and invalid coordinates before provider calls", async () => {
  assert.equal(
    (await get("v7/route/1?mode=foot&lat=51.5&lng=-0.1")).status,
    404,
  );
  assert.equal((await get("v7/route/3?mode=foot&lat=41&lng=-0.1")).status, 400);
});
test("F34 stub routing adapter returns map coordinates and throttles bursts", async () => {
  const app = express();
  registerRoutes(app, db, async () => ({
    ok: true,
    json: async () => ({
      routes: [
        {
          duration: 180,
          distance: 210,
          geometry: {
            coordinates: [
              [-0.12, 51.51],
              [-0.13, 51.5],
            ],
          },
        },
      ],
    }),
  }));
  const s = app.listen(0, "127.0.0.1");
  await once(s, "listening");
  try {
    const u =
      "http://127.0.0.1:" +
      s.address().port +
      "/api/v7/route/3?mode=foot&lat=51.5&lng=-0.1";
    const r = await (await fetch(u)).json();
    assert.deepEqual(r.line[0], [51.51, -0.12]);
    assert.equal((await fetch(u)).status, 429);
  } finally {
    s.close();
  }
});
test("F35 a query for 50 mg must not match 500 mg via the REST endpoint", async () => {
  let a = await (
    await get("search?q=paracetamol%2050%20mg&catalogOnly=1")
  ).json();
  assert.equal(a.results.length, 0);
});
