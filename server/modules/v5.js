import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { catalogSQL, distance } from "../db.js";
import { rankProducts, sku, validGtin } from "../../client/src/v5/search.js";
const now = () => new Date().toISOString(),
  fail = (res, status, error) => res.status(status).json({ error });
const hash = (s) => createHash("sha256").update(String(s)).digest("hex");
const isPassword = (s) =>
  typeof s === "string" && s.length >= 12 && Buffer.byteLength(s) <= 72;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const dateString = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export function bootstrapV5(db) {
  // Only track mutations after seeding. Opening balances are separate from movements.
  db.exec(`
 CREATE TRIGGER IF NOT EXISTS v5_stock_update AFTER UPDATE OF quantity ON inventory WHEN NEW.quantity<>OLD.quantity
 BEGIN INSERT INTO inventory_movements(pharmacy_id,medicine_id,delta,before_qty,after_qty,event,at) VALUES(NEW.pharmacy_id,NEW.medicine_id,NEW.quantity-OLD.quantity,OLD.quantity,NEW.quantity,'quantity change',strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
 CREATE TRIGGER IF NOT EXISTS v5_stock_insert AFTER INSERT ON inventory
 BEGIN INSERT INTO inventory_movements(pharmacy_id,medicine_id,delta,before_qty,after_qty,event,at) VALUES(NEW.pharmacy_id,NEW.medicine_id,NEW.quantity,0,NEW.quantity,'listing added',strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
 CREATE TRIGGER IF NOT EXISTS v5_stock_delete AFTER DELETE ON inventory
 BEGIN INSERT INTO inventory_movements(pharmacy_id,medicine_id,delta,before_qty,after_qty,event,at) VALUES(OLD.pharmacy_id,OLD.medicine_id,-OLD.quantity,OLD.quantity,0,'listing removed',strftime('%Y-%m-%dT%H:%M:%fZ','now')); END;
 CREATE TRIGGER IF NOT EXISTS v5_alert_update AFTER UPDATE OF quantity ON inventory
 BEGIN UPDATE stock_alerts SET notified_at=CASE WHEN NEW.quantity>0 AND last_available=0 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE notified_at END,acknowledged_at=CASE WHEN NEW.quantity>0 AND last_available=0 THEN NULL ELSE acknowledged_at END,last_available=CASE WHEN NEW.quantity>0 THEN 1 ELSE 0 END WHERE pharmacy_id=NEW.pharmacy_id AND medicine_id=NEW.medicine_id; END;
 CREATE TRIGGER IF NOT EXISTS v5_alert_insert AFTER INSERT ON inventory
 BEGIN UPDATE stock_alerts SET notified_at=CASE WHEN NEW.quantity>0 AND last_available=0 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE notified_at END,acknowledged_at=CASE WHEN NEW.quantity>0 AND last_available=0 THEN NULL ELSE acknowledged_at END,last_available=CASE WHEN NEW.quantity>0 THEN 1 ELSE 0 END WHERE pharmacy_id=NEW.pharmacy_id AND medicine_id=NEW.medicine_id; END;
 CREATE TRIGGER IF NOT EXISTS v5_alert_delete AFTER DELETE ON inventory
 BEGIN UPDATE stock_alerts SET last_available=0 WHERE pharmacy_id=OLD.pharmacy_id AND medicine_id=OLD.medicine_id; END;`);
}
export function registerV5(app, db, auth, owner) {
  const all = () => db.prepare(catalogSQL + " ORDER BY name").all();
  const training = (id) =>
    db
      .prepare(
        "SELECT p.id,p.name,p.address,p.lat,p.lng,o.slug FROM pharmacies p JOIN organization_branches ob ON p.id=ob.pharmacy_id JOIN organizations o ON o.id=ob.organization_id WHERE p.id=? AND p.active=1 AND ob.verification='training'",
      )
      .get(id);
  const customer = (req, res, next) =>
    req.user.role === "customer"
      ? next()
      : fail(res, 403, "Customer account required.");
  const branch = (req) => req.user.pharmacy_id;
  app.get("/api/v5/products/search", (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length > 100) return fail(res, 400, "Search too long.");
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24)),
      offset = Math.max(0, Number(req.query.offset) || 0);
    const products = rankProducts(all(), q);
    res.json({
      total: products.length,
      items: products.slice(offset, offset + limit),
      query: q,
    });
  });
  app.get("/api/v5/locations", (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 2 || q.length > 100) return res.json([]);
    const s = "%" + q.replaceAll(" ", "%") + "%";
    res.json(
      db
        .prepare(
          "SELECT id,name,address,district,lat,lng FROM pharmacies WHERE active=1 AND (address LIKE ? OR district LIKE ? OR name LIKE ?) ORDER BY CASE WHEN address LIKE ? THEN 0 ELSE 1 END,name LIMIT 15",
        )
        .all(s, s, s, s),
    );
  });
  app.get("/api/v5/product/:id/label", async (req, res) => {
    const m = db.prepare(catalogSQL + " WHERE m.id=?").get(req.params.id);
    if (!m) return fail(res, 404, "Product not found.");
    res.json({
      sku: sku(m.id),
      qr: await QRCode.toDataURL(sku(m.id), { width: 220, margin: 2 }),
      gtin: m.gtin || null,
      kind: "internal training QR, not manufacturer barcode",
    });
  });
  app.post("/api/v5/planner", (req, res) => {
    const ids = req.body?.items,
      lat = Number(req.body?.lat ?? 51.5074),
      lng = Number(req.body?.lng ?? -0.1278);
    if (
      !Array.isArray(ids) ||
      ids.length < 1 ||
      ids.length > 10 ||
      new Set(ids).size !== ids.length ||
      ids.some((x) => !int(x, 1, 10000000)) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return fail(
        res,
        400,
        "Select 1–10 distinct products and a valid location.",
      );
    const medicines = ids.map((id) =>
      db
        .prepare(
          "SELECT m.id,m.name,pm.commerce_kind FROM medicines m JOIN product_metadata pm ON pm.medicine_id=m.id WHERE m.id=?",
        )
        .get(id),
    );
    if (medicines.some((x) => !x)) return fail(res, 400, "Unknown product.");
    const places = db
      .prepare(
        "SELECT p.id,p.name,p.address,p.lat,p.lng,o.slug FROM pharmacies p JOIN organization_branches ob ON p.id=ob.pharmacy_id JOIN organizations o ON o.id=ob.organization_id WHERE ob.verification='training' AND p.active=1",
      )
      .all();
    const results = places
      .map((p) => {
        const offers = medicines.map((m) => {
          const i = db
            .prepare(
              "SELECT quantity,price_pence,updated_at FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
            )
            .get(p.id, m.id);
          return { ...m, ...i, available: !!i && i.quantity > 0 };
        });
        const count = offers.filter((o) => o.available).length;
        return {
          ...p,
          distance_km: Math.round(distance(lat, lng, p.lat, p.lng) * 100) / 100,
          available: count,
          total_pence: offers.reduce(
            (n, o) => n + (o.available ? o.price_pence : 0),
            0,
          ),
          offers,
          complete: count === ids.length,
          checkout_eligible: offers.every(
            (o) => o.available && o.commerce_kind === "care",
          ),
          source: "training",
        };
      })
      .sort(
        (a, b) =>
          b.available - a.available ||
          a.total_pence - b.total_pence ||
          a.distance_km - b.distance_km,
      );
    res.json({ results, items: ids.length, simulated: true });
  });
  app.get("/api/v5/alerts", auth, customer, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT a.*,m.name,m.image_path,p.name pharmacy,COALESCE(i.quantity,0) quantity FROM stock_alerts a JOIN medicines m ON m.id=a.medicine_id JOIN pharmacies p ON p.id=a.pharmacy_id LEFT JOIN inventory i ON i.pharmacy_id=a.pharmacy_id AND i.medicine_id=a.medicine_id WHERE user_id=? ORDER BY a.created_at DESC",
        )
        .all(req.user.id),
    ),
  );
  app.post("/api/v5/alerts", auth, customer, (req, res) => {
    const { medicine_id, pharmacy_id } = req.body || {};
    if (
      !int(medicine_id, 1, 10000000) ||
      !training(pharmacy_id) ||
      !db.prepare("SELECT id FROM medicines WHERE id=?").get(medicine_id)
    )
      return fail(res, 400, "Select a valid product and training branch.");
    if (
      db
        .prepare("SELECT count(*) n FROM stock_alerts WHERE user_id=?")
        .get(req.user.id).n >= 100
    )
      return fail(res, 400, "Maximum 100 alerts.");
    const qty =
      db
        .prepare(
          "SELECT quantity FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
        )
        .get(pharmacy_id, medicine_id)?.quantity || 0;
    db.prepare(
      "INSERT OR IGNORE INTO stock_alerts(user_id,medicine_id,pharmacy_id,created_at,last_available) VALUES(?,?,?,?,?)",
    ).run(req.user.id, medicine_id, pharmacy_id, now(), qty > 0 ? 1 : 0);
    res
      .status(201)
      .json({ subscribed: true, available: qty > 0, channel: "in-app" });
  });
  app.delete("/api/v5/alerts/:branch/:medicine", auth, customer, (req, res) => {
    db.prepare(
      "DELETE FROM stock_alerts WHERE user_id=? AND pharmacy_id=? AND medicine_id=?",
    ).run(req.user.id, req.params.branch, req.params.medicine);
    res.json({ ok: true });
  });
  app.post("/api/v5/alerts/read", auth, customer, (req, res) => {
    db.prepare(
      "UPDATE stock_alerts SET acknowledged_at=? WHERE user_id=? AND notified_at IS NOT NULL",
    ).run(now(), req.user.id);
    res.json({ ok: true });
  });
  app.get("/api/v5/consultations", auth, customer, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT c.*,p.name pharmacy FROM consultations c JOIN pharmacies p ON p.id=c.pharmacy_id WHERE customer_id=? ORDER BY c.id DESC LIMIT 50",
        )
        .all(req.user.id),
    ),
  );
  app.post("/api/v5/consultations", auth, customer, (req, res) => {
    const { pharmacy_id, topic, requested_at } = req.body || {};
    const date = Date.parse(requested_at);
    if (
      !training(pharmacy_id) ||
      !["product_information", "collection", "general"].includes(topic) ||
      !Number.isFinite(date) ||
      date < Date.now() + 60000 ||
      date > Date.now() + 30 * 86400000
    )
      return fail(
        res,
        400,
        "Choose a training branch and a time in the next 30 days.",
      );
    if (
      db
        .prepare(
          "SELECT count(*) n FROM consultations WHERE customer_id=? AND state IN('requested','confirmed')",
        )
        .get(req.user.id).n >= 5
    )
      return fail(res, 400, "Maximum 5 pending requests.");
    const id = db
      .prepare(
        "INSERT INTO consultations(customer_id,pharmacy_id,topic,requested_at,state,created_at,updated_at) VALUES(?,?,?,?,'requested',?,?)",
      )
      .run(
        req.user.id,
        pharmacy_id,
        topic,
        new Date(date).toISOString(),
        now(),
        now(),
      ).lastInsertRowid;
    res.status(201).json({ id, state: "requested", training: true });
  });
  app.patch("/api/v5/consultations/:id/cancel", auth, customer, (req, res) => {
    const r = db
      .prepare(
        "UPDATE consultations SET state='cancelled',updated_at=? WHERE id=? AND customer_id=? AND state IN('requested','confirmed')",
      )
      .run(now(), req.params.id, req.user.id);
    if (!r.changes) return fail(res, 404, "Active request not found.");
    res.json({ ok: true });
  });
  app.get("/api/v5/owner/consultations", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT id,topic,requested_at,appointment_at,state,created_at FROM consultations WHERE pharmacy_id=? ORDER BY id DESC LIMIT 100",
        )
        .all(branch(req)),
    ),
  );
  app.patch("/api/v5/owner/consultations/:id", auth, owner, (req, res) => {
    const x = db
      .prepare("SELECT * FROM consultations WHERE id=? AND pharmacy_id=?")
      .get(req.params.id, branch(req));
    if (!x) return fail(res, 404, "Request not found.");
    const state = req.body?.state;
    let appointment = x.appointment_at;
    if (state === "confirmed" && x.state === "requested") {
      const t = Date.parse(req.body.appointment_at || x.requested_at);
      if (
        !Number.isFinite(t) ||
        t < Date.now() ||
        t > Date.now() + 30 * 86400000
      )
        return fail(res, 400, "Select a future appointment.");
      appointment = new Date(t).toISOString();
      if (
        db
          .prepare(
            "SELECT id FROM consultations WHERE pharmacy_id=? AND state='confirmed' AND ABS(strftime('%s',appointment_at)-strftime('%s',?))<1800",
          )
          .get(branch(req), appointment)
      )
        return fail(res, 409, "Another training appointment overlaps.");
    } else if (
      !(state === "completed" && x.state === "confirmed") &&
      !(state === "cancelled" && ["requested", "confirmed"].includes(x.state))
    )
      return fail(res, 409, "Invalid consultation status transition.");
    db.prepare(
      "UPDATE consultations SET state=?,appointment_at=?,updated_at=? WHERE id=?",
    ).run(state, appointment, now(), x.id);
    res.json({ ok: true });
  });
  app.get("/api/v5/owner/analytics", auth, owner, (req, res) => {
    const rows = db
      .prepare(
        "SELECT date(o.updated_at) day,SUM(ci.quantity) units FROM collection_orders o JOIN collection_items ci ON ci.order_id=o.id WHERE o.pharmacy_id=? AND o.status='collected' AND date(o.updated_at)>=date('now','-13 days') GROUP BY date(o.updated_at)",
      )
      .all(branch(req));
    const series = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - 13 + i);
      const day = d.toISOString().slice(0, 10);
      return { day, units: rows.find((r) => r.day === day)?.units || 0 };
    });
    const observed = rows.length;
    const forecast =
      observed >= 3
        ? Math.round(
            (series.slice(-7).reduce((n, d) => n + d.units, 0) / 7) * 10,
          ) / 10
        : null;
    const top = db
      .prepare(
        "SELECT ci.name,SUM(ci.quantity) units FROM collection_items ci JOIN collection_orders o ON o.id=ci.order_id WHERE o.pharmacy_id=? AND o.status='collected' GROUP BY ci.medicine_id,ci.name ORDER BY units DESC LIMIT 5",
      )
      .all(branch(req));
    res.json({
      series,
      forecast,
      observed_days: observed,
      top,
      method:
        "7-day moving average of collected training units; minimum 3 observed days",
      simulated: true,
    });
  });
  app.get("/api/v5/owner/movements", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT im.*,m.name FROM inventory_movements im JOIN medicines m ON m.id=im.medicine_id WHERE pharmacy_id=? ORDER BY im.id DESC LIMIT 150",
        )
        .all(branch(req)),
    ),
  );
  app.get("/api/v5/owner/reconcile", auth, owner, (req, res) => {
    res.json(
      db
        .prepare(
          "SELECT m.id,m.name,COALESCE(i.quantity,0) available,SUM(CASE WHEN b.expiry_date>date('now') THEN b.quantity ELSE 0 END) unexpired_batch_units,SUM(CASE WHEN b.expiry_date<=date('now') THEN b.quantity ELSE 0 END) expired_units,MIN(CASE WHEN b.expiry_date>date('now') AND b.quantity>0 THEN b.expiry_date END) next_expiry FROM stock_batches b JOIN medicines m ON m.id=b.medicine_id LEFT JOIN inventory i ON i.medicine_id=b.medicine_id AND i.pharmacy_id=b.pharmacy_id WHERE b.pharmacy_id=? GROUP BY m.id,m.name,i.quantity ORDER BY next_expiry",
        )
        .all(branch(req)),
    );
  });
  app.get("/api/v5/owner/suppliers", auth, owner, (req, res) =>
    res.json({
      suppliers: db
        .prepare("SELECT * FROM suppliers WHERE pharmacy_id=? ORDER BY name")
        .all(branch(req)),
      plans: db
        .prepare(
          "SELECT pp.*,s.name supplier,m.name product FROM purchase_plans pp JOIN suppliers s ON s.id=pp.supplier_id JOIN medicines m ON m.id=pp.medicine_id WHERE pp.pharmacy_id=? ORDER BY pp.id DESC LIMIT 100",
        )
        .all(branch(req)),
    }),
  );
  app.post("/api/v5/owner/suppliers", auth, owner, (req, res) => {
    const { name, contact } = req.body || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 100 ||
      typeof contact !== "string" ||
      contact.length > 150
    )
      return fail(res, 400, "Enter a valid supplier and contact.");
    try {
      const id = db
        .prepare(
          "INSERT INTO suppliers(pharmacy_id,name,contact) VALUES(?,?,?)",
        )
        .run(branch(req), name.trim(), contact.trim()).lastInsertRowid;
      res.status(201).json({ id });
    } catch {
      fail(res, 409, "Supplier already exists.");
    }
  });
  app.post("/api/v5/owner/purchase-plans", auth, owner, (req, res) => {
    const { supplier_id, medicine_id, quantity } = req.body || {};
    if (
      !int(quantity, 1, 10000) ||
      !db
        .prepare("SELECT 1 FROM suppliers WHERE id=? AND pharmacy_id=?")
        .get(supplier_id, branch(req)) ||
      !db.prepare("SELECT 1 FROM medicines WHERE id=?").get(medicine_id)
    )
      return fail(res, 400, "Invalid training purchase plan.");
    const id = db
      .prepare(
        "INSERT INTO purchase_plans(pharmacy_id,supplier_id,medicine_id,quantity,state,created_at,updated_at) VALUES(?,?,?,?,'draft',?,?)",
      )
      .run(
        branch(req),
        supplier_id,
        medicine_id,
        quantity,
        now(),
        now(),
      ).lastInsertRowid;
    res.status(201).json({ id });
  });
  app.patch("/api/v5/owner/purchase-plans/:id", auth, owner, (req, res) => {
    const state = req.body?.state;
    if (!["received", "cancelled"].includes(state))
      return fail(res, 400, "Invalid plan state.");
    const r = db
      .prepare(
        "UPDATE purchase_plans SET state=?,updated_at=? WHERE id=? AND pharmacy_id=? AND state='draft'",
      )
      .run(state, now(), req.params.id, branch(req));
    if (!r.changes) return fail(res, 404, "Draft not found.");
    res.json({
      ok: true,
      message:
        "Recorded only; stock updates require a separate validated inventory or batch entry.",
    });
  });
  app.get("/api/v5/orders/:id/receipt", auth, (req, res) => {
    const o = db
      .prepare(
        "SELECT o.*,p.name pharmacy FROM collection_orders o JOIN pharmacies p ON p.id=o.pharmacy_id WHERE o.id=? AND o.user_id=?",
      )
      .get(req.params.id, req.user.id);
    if (!o) return fail(res, 404, "Receipt not found.");
    const items = db
      .prepare(
        "SELECT name,quantity,unit_price_pence FROM collection_items WHERE order_id=?",
      )
      .all(o.id);
    res.json({
      order: o.id,
      created_at: o.created_at,
      pharmacy: o.pharmacy,
      status: o.status,
      payment_status: o.payment_status,
      total_pence: o.total_pence,
      items,
      currency: "GBP",
      sandbox: true,
    });
  });
  const changePassword = db.transaction((id, pass) => {
    db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(pass, id);
    db.prepare(
      "INSERT INTO account_versions VALUES(?,1) ON CONFLICT(user_id) DO UPDATE SET version=version+1",
    ).run(id);
    db.prepare("DELETE FROM recovery_codes WHERE user_id=?").run(id);
  });
  app.post("/api/v5/account/password", auth, async (req, res) => {
    const { current, password } = req.body || {};
    const u = db
      .prepare("SELECT password_hash FROM users WHERE id=?")
      .get(req.user.id);
    if (
      !isPassword(password) ||
      typeof current !== "string" ||
      !(await bcrypt.compare(current, u.password_hash))
    )
      return fail(
        res,
        400,
        "Check current password and use 12–72 byte new password.",
      );
    changePassword(req.user.id, await bcrypt.hash(password, 10));
    res.json({ ok: true, sign_in_required: true });
  });
  app.post("/api/v5/account/recovery-codes", auth, async (req, res) => {
    const u = db
      .prepare("SELECT password_hash FROM users WHERE id=?")
      .get(req.user.id);
    if (
      typeof req.body?.password !== "string" ||
      !(await bcrypt.compare(req.body.password, u.password_hash))
    )
      return fail(res, 403, "Enter your current password.");
    const codes = Array.from({ length: 6 }, () =>
      randomBytes(16).toString("hex"),
    );
    db.transaction(() => {
      db.prepare("DELETE FROM recovery_codes WHERE user_id=?").run(req.user.id);
      for (const code of codes)
        db.prepare("INSERT INTO recovery_codes VALUES(?,?,?)").run(
          req.user.id,
          hash(code),
          now(),
        );
    })();
    res.json({
      codes,
      message:
        "Save once offline. Using one code to reset password invalidates all codes and sessions. MFA is not bypassed.",
    });
  });
  const resetAttempts = new Map();
  app.post("/api/v5/account/recover", async (req, res) => {
    const key = req.ip,
      t = Date.now();
    for (const [k, v] of resetAttempts)
      if (v.until < t) resetAttempts.delete(k);
    const attempt = resetAttempts.get(key) || { count: 0, until: t + 60000 };
    if (attempt.count >= 6) return fail(res, 429, "Try again later.");
    resetAttempts.set(key, { ...attempt, count: attempt.count + 1 });
    const { email, code, password } = req.body || {};
    if (
      typeof email !== "string" ||
      typeof code !== "string" ||
      !isPassword(password)
    )
      return fail(res, 400, "Invalid recovery details.");
    const u = db
      .prepare(
        "SELECT u.id FROM users u JOIN recovery_codes r ON r.user_id=u.id WHERE u.email=? AND r.code_hash=?",
      )
      .get(email.trim(), hash(code.trim()));
    if (!u) return fail(res, 400, "Invalid recovery details.");
    const h = await bcrypt.hash(password, 10);
    const result = db.transaction(() => {
      if (
        !db
          .prepare(
            "SELECT 1 FROM recovery_codes WHERE user_id=? AND code_hash=?",
          )
          .get(u.id, hash(code.trim()))
      )
        return false;
      changePassword(u.id, h);
      return true;
    })();
    if (!result) return fail(res, 400, "Invalid recovery details.");
    res.json({ ok: true, sign_in_required: true });
  });
}
