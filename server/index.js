import { registerRoutes } from "./modules/routes.js";
import express from "express";
import fs from "node:fs";
import { security } from "./modules/security.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createDatabase,
  catalogSQL,
  distance,
  isOpen,
  londonTime,
  equivalents,
} from "./db.js";
import { districts } from "./seed.js";
import { registerV5 } from "./modules/v5.js";
import { rankProducts } from "../client/src/v5/search.js";
import { registerCommerce } from "./modules/commerce.js";
import { registerBusiness } from "./modules/business.js";
const here = path.dirname(fileURLToPath(import.meta.url));
function persistentSecret() {
  if (process.env.JWT_SECRET) {
    if (process.env.JWT_SECRET.length < 32)
      throw Error("JWT_SECRET must have at least 32 characters.");
    return process.env.JWT_SECRET;
  }
  const dir =
    process.env.DB_PATH && process.env.DB_PATH !== ":memory:"
      ? path.dirname(process.env.DB_PATH)
      : path.join(here, "data");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, ".jwt-secret");
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    const value = randomBytes(48).toString("hex");
    try {
      fs.writeFileSync(file, value, { mode: 0o600, flag: "wx" });
      return value;
    } catch {
      return fs.readFileSync(file, "utf8");
    }
  }
}
export function createApp(db = createDatabase(), secret = persistentSecret()) {
  const app = express();
  app.disable("x-powered-by");
  const mfa = security(db, secret);
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 7200000,
  };
  const cookieToken = (req) =>
    String(req.headers.cookie || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("medlane_session="))
      ?.slice(16) || "";
  const identity = (res, u, code = 200) => {
    const token = sign(u);
    res.cookie("medlane_session", token, cookieOpts);
    res.status(code).json({ user: u, token });
  };
  let stripeWebhook;
  app.post(
    "/api/v4/payments/webhook",
    express.raw({ type: "application/json", limit: "128kb" }),
    (req, res) => stripeWebhook(req, res),
  );
  app.use(express.json({ limit: "256kb" }));
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.set("X-Frame-Options", "DENY");
    res.set(
      "Permissions-Policy",
      "geolocation=(self), camera=(self), microphone=()",
    );
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
    next();
  });
  const fail = (res, status, error) => res.status(status).json({ error });
  const users = (id) =>
    db
      .prepare("SELECT id,email,role,pharmacy_id FROM users WHERE id=?")
      .get(id);
  const sign = (u) =>
    jwt.sign(
      {
        sub: String(u.id),
        jti: randomUUID(),
        ver:
          db
            .prepare("SELECT version FROM account_versions WHERE user_id=?")
            .get(u.id)?.version || 0,
      },
      secret,
      {
        expiresIn: "2h",
        algorithm: "HS256",
        issuer: "medlane",
      },
    );
  const auth = (req, res, next) => {
    try {
      const token =
        (req.headers.authorization || "").replace(/^Bearer /, "") ||
        cookieToken(req);
      if (
        !req.headers.authorization &&
        !["GET", "HEAD", "OPTIONS"].includes(req.method)
      ) {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host)
          throw Error("Cross-site request");
      }
      const payload = jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "medlane",
      });
      if (
        db.prepare("SELECT 1 FROM revoked_tokens WHERE jti=?").get(payload.jti)
      )
        throw Error();
      req.user = users(Number(payload.sub));
      if (
        !req.user ||
        (payload.ver || 0) !==
          (db
            .prepare("SELECT version FROM account_versions WHERE user_id=?")
            .get(Number(payload.sub))?.version || 0)
      )
        throw Error();
      req.claims = payload;
      next();
    } catch {
      return fail(res, 401, "Please sign in.");
    }
  };
  const owner = (req, res, next) =>
    req.user.role === "owner" &&
    db
      .prepare(
        "SELECT 1 FROM memberships WHERE user_id=? AND pharmacy_id=? AND role IN ('owner','manager')",
      )
      .get(req.user.id, req.user.pharmacy_id)
      ? next()
      : fail(res, 403, "Pharmacy owner access required.");
  const allM = () => db.prepare(catalogSQL + " ORDER BY name").all();
  const hours = (id) =>
    db
      .prepare(
        "SELECT weekday,opens,closes FROM opening_hours WHERE pharmacy_id=? ORDER BY weekday",
      )
      .all(id);
  const pharmacy = (
    p,
    lat = 51.5074,
    lng = -0.1278,
    scheduleOverride = null,
  ) => {
    const schedule = scheduleOverride ?? hours(p.id);
    const exception = p._exception ?? null;
    return {
      ...p,
      hours: schedule,
      openNow: exception
        ? !exception.is_closed &&
          isOpen([
            {
              weekday: londonTime().day,
              opens: exception.opens,
              closes: exception.closes,
            },
          ])
        : schedule.length
          ? isOpen(schedule)
          : null,
      special_hours: exception,
      distance: Math.round(distance(lat, lng, p.lat, p.lng) * 100) / 100,
    };
  };
  const pharmacies = (lat, lng) => {
    const schedules = new Map();
    for (const h of db
      .prepare(
        "SELECT pharmacy_id,weekday,opens,closes FROM opening_hours ORDER BY weekday",
      )
      .all()) {
      if (!schedules.has(h.pharmacy_id)) schedules.set(h.pharmacy_id, []);
      schedules
        .get(h.pharmacy_id)
        .push({ weekday: h.weekday, opens: h.opens, closes: h.closes });
    }
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const exceptions = new Map(
      db
        .prepare("SELECT * FROM branch_exceptions WHERE date=?")
        .all(date)
        .map((x) => [x.pharmacy_id, x]),
    );
    return db
      .prepare("SELECT * FROM pharmacies WHERE active=1 ORDER BY name")
      .all()
      .map((p) =>
        pharmacy(
          { ...p, _exception: exceptions.get(p.id) || null },
          lat,
          lng,
          schedules.get(p.id) || [],
        ),
      );
  };
  const origin = (req) => {
    const lat = Number(req.query.lat ?? 51.5074),
      lng = Number(req.query.lng ?? -0.1278);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return null;
    return [lat, lng];
  };
  const clean = (s) => (typeof s === "string" ? s.trim() : "");
  const attempts = new Map();
  app.get("/api/health", (_, res) =>
    res.json({
      ok: true,
      version: "7.0",
      dataset:
        "OSM London locations + sourced UK products; simulated stock and pharmacy prices",
      currency: "GBP",
      timezone: "Europe/London",
    }),
  );
  app.get("/api/districts", (_, res) =>
    res.json(districts.map(([name, lat, lng]) => ({ name, lat, lng }))),
  );
  app.get("/api/catalog", (req, res) => res.json(allM()));
  app.get("/api/categories", (_, res) =>
    res.json(db.prepare("SELECT * FROM categories ORDER BY name").all()),
  );
  // Compact list for the V7 map. Descriptions and full branch records load on demand.
  registerRoutes(app, db);
  app.get("/api/v7/places", (req, res) => {
    const o = origin(req);
    if (!o) return fail(res, 400, "Invalid location.");
    const r = Number(req.query.radius || 20000);
    if (!Number.isFinite(r) || r <= 0 || r > 20000)
      return fail(res, 400, "Invalid radius.");
    res.json(
      pharmacies(...o)
        .filter((p) => p.distance <= r)
        .map(
          ({
            id,
            name,
            address,
            district,
            lat,
            lng,
            source_kind,
            phone,
            openNow,
            distance,
            hours,
            special_hours,
          }) => ({
            id,
            name,
            address,
            district,
            lat,
            lng,
            source_kind,
            phone,
            openNow,
            distance,
            hours,
            special_hours,
          }),
        )
        .sort((a, b) => a.distance - b.distance),
    );
  });
  app.get("/api/v7/sample/:id", (req, res) => {
    const id = Number(req.params.id);
    if (
      !Number.isSafeInteger(id) ||
      !db.prepare("select 1 from medicines where id=?").get(id)
    )
      return fail(res, 404, "Unknown pack.");
    const items = db
      .prepare(
        "select pharmacy_id,price_pence,quantity,updated_at from inventory where medicine_id=? and quantity>0",
      )
      .all(id);
    res.json({ simulated: true, medicine_id: id, items });
  });
  app.get("/api/pharmacies", (req, res) => {
    const o = origin(req);
    if (!o) return fail(res, 400, "Invalid location.");
    res.json(pharmacies(...o).sort((a, b) => a.distance - b.distance));
  });
  app.get("/api/pharmacies/:id", (req, res) => {
    const p = db
      .prepare("SELECT * FROM pharmacies WHERE id=? AND active=1")
      .get(req.params.id);
    if (!p) return fail(res, 404, "Pharmacy not found.");
    res.json({
      ...pharmacy({
        ...p,
        _exception:
          db
            .prepare(
              "SELECT * FROM branch_exceptions WHERE pharmacy_id=? AND date=?",
            )
            .get(
              p.id,
              new Intl.DateTimeFormat("en-CA", {
                timeZone: "Europe/London",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date()),
            ) || null,
      }),
      inventory: db
        .prepare("SELECT * FROM inventory WHERE pharmacy_id=?")
        .all(p.id),
    });
  });
  app.get("/api/search", (req, res) => {
    const o = origin(req);
    if (!o) return fail(res, 400, "Invalid location.");
    const q = clean(req.query.q).toLowerCase();
    if (q.length > 100) return fail(res, 400, "Search is too long.");
    const id = Number(req.query.id || 0);
    const all = allM();
    const matches = (
      id ? all.filter((m) => m.id === id) : rankProducts(all, q)
    ).slice(0, 60);
    const catalogOnly = req.query.catalogOnly === "1";
    const ps = catalogOnly
      ? null
      : new Map(pharmacies(...o).map((p) => [p.id, p]));
    const results = matches.map((m) => ({
      medicine: m,
      pharmacies: catalogOnly
        ? []
        : db
            .prepare(
              "SELECT * FROM inventory WHERE medicine_id=? AND quantity>0",
            )
            .all(m.id)
            .filter((i) => ps.has(i.pharmacy_id))
            .map((i) => ({ ...ps.get(i.pharmacy_id), ...i }))
            .sort((a, b) => a.distance - b.distance),
    }));
    const suggestions = all.filter(
      (m) =>
        !matches.some((x) => x.id === m.id) &&
        matches.some((x) => equivalents(x, m)),
    );
    res.json({ results, suggestions });
  });
  app.use(["/api/auth/register", "/api/auth/login"], (req, res, next) => {
    if (req.get("sec-fetch-site") === "cross-site")
      return fail(res, 403, "Please sign in from MedLane.");
    next();
  });
  app.post("/api/auth/register", (req, res) => {
    const email = clean(req.body?.email).toLowerCase(),
      pass = req.body?.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 150 ||
      typeof pass !== "string" ||
      pass.length < 10 ||
      Buffer.byteLength(pass) > 72
    )
      return fail(
        res,
        400,
        "Enter a valid email and a password of 10–72 bytes.",
      );
    if (db.prepare("SELECT 1 FROM users WHERE email=?").get(email))
      return fail(res, 409, "Email already registered.");
    const id = db
      .prepare(
        "INSERT INTO users(email,password_hash,role) VALUES(?,?,'customer')",
      )
      .run(email, bcrypt.hashSync(pass, 10)).lastInsertRowid;
    const user = users(id);
    identity(res, user, 201);
  });
  app.post("/api/auth/login", (req, res) => {
    const key = req.ip;
    const now = Date.now();
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const a = attempts.get(key) || { count: 0, until: now + 60000 };
    if (a.count >= 12) return fail(res, 429, "Try again in one minute.");
    const u = db
      .prepare("SELECT * FROM users WHERE email=?")
      .get(clean(req.body?.email).toLowerCase());
    if (
      !u ||
      typeof req.body?.password !== "string" ||
      !bcrypt.compareSync(req.body.password, u.password_hash)
    ) {
      attempts.set(key, { ...a, count: a.count + 1 });
      return fail(res, 401, "Invalid email or password.");
    }
    if (req.body.staff === true && u.role !== "owner")
      return fail(
        res,
        403,
        "This account has no pharmacy access. Use customer sign in.",
      );
    if (!mfa.check(u.id, req.body?.otp)) {
      attempts.set(key, { ...a, count: a.count + 1 });
      return fail(res, 401, "A current authenticator code is required.");
    }
    attempts.delete(key);
    const user = users(u.id);
    identity(res, user);
  });
  app.get("/api/auth/me", auth, (req, res) => res.json(req.user));
  app.post("/api/auth/logout", auth, (req, res) => {
    db.prepare("DELETE FROM revoked_tokens WHERE expires<?").run(
      Math.floor(Date.now() / 1000),
    );
    db.prepare("INSERT OR IGNORE INTO revoked_tokens VALUES(?,?)").run(
      req.claims.jti,
      req.claims.exp,
    );
    res.clearCookie("medlane_session", { ...cookieOpts, maxAge: undefined });
    res.json({ ok: true });
  });
  app.get("/api/favorites", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT pharmacy_id FROM favorites WHERE user_id=?")
        .all(req.user.id)
        .map((x) => x.pharmacy_id),
    ),
  );
  app.put("/api/favorites/:id", auth, (req, res) => {
    if (
      !db
        .prepare("SELECT 1 FROM pharmacies WHERE id=? AND active=1")
        .get(req.params.id)
    )
      return fail(res, 404, "Pharmacy not found.");
    db.prepare("INSERT OR IGNORE INTO favorites VALUES(?,?)").run(
      req.user.id,
      req.params.id,
    );
    res.json({ ok: true });
  });
  app.delete("/api/favorites/:id", auth, (req, res) => {
    db.prepare("DELETE FROM favorites WHERE user_id=? AND pharmacy_id=?").run(
      req.user.id,
      req.params.id,
    );
    res.json({ ok: true });
  });
  app.get("/api/favorite-notes", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT pharmacy_id,note FROM favorite_notes WHERE user_id=?")
        .all(req.user.id),
    ),
  );
  app.patch("/api/favorites/:id", auth, (req, res) => {
    const note = req.body?.note;
    if (typeof note !== "string" || note.length > 200)
      return fail(res, 400, "Note must be at most 200 characters.");
    if (
      !db
        .prepare("SELECT 1 FROM favorites WHERE user_id=? AND pharmacy_id=?")
        .get(req.user.id, req.params.id)
    )
      return fail(res, 404, "Save this pharmacy first.");
    db.prepare(
      "INSERT INTO favorite_notes VALUES(?,?,?) ON CONFLICT(user_id,pharmacy_id) DO UPDATE SET note=excluded.note",
    ).run(req.user.id, req.params.id, note.trim());
    res.json({ ok: true });
  });
  app.get("/api/watchlist", auth, (req, res) =>
    res.json(
      db
        .prepare(
          `SELECT w.medicine_id,w.target_pence,m.name,m.strength,m.form,m.pack_units,(SELECT MIN(i.price_pence) FROM inventory i JOIN pharmacies p ON p.id=i.pharmacy_id WHERE i.medicine_id=w.medicine_id AND i.quantity>0 AND p.active=1) best_price FROM watchlist w JOIN medicines m ON m.id=w.medicine_id WHERE w.user_id=? ORDER BY m.name`,
        )
        .all(req.user.id),
    ),
  );
  app.put("/api/watchlist/:id", auth, (req, res) => {
    const target = req.body?.target_pence;
    if (!Number.isInteger(target) || target < 1 || target > 1000000)
      return fail(res, 400, "Enter a valid price target.");
    if (!db.prepare("SELECT 1 FROM medicines WHERE id=?").get(req.params.id))
      return fail(res, 404, "Medicine not found.");
    db.prepare(
      "INSERT INTO watchlist VALUES(?,?,?) ON CONFLICT(user_id,medicine_id) DO UPDATE SET target_pence=excluded.target_pence",
    ).run(req.user.id, req.params.id, target);
    res.json({ ok: true });
  });
  app.delete("/api/watchlist/:id", auth, (req, res) => {
    db.prepare("DELETE FROM watchlist WHERE user_id=? AND medicine_id=?").run(
      req.user.id,
      req.params.id,
    );
    res.json({ ok: true });
  });
  app.get("/api/owner/inventory", auth, owner, (req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM inventory WHERE pharmacy_id=?")
        .all(req.user.pharmacy_id),
    ),
  );
  const mutate = db.transaction((uid, pid, mid, price, quantity, remove) => {
    const old = db
      .prepare("SELECT * FROM inventory WHERE pharmacy_id=? AND medicine_id=?")
      .get(pid, mid);
    const stamp = new Date().toISOString();
    if (remove) {
      if (!old) return false;
      db.prepare(
        "DELETE FROM inventory WHERE pharmacy_id=? AND medicine_id=?",
      ).run(pid, mid);
    } else
      db.prepare(
        "INSERT INTO inventory VALUES(?,?,?,?,?) ON CONFLICT(pharmacy_id,medicine_id) DO UPDATE SET price_pence=excluded.price_pence,quantity=excluded.quantity,updated_at=excluded.updated_at",
      ).run(pid, mid, price, quantity, stamp);
    db.prepare(
      "INSERT INTO inventory_audit(pharmacy_id,medicine_id,actor_id,action,old_price,old_quantity,new_price,new_quantity,timestamp) VALUES(?,?,?,?,?,?,?,?,?)",
    ).run(
      pid,
      mid,
      uid,
      remove ? "delete" : old ? "update" : "create",
      old?.price_pence ?? null,
      old?.quantity ?? null,
      remove ? null : price,
      remove ? null : quantity,
      stamp,
    );
    return true;
  });
  app.put("/api/owner/inventory/:id", auth, owner, (req, res) => {
    const mid = Number(req.params.id),
      { price_pence, quantity } = req.body || {};
    if (!db.prepare("SELECT 1 FROM medicines WHERE id=?").get(mid))
      return fail(res, 404, "Medicine not found.");
    if (
      !Number.isInteger(price_pence) ||
      price_pence < 1 ||
      price_pence > 1000000 ||
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      quantity > 100000
    )
      return fail(
        res,
        400,
        "Price must be valid integer pence and quantity must be a valid whole number.",
      );
    mutate(
      req.user.id,
      req.user.pharmacy_id,
      mid,
      price_pence,
      quantity,
      false,
    );
    res.json({ ok: true });
  });
  app.delete("/api/owner/inventory/:id", auth, owner, (req, res) => {
    if (
      !mutate(
        req.user.id,
        req.user.pharmacy_id,
        Number(req.params.id),
        null,
        null,
        true,
      )
    )
      return fail(res, 404, "Listing not found.");
    res.json({ ok: true });
  });
  app.get("/api/owner/profile", auth, owner, (req, res) =>
    res.json(
      pharmacy(
        db
          .prepare("SELECT * FROM pharmacies WHERE id=?")
          .get(req.user.pharmacy_id),
      ),
    ),
  );
  app.put("/api/owner/profile", auth, owner, (req, res) => {
    const { name, address, description } = req.body || {};
    if (
      !clean(name) ||
      !clean(address) ||
      typeof description !== "string" ||
      name.length > 100 ||
      address.length > 200 ||
      description.length > 500
    )
      return fail(res, 400, "Invalid pharmacy details.");
    db.prepare(
      "UPDATE pharmacies SET name=?,address=?,description=? WHERE id=?",
    ).run(
      name.trim(),
      address.trim(),
      description.trim(),
      req.user.pharmacy_id,
    );
    res.json({ ok: true });
  });
  app.put("/api/owner/hours", auth, owner, (req, res) => {
    const h = req.body?.hours;
    if (
      !Array.isArray(h) ||
      h.length > 7 ||
      new Set(h.map((x) => x?.weekday)).size !== h.length ||
      h.some(
        (x) =>
          !x ||
          !Number.isInteger(x.weekday) ||
          x.weekday < 0 ||
          x.weekday > 6 ||
          !Number.isInteger(x.opens) ||
          !Number.isInteger(x.closes) ||
          x.opens < 0 ||
          x.closes > 1440 ||
          x.closes <= x.opens,
      )
    )
      return fail(res, 400, "Invalid opening hours.");
    db.transaction(() => {
      db.prepare("DELETE FROM opening_hours WHERE pharmacy_id=?").run(
        req.user.pharmacy_id,
      );
      for (const x of h)
        db.prepare("INSERT INTO opening_hours VALUES(?,?,?,?)").run(
          req.user.pharmacy_id,
          x.weekday,
          x.opens,
          x.closes,
        );
    })();
    res.json({ ok: true });
  });
  app.get("/api/owner/audit", auth, owner, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT a.*,m.name FROM inventory_audit a JOIN medicines m ON m.id=a.medicine_id WHERE pharmacy_id=? ORDER BY a.id DESC LIMIT 100",
        )
        .all(req.user.pharmacy_id),
    ),
  );
  stripeWebhook = registerCommerce(app, db, auth, owner);
  registerBusiness(app, db, auth, owner);
  registerV5(app, db, auth, owner);
  mfa.mount(app, auth, owner);
  app.use("/api", (_, res) => fail(res, 404, "Endpoint not found."));
  app.use(express.static(path.join(here, "../client/dist")));
  app.get("*", (_, res) =>
    res.sendFile(path.join(here, "../client/dist/index.html")),
  );
  app.use((err, req, res, next) => {
    console.error(err.message);
    fail(
      res,
      err.status === 400 ? 400 : 500,
      err.status === 400 ? "Invalid JSON." : "Unexpected server error.",
    );
  });
  return app;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  const server = app.listen(port, process.env.HOST || "127.0.0.1", () =>
    console.log("MedLane running at http://localhost:" + port),
  );
  const cleanup = setInterval(() => {
    try {
      app.locals.expireReservations?.();
    } catch (e) {
      console.error("Expiry job failed", e.message);
    }
  }, 30000);
  cleanup.unref();
  server.on("close", () => clearInterval(cleanup));
}
