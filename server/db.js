import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seed } from "./seed.js";
import { bootstrapV5 } from "./modules/v5.js";
import { seedV4 } from "./modules/bootstrap.js";
const here = path.dirname(fileURLToPath(import.meta.url));
export function createDatabase(
  filename = process.env.DB_PATH ||
    path.join(here, "data", "medlane-london-v7.db"),
) {
  if (filename !== ":memory:")
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new Database(filename);
  db.pragma("foreign_keys=ON");
  db.pragma("journal_mode=WAL");
  db.pragma("busy_timeout=5000");
  db.exec(fs.readFileSync(path.join(here, "../database/schema.sql"), "utf8"));
  seed(db);
  seedV4(db);
  bootstrapV5(db);
  return db;
}
export const catalogSQL = `SELECT m.*, i.name ingredient,i.japanese ingredient_japanese,c.name category, pm.brand, COALESCE(pm.commerce_kind,'review') commerce_kind,pm.dmd_code,pm.gtin,pm.manufacturer,pm.leaflet_url,pm.legal_source FROM medicines m JOIN ingredients i ON i.id=m.ingredient_id JOIN categories c ON c.id=m.category_id LEFT JOIN product_metadata pm ON pm.medicine_id=m.id`;
export function distance(lat, lng, pLat, pLng) {
  const r = Math.PI / 180,
    a =
      Math.sin(((pLat - lat) * r) / 2) ** 2 +
      Math.cos(lat * r) *
        Math.cos(pLat * r) *
        Math.sin(((pLng - lng) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
// Use the IANA London time zone: GMT in winter, BST in summer.
const londonClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function londonTime(now = new Date()) {
  const parts = Object.fromEntries(
    londonClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return {
    day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
      parts.weekday,
    ),
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}
export const isOpen = (hours, now = new Date()) => {
  const { day, minute } = londonTime(now);
  return hours.some(
    (h) => h.weekday === day && minute >= h.opens && minute < h.closes,
  );
};
export const equivalents = (a, b) =>
  a.id !== b.id &&
  ![a.commerce_kind, b.commerce_kind].includes("care") &&
  a.route !== "Not applicable" &&
  b.route !== "Not applicable" &&
  ["ingredient_id", "strength", "form", "route", "release_type"].every(
    (k) => a[k] === b[k],
  );
