import bcrypt from "bcryptjs";
import fs from "node:fs";
const products = JSON.parse(
  fs.readFileSync(new URL("../../database/products.json", import.meta.url)),
);
export function seedV4(db) {
  if (db.prepare("SELECT COUNT(*) n FROM organizations").get().n) return;
  db.transaction(() => {
    const org = db.prepare(
      "INSERT INTO organizations(id,slug,name,accent,tagline) VALUES(?,?,?,?,?)",
    );
    org.run(1, "medlane", "MedLane", "#087f76", "Find care close to you.");
    org.run(
      2,
      "riverside",
      "Riverside Care",
      "#375f9b",
      "Everyday care, made simple.",
    );
    const id = db.prepare("SELECT MAX(id) n FROM pharmacies").get().n + 1;
    db.prepare(
      "INSERT INTO pharmacies(id,name,district,address,lat,lng,description,active,source_kind) VALUES(?,?,?,?,?,?,?,1,'training')",
    ).run(
      id,
      "Riverside Care Training Store",
      "South Bank",
      "Training location · London, United Kingdom",
      51.5057,
      -0.1157,
      "Fictional white-label demonstration branch. No actual sales or dispensing.",
    );
    db.prepare(
      "INSERT INTO organization_branches(organization_id,pharmacy_id,verification) VALUES(?,?,'training')",
    ).run(1, 1);
    db.prepare(
      "INSERT INTO organization_branches(organization_id,pharmacy_id,verification) VALUES(?,?,'training')",
    ).run(2, id);
    const owner1 = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get("owner@medlane.demo");
    const owner2 = db
      .prepare(
        "INSERT INTO users(email,password_hash,role,pharmacy_id) VALUES(?,?,?,?)",
      )
      .run(
        "riverside@medlane.demo",
        bcrypt.hashSync("MedLaneDemo!2026", 10),
        "owner",
        id,
      ).lastInsertRowid;
    db.prepare("INSERT INTO memberships VALUES(?,?,?,'owner')").run(
      owner1.id,
      1,
      1,
    );
    db.prepare("INSERT INTO memberships VALUES(?,?,?,'owner')").run(
      owner2,
      2,
      id,
    );
    for (let d = 0; d < 7; d++)
      db.prepare("INSERT INTO opening_hours VALUES(?,?,?,?)").run(
        id,
        d,
        540,
        1080,
      );
    const addMeta = db.prepare(
      "INSERT INTO product_metadata(medicine_id,brand,commerce_kind,legal_source,leaflet_url,reviewed_at) VALUES(?,?,?,?,?,?)",
    );
    const addStock = db.prepare("INSERT INTO inventory VALUES(?,?,?,?,?)");
    const stamp = new Date().toISOString();
    for (const [i, m] of products.entries()) {
      let kind = m.prescription ? "prescription" : m.commerce_kind || "review";
      let source = null,
        leaflet = null;
      if (i === 0) {
        kind = "gsl";
        source = "https://www.medicines.org.uk/emc/product/6512/smpc";
        leaflet = "https://www.medicines.org.uk/emc/product/6512/pil";
      }
      addMeta.run(
        i + 1,
        m.brand || m.name.split(/\s+/)[0],
        kind,
        source,
        leaflet,
        source ? "2026-12-24" : null,
      );
      addStock.run(
        id,
        i + 1,
        m.reference_price_pence,
        10 + ((i * 7) % 30),
        stamp,
      );
    }
    const addBatch = db.prepare(
      "INSERT INTO stock_batches(pharmacy_id,medicine_id,batch_code,expiry_date,quantity) VALUES(?,?,?,?,?)",
    );
    for (const pid of [1, id])
      for (let i = 1; i <= Math.min(10, products.length); i++) {
        addBatch.run(
          pid,
          i,
          "TRAIN-" + pid + "-" + i,
          "2027-06-30",
          3 + ((i * 3) % 9),
        );
      }
  })();
}
