import {
  randomUUID,
  randomBytes,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import QRCode from "qrcode";
const methods = new Set(["visa", "mastercard", "alipay", "wechat", "collect"]);
const now = () => new Date().toISOString();
const fail = (res, status, error) => res.status(status).json({ error });
const testConfig = () => {
  const key = process.env.STRIPE_SECRET_KEY || "",
    secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  const appUrl = process.env.APP_URL || "http://localhost:4000";
  return {
    enabled:
      process.env.STRIPE_TEST_APPROVED === "true" &&
      key.startsWith("sk_test_") &&
      secret.startsWith("whsec_"),
    key,
    secret,
    appUrl,
  };
};
export function registerCommerce(app, db, auth, owner) {
  const get = (id) =>
    db.prepare("SELECT * FROM collection_orders WHERE id=?").get(id);
  const owned = (req) =>
    get(req.params.id)?.user_id === req.user.id ? get(req.params.id) : null;
  const event = (id, actor, status) =>
    db
      .prepare(
        "INSERT INTO collection_events(order_id,actor,status,at) VALUES(?,?,?,?)",
      )
      .run(id, actor, status, now());
  const items = (id) =>
    db
      .prepare(
        "SELECT ci.*,m.image_path,pm.commerce_kind FROM collection_items ci JOIN medicines m ON m.id=ci.medicine_id JOIN product_metadata pm ON pm.medicine_id=m.id WHERE order_id=?",
      )
      .all(id);
  const view = (o, staff = false) => ({
    ...o,
    pickup_code: staff ? undefined : o.pickup_code,
    provider_session: undefined,
    idempotency_key: undefined,
    items: items(o.id),
    history: db
      .prepare(
        "SELECT actor,status,at FROM collection_events WHERE order_id=? ORDER BY id",
      )
      .all(o.id),
  });
  const release = db.transaction((id, next, actor) => {
    const o = get(id);
    if (
      !o ||
      !["awaiting_payment", "requested", "paid", "ready"].includes(o.status)
    )
      return false;
    for (const i of items(id)) {
      db.prepare(
        "INSERT INTO inventory VALUES(?,?,?,?,?) ON CONFLICT(pharmacy_id,medicine_id) DO UPDATE SET quantity=MIN(100000,quantity+excluded.quantity),updated_at=excluded.updated_at",
      ).run(
        o.pharmacy_id,
        i.medicine_id,
        i.unit_price_pence,
        i.quantity,
        now(),
      );
    }
    db.prepare(
      "UPDATE collection_orders SET status=?, payment_status=?,updated_at=? WHERE id=?",
    ).run(
      next,
      o.payment_status === "test_paid"
        ? "refunded"
        : o.payment_status === "pay_on_collection"
          ? "pay_on_collection"
          : "failed",
      now(),
      id,
    );
    event(id, actor, next);
    return true;
  });
  const expire = () => {
    for (const x of db
      .prepare(
        "SELECT id FROM collection_orders WHERE status='awaiting_payment' AND (provider='demo' OR provider_session IS NULL) AND expires_at<?",
      )
      .all(now()))
      release(x.id, "expired", "system");
  };
  app.use("/api/v4", (_req, _res, next) => {
    expire();
    next();
  });
  app.locals.expireReservations = expire;
  app.get("/api/v4/checkout/config", (_, res) =>
    res.json({
      mode: "sandbox",
      stripe_test_enabled: testConfig().enabled,
      methods: ["visa", "mastercard", "alipay", "wechat", "collect"],
      real_money: false,
    }),
  );
  app.get("/api/v4/shop/:slug", (req, res) => {
    const org = db
      .prepare(
        "SELECT id,slug,name,accent,tagline FROM organizations WHERE slug=?",
      )
      .get(req.params.slug);
    if (!org) return fail(res, 404, "Store not found.");
    const branches = db
      .prepare(
        "SELECT p.id,p.name,p.address,p.lat,p.lng,ob.verification FROM organization_branches ob JOIN pharmacies p ON p.id=ob.pharmacy_id WHERE organization_id=? AND p.active=1",
      )
      .all(org.id);
    const offers = db
      .prepare(
        "SELECT i.medicine_id,i.pharmacy_id,i.price_pence,i.quantity,i.updated_at,pm.commerce_kind FROM inventory i JOIN organization_branches ob ON ob.pharmacy_id=i.pharmacy_id JOIN product_metadata pm ON pm.medicine_id=i.medicine_id WHERE ob.organization_id=? AND i.quantity>0 AND pm.commerce_kind IN ('care','gsl') AND ob.verification='training'",
      )
      .all(org.id);
    res.json({ organization: org, branches, offers, sandbox: true });
  });
  app.get("/api/v4/stores", (_req, res) =>
    res.json(
      db
        .prepare(
          "SELECT slug,name,accent,tagline FROM organizations ORDER BY id",
        )
        .all(),
    ),
  );
  const makeOrder = db.transaction((user, body) => {
    expire();
    if (
      typeof body.request_id !== "string" ||
      body.request_id.length < 8 ||
      body.request_id.length > 100
    )
      throw Error("Invalid request identifier.");
    const duplicate = db
      .prepare(
        "SELECT * FROM collection_orders WHERE user_id=? AND idempotency_key=?",
      )
      .get(user.id, body.request_id);
    if (duplicate) return duplicate;
    if (
      !Number.isInteger(body.pharmacy_id) ||
      !methods.has(body.method) ||
      !Array.isArray(body.items) ||
      body.items.length < 1 ||
      body.items.length > 12 ||
      typeof body.request_id !== "string" ||
      body.request_id.length < 8 ||
      body.request_id.length > 100
    )
      throw Error("Invalid basket or payment method.");
    const branch = db
      .prepare(
        "SELECT ob.* FROM organization_branches ob JOIN pharmacies p ON p.id=ob.pharmacy_id WHERE p.id=? AND p.active=1 AND ob.verification='training'",
      )
      .get(body.pharmacy_id);
    if (!branch)
      throw Error(
        "Only the clearly labelled training stores accept sandbox orders.",
      );
    let total = 0,
      medicineCount = 0;
    const lines = [],
      ids = new Set();
    for (const i of body.items) {
      if (
        !Number.isInteger(i.medicine_id) ||
        !Number.isInteger(i.quantity) ||
        i.quantity < 1 ||
        i.quantity > 5 ||
        ids.has(i.medicine_id)
      )
        throw Error("Invalid item quantity.");
      ids.add(i.medicine_id);
      const row = db
        .prepare(
          "SELECT i.*,m.name,m.prescription,pm.commerce_kind FROM inventory i JOIN medicines m ON m.id=i.medicine_id JOIN product_metadata pm ON pm.medicine_id=m.id WHERE i.pharmacy_id=? AND i.medicine_id=?",
        )
        .get(body.pharmacy_id, i.medicine_id);
      if (!row || row.quantity < i.quantity)
        throw Error("An item is no longer available.");
      if (row.prescription || !["care", "gsl"].includes(row.commerce_kind))
        throw Error(
          "This product requires pharmacist review and is not available for checkout.",
        );
      if (row.commerce_kind === "gsl") {
        medicineCount += i.quantity;
        if (i.quantity !== 1 || body.acknowledge !== true)
          throw Error(
            "The training medicine requires a checked label acknowledgement and one pack maximum.",
          );
      }
      if (medicineCount > 1)
        throw Error(
          "Only a single medicine pack may be demonstrated per sandbox order.",
        );
      total += row.price_pence * i.quantity;
      lines.push({ ...row, ordered: i.quantity });
    }
    const id = "ML-" + randomBytes(6).toString("hex").toUpperCase(),
      stamp = now();
    const status = body.method === "collect" ? "requested" : "awaiting_payment";
    const provider =
      body.method !== "collect" &&
      testConfig().enabled &&
      lines.every((l) => l.commerce_kind === "care")
        ? "stripe_test"
        : "demo";
    db.prepare(
      "INSERT INTO collection_orders(id,user_id,pharmacy_id,organization_id,idempotency_key,status,method,payment_status,total_pence,pickup_code,created_at,expires_at,updated_at,provider) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      id,
      user.id,
      body.pharmacy_id,
      branch.organization_id,
      body.request_id,
      status,
      body.method,
      body.method === "collect" ? "pay_on_collection" : "unpaid",
      total,
      randomBytes(4).toString("hex").toUpperCase(),
      stamp,
      body.method === "collect"
        ? null
        : new Date(Date.now() + 30 * 60000).toISOString(),
      stamp,
      provider,
    );
    for (const l of lines) {
      db.prepare(
        "UPDATE inventory SET quantity=quantity-?,updated_at=? WHERE pharmacy_id=? AND medicine_id=?",
      ).run(l.ordered, stamp, body.pharmacy_id, l.medicine_id);
      db.prepare("INSERT INTO collection_items VALUES(?,?,?,?,?)").run(
        id,
        l.medicine_id,
        l.name,
        l.ordered,
        l.price_pence,
      );
    }
    event(id, "customer", status);
    return get(id);
  });
  app.post("/api/v4/orders", auth, (req, res) => {
    if (req.user.role !== "customer")
      return fail(res, 403, "Use a customer account to create an order.");
    try {
      res.status(201).json(view(makeOrder(req.user, req.body || {})));
    } catch (e) {
      fail(res, 400, e.message);
    }
  });
  app.get("/api/v4/orders", auth, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT * FROM collection_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 100",
        )
        .all(req.user.id)
        .map((o) => view(o)),
    ),
  );
  app.get("/api/v4/orders/:id", auth, (req, res) => {
    const o = owned(req);
    if (!o) return fail(res, 404, "Order not found.");
    res.json(view(o));
  });
  app.post("/api/v4/orders/:id/payment", auth, async (req, res) => {
    const o = owned(req);
    if (!o) return fail(res, 404, "Order not found.");
    if (o.status !== "awaiting_payment")
      return fail(res, 409, "Order is not awaiting payment.");
    if (o.provider === "demo") {
      const wallet = ["alipay", "wechat"].includes(o.method);
      const qr = wallet
        ? await QRCode.toDataURL(
            "MEDLANE-DEMO|" +
              o.method.toUpperCase() +
              "|" +
              o.id +
              "|GBP-" +
              (o.total_pence / 100).toFixed(2),
            { width: 228, margin: 2, errorCorrectionLevel: "M" },
          )
        : null;
      return res.json({
        provider: "demo",
        method: o.method,
        qr,
        real_money: false,
        reference: o.id,
      });
    }
    const c = testConfig();
    if (!c.enabled)
      return fail(res, 503, "Approved Stripe test configuration is required.");
    try {
      const values = new URLSearchParams({
        mode: "payment",
        client_reference_id: o.id,
        success_url: c.appUrl + "/?order=" + o.id,
        cancel_url: c.appUrl + "/?order=" + o.id,
        "metadata[order_id]": o.id,
        "metadata[sandbox]": "true",
      });
      values.set(
        "payment_method_types[0]",
        o.method === "wechat"
          ? "wechat_pay"
          : o.method === "alipay"
            ? "alipay"
            : "card",
      );
      if (o.method === "wechat")
        values.set("payment_method_options[wechat_pay][client]", "web");
      items(o.id).forEach((l, i) => {
        values.set("line_items[" + i + "][price_data][currency]", "gbp");
        values.set(
          "line_items[" + i + "][price_data][product_data][name]",
          l.name,
        );
        values.set(
          "line_items[" + i + "][price_data][unit_amount]",
          String(l.unit_price_pence),
        );
        values.set("line_items[" + i + "][quantity]", String(l.quantity));
      });
      const response = await fetch(
        "https://api.stripe.com/v1/checkout/sessions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + c.key,
            "Content-Type": "application/x-www-form-urlencoded",
            "Idempotency-Key": "medlane-test-" + o.id,
          },
          body: values,
          signal: AbortSignal.timeout(18000),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.url || data.livemode)
        throw Error(
          "Payment provider could not initialize this test method. Check account approval and enabled methods.",
        );
      if (get(o.id).status !== "awaiting_payment")
        return fail(res, 409, "Order has changed.");
      db.prepare(
        "UPDATE collection_orders SET provider_session=?,updated_at=? WHERE id=?",
      ).run(data.id, now(), o.id);
      return res.json({
        provider: "stripe_test",
        url: data.url,
        real_money: false,
      });
    } catch (e) {
      return fail(res, 502, e.message);
    }
  });
  const paid = db.transaction((id, actor) => {
    const o = get(id);
    if (!o || o.status !== "awaiting_payment") return false;
    db.prepare(
      "UPDATE collection_orders SET status='paid',payment_status='test_paid',updated_at=? WHERE id=?",
    ).run(now(), id);
    event(id, actor, "paid");
    return true;
  });
  app.post("/api/v4/orders/:id/demo-confirm", auth, (req, res) => {
    const o = owned(req);
    if (!o) return fail(res, 404, "Order not found.");
    if (o.provider !== "demo")
      return fail(
        res,
        403,
        "Test provider confirmation must arrive by signed webhook.",
      );
    if (o.status === "paid") return res.json(view(o));
    if (!paid(o.id, "sandbox-payment"))
      return fail(res, 409, "Order cannot be paid.");
    res.json(view(get(o.id)));
  });
  app.post("/api/v4/orders/:id/cancel", auth, (req, res) => {
    const o = owned(req);
    if (!o) return fail(res, 404, "Order not found.");
    if (o.provider === "stripe_test" && o.provider_session)
      return fail(
        res,
        409,
        "Cancel the hosted Stripe test session first; provider expiration releases stock.",
      );
    if (!["awaiting_payment", "requested", "paid"].includes(o.status))
      return fail(res, 409, "Order cannot be cancelled in this state.");
    release(o.id, "cancelled", "customer");
    res.json(view(get(o.id)));
  });
  app.get("/api/v4/owner/orders", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT * FROM collection_orders WHERE pharmacy_id=? ORDER BY created_at DESC LIMIT 100",
        )
        .all(req.user.pharmacy_id)
        .map((o) => view(o, true)),
    ),
  );
  app.patch("/api/v4/owner/orders/:id", auth, owner, (req, res) => {
    const o = get(req.params.id);
    if (!o || o.pharmacy_id !== req.user.pharmacy_id)
      return fail(res, 404, "Order not found.");
    const action = req.body?.action;
    if (
      action === "cancel" &&
      o.provider === "demo" &&
      ["requested", "awaiting_payment", "paid", "ready"].includes(o.status)
    ) {
      release(o.id, "cancelled", "staff:" + req.user.id);
      return res.json(view(get(o.id), true));
    }
    if (action === "ready" && ["requested", "paid"].includes(o.status)) {
      db.prepare(
        "UPDATE collection_orders SET status='ready',updated_at=? WHERE id=?",
      ).run(now(), o.id);
      event(o.id, "staff:" + req.user.id, "ready");
      return res.json(view(get(o.id), true));
    }
    if (
      action === "collect" &&
      o.status === "ready" &&
      String(req.body.code || "").toUpperCase() === o.pickup_code
    ) {
      db.prepare(
        "UPDATE collection_orders SET status='collected',updated_at=? WHERE id=?",
      ).run(now(), o.id);
      event(o.id, "staff:" + req.user.id, "collected");
      return res.json(view(get(o.id), true));
    }
    fail(res, 409, "Invalid transition or collection code.");
  });
  // Called by the raw-body webhook handler (only approved Stripe TEST accounts).
  return (req, res) => {
    const c = testConfig();
    if (!c.enabled) return fail(res, 503, "Stripe test mode disabled.");
    try {
      const header = String(req.headers["stripe-signature"] || "");
      const parts = header.split(",").map((p) => p.split("="));
      const t = parts.find((x) => x[0] === "t")?.[1];
      if (
        !t ||
        !/^\d+$/.test(t) ||
        Math.abs(Date.now() / 1000 - Number(t)) > 300
      )
        throw Error("Invalid webhook timestamp.");
      const expected = createHmac("sha256", c.secret)
        .update(t + ".")
        .update(req.body)
        .digest();
      if (
        !parts
          .filter((x) => x[0] === "v1")
          .some((x) => {
            try {
              const actual = Buffer.from(x[1], "hex");
              return (
                actual.length === expected.length &&
                timingSafeEqual(actual, expected)
              );
            } catch {
              return false;
            }
          })
      )
        throw Error("Invalid webhook signature.");
      const e = JSON.parse(req.body.toString());
      const s = e.data?.object,
        id = s?.metadata?.order_id;
      if (e.livemode !== false || !id) return res.json({ received: true });
      const o = get(id);
      if (
        !o ||
        o.provider !== "stripe_test" ||
        s.id !== o.provider_session ||
        s.amount_total !== o.total_pence ||
        s.currency !== "gbp"
      )
        return fail(res, 400, "Webhook order mismatch.");
      db.transaction(() => {
        if (
          db
            .prepare("SELECT 1 FROM payment_events WHERE provider_event_id=?")
            .get(e.id)
        )
          return;
        db.prepare("INSERT INTO payment_events VALUES(?,?,?,?)").run(
          e.id,
          id,
          e.type,
          now(),
        );
        if (
          [
            "checkout.session.completed",
            "checkout.session.async_payment_succeeded",
          ].includes(e.type) &&
          s.payment_status === "paid"
        )
          paid(id, "stripe-test-webhook");
        else if (
          [
            "checkout.session.expired",
            "checkout.session.async_payment_failed",
          ].includes(e.type) &&
          get(id).status === "awaiting_payment"
        )
          release(id, "expired", "stripe-test-webhook");
      })();
      res.json({ received: true });
    } catch (e) {
      fail(res, 400, "Webhook validation failed.");
    }
  };
}
