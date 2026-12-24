import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
const now = () => new Date().toISOString(),
  hash = (s) => createHash("sha256").update(s).digest("hex");
const fail = (res, status, message) =>
  res.status(status).json({ error: message });
export function registerBusiness(app, db, auth, owner) {
  const branch = (req) => req.user.pharmacy_id;
  const org = (req) =>
    db
      .prepare(
        "SELECT o.*,m.role FROM memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=? AND m.pharmacy_id=?",
      )
      .get(req.user.id, branch(req));
  const manager = (req, res, next) => {
    if (!["owner", "manager"].includes(org(req)?.role))
      return fail(res, 403, "Management permission required.");
    next();
  };
  const proprietor = (req, res, next) => {
    if (org(req)?.role !== "owner")
      return fail(res, 403, "Organization owner permission required.");
    next();
  };
  app.get("/api/v4/owner/summary", auth, owner, (req, res) => {
    const pid = branch(req);
    const inv = db
      .prepare(
        "SELECT COUNT(*) products,COALESCE(SUM(quantity),0) units,COALESCE(SUM(CASE WHEN quantity<=5 THEN 1 ELSE 0 END),0) low_stock FROM inventory WHERE pharmacy_id=?",
      )
      .get(pid);
    const orders = db
      .prepare(
        "SELECT COUNT(*) orders,COALESCE(SUM(CASE WHEN status IN('requested','paid','ready') THEN 1 ELSE 0 END),0) pending,COALESCE(SUM(CASE WHEN payment_status='test_paid' THEN total_pence ELSE 0 END),0) sandbox_value FROM collection_orders WHERE pharmacy_id=?",
      )
      .get(pid);
    const batches = db
      .prepare(
        "SELECT COUNT(*) n FROM stock_batches WHERE pharmacy_id=? AND expiry_date<=date('now','+90 day')",
      )
      .get(pid).n;
    const activity = db
      .prepare(
        "SELECT date(created_at) day,COUNT(*) total FROM collection_orders WHERE pharmacy_id=? AND date(created_at)>=date('now','-6 day') GROUP BY date(created_at)",
      )
      .all(pid);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - 6 + i);
      const day = d.toISOString().slice(0, 10);
      return { day, total: activity.find((x) => x.day === day)?.total || 0 };
    });
    res.json({
      ...inv,
      ...orders,
      expiring_batches: batches,
      days,
      organization: org(req),
      pharmacy: db
        .prepare("SELECT id,name,address FROM pharmacies WHERE id=?")
        .get(pid),
      last_sync:
        db
          .prepare(
            "SELECT * FROM inventory_sync_runs WHERE pharmacy_id=? ORDER BY id DESC LIMIT 1",
          )
          .get(pid) || null,
      mode: "sandbox",
    });
  });
  app.get("/api/v4/owner/branding", auth, owner, (req, res) =>
    res.json(org(req) || null),
  );
  app.put("/api/v4/owner/branding", auth, owner, proprietor, (req, res) => {
    const { name, accent, tagline } = req.body || {};
    if (
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.length > 60 ||
      !/^#[0-9a-fA-F]{6}$/.test(accent || "") ||
      typeof tagline !== "string" ||
      tagline.length > 100
    )
      return fail(
        res,
        400,
        "Invalid name, six-digit accent colour, or tagline.",
      );
    db.prepare(
      "UPDATE organizations SET name=?,accent=?,tagline=? WHERE id=?",
    ).run(name.trim(), accent, tagline.trim(), org(req).id);
    res.json(org(req));
  });
  app.get("/api/v4/owner/batches", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT b.*,m.name FROM stock_batches b JOIN medicines m ON m.id=b.medicine_id WHERE pharmacy_id=? ORDER BY expiry_date",
        )
        .all(branch(req)),
    ),
  );
  app.put("/api/v4/owner/batches", auth, owner, manager, (req, res) => {
    const b = req.body || {};
    if (
      !Number.isInteger(b.medicine_id) ||
      !db.prepare("SELECT 1 FROM medicines WHERE id=?").get(b.medicine_id) ||
      typeof b.batch_code !== "string" ||
      !b.batch_code.trim() ||
      b.batch_code.length > 50 ||
      typeof b.expiry_date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(b.expiry_date) ||
      !Number.isFinite(Date.parse(b.expiry_date)) ||
      new Date(b.expiry_date).toISOString().slice(0, 10) !== b.expiry_date ||
      !Number.isInteger(b.quantity) ||
      b.quantity < 0 ||
      b.quantity > 100000
    )
      return fail(res, 400, "Invalid batch details.");
    db.prepare(
      "INSERT INTO stock_batches(pharmacy_id,medicine_id,batch_code,expiry_date,quantity) VALUES(?,?,?,?,?) ON CONFLICT(pharmacy_id,medicine_id,batch_code) DO UPDATE SET expiry_date=excluded.expiry_date,quantity=excluded.quantity",
    ).run(
      branch(req),
      b.medicine_id,
      b.batch_code.trim(),
      b.expiry_date,
      b.quantity,
    );
    res.json({ ok: true });
  });
  app.delete("/api/v4/owner/batches/:id", auth, owner, manager, (req, res) => {
    const r = db
      .prepare("DELETE FROM stock_batches WHERE id=? AND pharmacy_id=?")
      .run(req.params.id, branch(req));
    if (!r.changes) return fail(res, 404, "Batch not found.");
    res.json({ ok: true });
  });
  app.get("/api/v4/owner/exceptions", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT * FROM branch_exceptions WHERE pharmacy_id=? ORDER BY date",
        )
        .all(branch(req)),
    ),
  );
  app.put("/api/v4/owner/exceptions", auth, owner, manager, (req, res) => {
    const x = req.body || {};
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(x.date || "") ||
      !Number.isFinite(Date.parse(x.date)) ||
      new Date(x.date).toISOString().slice(0, 10) !== x.date ||
      typeof x.label !== "string" ||
      !x.label.trim() ||
      x.label.length > 60 ||
      typeof x.is_closed !== "boolean" ||
      (!x.is_closed &&
        (!Number.isInteger(x.opens) ||
          !Number.isInteger(x.closes) ||
          x.opens < 0 ||
          x.closes > 1440 ||
          x.opens >= x.closes))
    )
      return fail(res, 400, "Invalid holiday schedule.");
    db.prepare(
      "INSERT INTO branch_exceptions VALUES(?,?,?,?,?,?) ON CONFLICT(pharmacy_id,date) DO UPDATE SET label=excluded.label,is_closed=excluded.is_closed,opens=excluded.opens,closes=excluded.closes",
    ).run(
      branch(req),
      x.date,
      x.label.trim(),
      x.is_closed ? 1 : 0,
      x.is_closed ? null : x.opens,
      x.is_closed ? null : x.closes,
    );
    res.json({ ok: true });
  });
  const sync = db.transaction((pid, rows, actor, source) => {
    if (!Array.isArray(rows) || !rows.length || rows.length > 500)
      throw Error("Provide 1–500 rows.");
    const ids = new Set();
    const date = now();
    for (const r of rows) {
      if (
        !Number.isInteger(r.medicine_id) ||
        ids.has(r.medicine_id) ||
        !db.prepare("SELECT 1 FROM medicines WHERE id=?").get(r.medicine_id) ||
        !Number.isInteger(r.price_pence) ||
        r.price_pence < 1 ||
        r.price_pence > 1000000 ||
        !Number.isInteger(r.quantity) ||
        r.quantity < 0 ||
        r.quantity > 100000
      )
        throw Error(
          "Every row requires a distinct valid product ID, integer price in pence and available quantity.",
        );
      ids.add(r.medicine_id);
      const old = db
        .prepare(
          "SELECT * FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
        )
        .get(pid, r.medicine_id);
      db.prepare(
        "INSERT INTO inventory VALUES(?,?,?,?,?) ON CONFLICT(pharmacy_id,medicine_id) DO UPDATE SET price_pence=excluded.price_pence,quantity=excluded.quantity,updated_at=excluded.updated_at",
      ).run(pid, r.medicine_id, r.price_pence, r.quantity, date);
      if (actor)
        db.prepare(
          "INSERT INTO inventory_audit(pharmacy_id,medicine_id,actor_id,action,old_price,old_quantity,new_price,new_quantity,timestamp) VALUES(?,?,?,?,?,?,?,?,?)",
        ).run(
          pid,
          r.medicine_id,
          actor,
          old ? "update" : "create",
          old?.price_pence ?? null,
          old?.quantity ?? null,
          r.price_pence,
          r.quantity,
          date,
        );
    }
    db.prepare(
      "INSERT INTO inventory_sync_runs(pharmacy_id,source,rows_count,status,timestamp) VALUES(?,?,?,'success',?)",
    ).run(pid, source, rows.length, date);
    return { ok: true, rows: rows.length, timestamp: date };
  });
  app.post("/api/v4/owner/import", auth, owner, manager, (req, res) => {
    try {
      res.json(sync(branch(req), req.body?.rows, req.user.id, "bulk-import"));
    } catch (e) {
      fail(res, 400, e.message);
    }
  });
  app.get("/api/v4/owner/sync", auth, owner, (req, res) =>
    res.json({
      configured: !!db
        .prepare("SELECT 1 FROM inventory_sync_keys WHERE pharmacy_id=?")
        .get(branch(req)),
      runs: db
        .prepare(
          "SELECT * FROM inventory_sync_runs WHERE pharmacy_id=? ORDER BY id DESC LIMIT 40",
        )
        .all(branch(req)),
    }),
  );
  app.post("/api/v4/owner/sync-key", auth, owner, proprietor, (req, res) => {
    const key = "mlsync_" + randomBytes(32).toString("hex");
    db.prepare(
      "INSERT INTO inventory_sync_keys VALUES(?,?,?) ON CONFLICT(pharmacy_id) DO UPDATE SET key_hash=excluded.key_hash,created_at=excluded.created_at",
    ).run(branch(req), hash(key), now());
    res.json({ key, message: "Copy this key now; only its hash is stored." });
  });
  app.delete("/api/v4/owner/sync-key", auth, owner, proprietor, (req, res) => {
    db.prepare("DELETE FROM inventory_sync_keys WHERE pharmacy_id=?").run(
      branch(req),
    );
    res.json({ ok: true });
  });
  app.post("/api/v4/inventory/sync", (req, res) => {
    const key = req.headers["x-medlane-sync-key"];
    if (
      typeof key !== "string" ||
      !key.startsWith("mlsync_") ||
      key.length !== 71
    )
      return fail(res, 401, "Invalid integration key.");
    const record = db
      .prepare("SELECT pharmacy_id FROM inventory_sync_keys WHERE key_hash=?")
      .get(hash(key));
    if (!record) return fail(res, 401, "Invalid integration key.");
    try {
      const actor = db
        .prepare(
          "SELECT user_id FROM memberships WHERE pharmacy_id=? AND role='owner' LIMIT 1",
        )
        .get(record.pharmacy_id)?.user_id;
      res.json(sync(record.pharmacy_id, req.body?.rows, actor, "external-api"));
    } catch (e) {
      fail(res, 400, e.message);
    }
  });
  app.post("/api/v4/pharmacies/:id/claim", auth, (req, res) => {
    const p = db
      .prepare("SELECT id,source_kind FROM pharmacies WHERE id=?")
      .get(req.params.id);
    const { registration_code, contact_email } = req.body || {};
    if (!p || p.source_kind !== "osm")
      return fail(res, 404, "Mapped pharmacy not found.");
    if (
      !/^\d{7}$/.test(registration_code || "") ||
      typeof contact_email !== "string" ||
      contact_email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email)
    )
      return fail(res, 400, "Provide a registration number and contact email.");
    try {
      db.prepare(
        "INSERT INTO pharmacy_claims(pharmacy_id,user_id,registration_code,contact_email) VALUES(?,?,?,?)",
      ).run(p.id, req.user.id, registration_code, contact_email);
      res
        .status(201)
        .json({
          state: "pending",
          message:
            "Request recorded locally; no registration or partnership has been verified.",
        });
    } catch {
      fail(res, 409, "A claim is already recorded for this branch.");
    }
  });
  app.get("/api/v4/owner/team", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT u.id,u.email,m.role,m.pharmacy_id FROM memberships m JOIN users u ON u.id=m.user_id WHERE organization_id=?",
        )
        .all(org(req)?.id || -1),
    ),
  );
  app.post("/api/v4/owner/team", auth, owner, proprietor, async (req, res) => {
    const email = String(req.body?.email || "")
        .trim()
        .toLowerCase(),
      password = req.body?.password;
    if (
      email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 12 ||
      Buffer.byteLength(password) > 72
    )
      return fail(
        res,
        400,
        "Use a valid new email and password of at least 12 characters (max 72 bytes).",
      );
    const hash = await bcrypt.hash(password, 10);
    try {
      const u = db.transaction(() => {
        const id = db
          .prepare(
            "INSERT INTO users(email,password_hash,role,pharmacy_id) VALUES(?,?,'owner',?)",
          )
          .run(email, hash, branch(req)).lastInsertRowid;
        db.prepare("INSERT INTO memberships VALUES(?,?,?,'manager')").run(
          id,
          org(req).id,
          branch(req),
        );
        return { id, email, role: "manager" };
      })();
      res.status(201).json(u);
    } catch {
      fail(
        res,
        409,
        "This account already exists or cannot be provisioned. Existing accounts are never promoted automatically.",
      );
    }
  });
  app.delete("/api/v4/owner/team/:id", auth, owner, proprietor, (req, res) => {
    const r = db
      .prepare(
        "DELETE FROM memberships WHERE user_id=? AND organization_id=? AND pharmacy_id=? AND role='manager'",
      )
      .run(req.params.id, org(req).id, branch(req));
    if (!r.changes) return fail(res, 404, "Manager membership not found.");
    res.json({ ok: true });
  });
}
