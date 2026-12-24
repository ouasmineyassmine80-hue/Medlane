/**
 * Import operator-supplied, documented catalogue records into the V5 database.
 * Usage: node scripts/import-catalogue.mjs licensed-records.json
 * For new products, copy licensed image files to client/public/products and rebuild first.
 * This CLI never assigns pharmacy stock or makes a product checkout eligible.
 */
import fs from "node:fs";
import path from "node:path";
import { createDatabase } from "../server/db.js";
import { validGtin } from "../client/src/v5/search.js";
const rows = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (!Array.isArray(rows) || !rows.length || rows.length > 5000)
  throw Error("Provide 1–5000 source records.");
const db = createDatabase();
const https = (s) =>
  typeof s === "string" && URL.canParse(s) && new URL(s).protocol === "https:";
try {
  const n = db.transaction(() => {
    let count = 0;
    for (const r of rows) {
      if (
        typeof r.name !== "string" ||
        !r.name.trim() ||
        r.name.length > 240 ||
        !https(r.identifier_source) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.verified_at) ||
        !Number.isFinite(Date.parse(r.verified_at)) ||
        new Date(r.verified_at).toISOString().slice(0, 10) !== r.verified_at
      )
        throw Error(
          "Each product must name the exact pack, identifier source HTTPS URL and verification date.",
        );
      if (r.gtin != null && !validGtin(r.gtin))
        throw Error("Invalid GTIN checksum: " + r.name);
      if (r.dmd_code != null && !/^\d{6,18}$/.test(String(r.dmd_code)))
        throw Error("Invalid dm+d identifier format: " + r.name);
      let m = db.prepare("SELECT id FROM medicines WHERE name=?").get(r.name),
        id = m?.id;
      if (!m) {
        for (const k of [
          "ingredient",
          "category",
          "strength",
          "form",
          "route",
          "release_type",
          "pack_unit",
          "source_name",
        ])
          if (typeof r[k] !== "string" || !r[k].trim())
            throw Error("Missing " + k + " for " + r.name);
        if (
          !Number.isInteger(r.pack_units) ||
          r.pack_units < 1 ||
          !Number.isInteger(r.reference_price_pence) ||
          r.reference_price_pence < 1 ||
          r.reference_price_pence > 1000000 ||
          !https(r.product_source_url) ||
          !https(r.image_source_url) ||
          !/^\/products\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(
            r.image_path,
          ) ||
          !fs.existsSync(path.join("client/public", r.image_path)) ||
          !fs.existsSync(path.join("client/dist", r.image_path))
        )
          throw Error(
            "Missing valid price, provenance or built local licensed packshot for " +
              r.name,
          );
        db.prepare("INSERT OR IGNORE INTO categories(name) VALUES(?)").run(
          r.category,
        );
        db.prepare(
          "INSERT OR IGNORE INTO ingredients(name,japanese) VALUES(?,'')",
        ).run(r.ingredient);
        const cid = db
            .prepare("SELECT id FROM categories WHERE name=?")
            .get(r.category).id,
          iid = db
            .prepare("SELECT id FROM ingredients WHERE name=?")
            .get(r.ingredient).id;
        id = db
          .prepare(
            "INSERT INTO medicines(name,japanese,ingredient_id,category_id,strength,form,route,release_type,pack_units,prescription,pack_unit,image_path,image_source_url,product_source_url,reference_price_pence,source_name,source_date) VALUES(?,'',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .run(
            r.name,
            iid,
            cid,
            r.strength,
            r.form,
            r.route,
            r.release_type,
            r.pack_units,
            r.prescription === 1 ? 1 : 0,
            r.pack_unit,
            r.image_path,
            r.image_source_url,
            r.product_source_url,
            r.reference_price_pence,
            r.source_name,
            r.verified_at,
          ).lastInsertRowid;
        db.prepare(
          "INSERT INTO product_metadata(medicine_id,brand,commerce_kind) VALUES(?,?,'review')",
        ).run(id, r.brand || "");
      }
      db.prepare(
        "UPDATE product_metadata SET manufacturer=COALESCE(?,manufacturer),gtin=COALESCE(?,gtin),dmd_code=COALESCE(?,dmd_code) WHERE medicine_id=?",
      ).run(r.manufacturer || null, r.gtin || null, r.dmd_code || null, id);
      db.prepare(
        "INSERT INTO catalogue_sources VALUES(?,?,?) ON CONFLICT(medicine_id) DO UPDATE SET identifier_source=excluded.identifier_source,verified_at=excluded.verified_at",
      ).run(id, r.identifier_source, r.verified_at);
      count++;
    }
    return count;
  })();
  console.log(
    "Imported " +
      n +
      " records; new products are review-only, stock unchanged.",
  );
  console.log("Foreign-key violations:", db.pragma("foreign_key_check"));
} finally {
  db.close();
}
