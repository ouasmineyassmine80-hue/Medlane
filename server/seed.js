import bcrypt from "bcryptjs";
import fs from "node:fs";
const products = JSON.parse(
  fs.readFileSync(new URL("../database/products.json", import.meta.url)),
);
const mapped = JSON.parse(
  fs.readFileSync(new URL("../database/pharmacies.json", import.meta.url)),
);
export const districts = [
  ["Trafalgar Square", 51.5074, -0.1278],
  ["Covent Garden", 51.5119, -0.1233],
  ["Soho", 51.5136, -0.1365],
  ["Westminster", 51.4995, -0.1357],
  ["Mayfair", 51.5114, -0.1474],
  ["Marylebone", 51.5202, -0.1552],
  ["Paddington", 51.5154, -0.1755],
  ["Kensington", 51.501, -0.1916],
  ["Chelsea", 51.4876, -0.1687],
  ["Notting Hill", 51.509, -0.196],
  ["Camden Town", 51.5414, -0.1433],
  ["King's Cross", 51.5309, -0.1233],
  ["Bloomsbury", 51.5212, -0.1217],
  ["Clerkenwell", 51.5238, -0.1057],
  ["Shoreditch", 51.5251, -0.078],
  ["London Bridge", 51.5054, -0.086],
  ["South Bank", 51.5057, -0.1157],
  ["Waterloo", 51.5033, -0.1147],
];

// Convert only simple OSM weekday schedules. Complex/holiday conditions are displayed verbatim,
// never interpreted as closed when unknown.
export function parseHours(s) {
  if (!s) return [];
  if (s === "24/7")
    return Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      opens: 0,
      closes: 1440,
    }));
  const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  let results = [];
  for (const part of s.split(";")) {
    const m = part
      .trim()
      .match(
        /^([SMTWF][a-z](?:-[SMTWF][a-z])?(?:,[SMTWF][a-z](?:-[SMTWF][a-z])?)*) (\d{2}):(\d{2})-(\d{2}):(\d{2})$/,
      );
    if (!m) return [];
    const opens = +m[2] * 60 + +m[3],
      closes = +m[4] * 60 + +m[5];
    if (opens < 0 || opens >= 1440 || closes > 1440 || closes <= opens)
      return [];
    for (const interval of m[1].split(",")) {
      const [a, b = a] = interval.split("-");
      const start = weekdays.indexOf(a),
        end = weekdays.indexOf(b);
      if (start < 0 || end < 0) return [];
      for (let day = start; ; day = (day + 1) % 7) {
        if (results.some((h) => h.weekday === day)) return [];
        results.push({ weekday: day, opens, closes });
        if (day === end) break;
      }
    }
  }
  return results;
}
export function seed(db) {
  if (db.prepare("SELECT COUNT(*) n FROM pharmacies").get().n) return;
  db.transaction(() => {
    const jp = {
      Paracetamol: "アセトアミノフェン",
      Loratadine: "ロラタジン",
      Cetirizine: "セチリジン",
      Ibuprofen: "イブプロフェン",
    };
    for (const [i, m] of products.entries()) {
      db.prepare("INSERT OR IGNORE INTO categories(name) VALUES(?)").run(
        m.category,
      );
      db.prepare(
        "INSERT OR IGNORE INTO ingredients(name,japanese) VALUES(?,?)",
      ).run(m.ingredient, jp[m.ingredient] || "");
      const cid = db
        .prepare("SELECT id FROM categories WHERE name=?")
        .get(m.category).id;
      const iid = db
        .prepare("SELECT id FROM ingredients WHERE name=?")
        .get(m.ingredient).id;
      db.prepare(
        "INSERT INTO medicines(id,name,japanese,ingredient_id,category_id,strength,form,route,release_type,pack_units,prescription,pack_unit,image_path,image_source_url,product_source_url,reference_price_pence,source_name,source_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        i + 1,
        m.name,
        jp[m.ingredient] || "",
        iid,
        cid,
        m.strength,
        m.form,
        m.route,
        m.release_type,
        m.pack_units,
        m.prescription,
        m.pack_unit,
        m.image_path,
        m.image_source_url,
        m.product_source_url,
        m.reference_price_pence,
        m.source_name,
        m.source_date,
      );
    }
    const add = db.prepare(
      "INSERT INTO pharmacies(id,name,district,address,lat,lng,description,active,source_kind,osm_type,osm_id,raw_hours,phone,website) VALUES(?,?,?,?,?,?,?,1,?,?,?,?,?,?)",
    );
    const stock = db.prepare("INSERT INTO inventory VALUES(?,?,?,?,?)");
    const hours = db.prepare("INSERT INTO opening_hours VALUES(?,?,?,?)");
    // Owner exercises are restricted to a clearly identified training location.
    add.run(
      1,
      "MedLane Training Pharmacy",
      "Trafalgar Square",
      "Training location · London, United Kingdom",
      51.5074,
      -0.1278,
      "Fictional owner-training record; not a pharmacy.",
      "training",
      "",
      "",
      "",
      "",
      "",
    );
    for (let day = 0; day < 7; day++) hours.run(1, day, 540, 1080);
    const now = new Date().toISOString();
    for (const [i, m] of products.entries())
      stock.run(1, i + 1, m.reference_price_pence, 12 + ((i * 17) % 35), now);
    for (const [i, p] of mapped.entries()) {
      const id = i + 2;
      add.run(
        id,
        p.name,
        p.district,
        p.address,
        p.lat,
        p.lng,
        "Mapped pharmacy location from OpenStreetMap; listing may be outdated. Inventory and local prices are simulated, not reported by this pharmacy.",
        "osm",
        p.osm_type,
        p.osm_id,
        p.opening_hours,
        p.phone,
        p.website,
      );
      for (const h of parseHours(p.opening_hours))
        hours.run(id, h.weekday, h.opens, h.closes);
      for (const [j, m] of products.entries()) {
        const mid = j + 1;
        if ((id * 11 + mid * 7) % 5 === 0) continue;
        const price = Math.max(
          1,
          Math.round(
            m.reference_price_pence *
              (0.88 + ((id * 13 + mid * 19) % 31) / 100),
          ),
        );
        stock.run(
          id,
          mid,
          price,
          (id + mid) % 8 === 0 ? 0 : 3 + ((id * 17 + mid * 11) % 48),
          now,
        );
      }
    }
    const insert = db.prepare(
      "INSERT INTO users(email,password_hash,role,pharmacy_id) VALUES(?,?,?,?)",
    );
    insert.run(
      "owner@medlane.demo",
      bcrypt.hashSync("MedLaneDemo!2026", 10),
      "owner",
      1,
    );
    insert.run(
      "customer@medlane.demo",
      bcrypt.hashSync("MedLaneDemo!2026", 10),
      "customer",
      null,
    );
  })();
}
