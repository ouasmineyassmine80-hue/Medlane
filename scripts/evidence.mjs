import { createDatabase } from "../server/db.js";
import { createApp } from "../server/index.js";
import { once } from "node:events";

const db = createDatabase(":memory:");
const server = createApp(db, "measurement-only-local-secret").listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  console.log("London extract", db.prepare(`WITH src AS (
    SELECT *, EXISTS(SELECT 1 FROM opening_hours WHERE pharmacy_id=p.id) has_hours
    FROM pharmacies p WHERE source_kind='osm')
    SELECT COUNT(*) n, SUM(length(trim(phone))>0) phone, SUM(has_hours) hrs,
    SUM(has_hours AND length(trim(phone))>0) both FROM src`).get());
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  let total = 0;
  for (const q of ["search?q=ibuprofen", "search?q=ibuprofen&catalogOnly=1", "v7/places?radius=2", "v7/sample/42"]) {
    const r = await fetch(base+q);
    if (!r.ok) throw new Error(q+" returned "+r.status);
    const bytes = Buffer.byteLength(await r.text());
    if (q !== "search?q=ibuprofen") total += bytes;
    console.log(q, r.status, bytes, "JSON bytes");
  }
  console.log("Scoped scenario, combined bytes",total);
  console.log("Pack 42",db.prepare("select name from medicines where id=42").get());
  for(const q of ["paracetamol 50 mg","paracetamol 500mg"]) {
    const r=await fetch(base+"search?catalogOnly=1&q="+encodeURIComponent(q));
    const b=await r.json();console.log(q,Array.isArray(b)?b.length:Object.keys(b).map(k=>[k,b[k]?.length]));
  }
} finally {
  server.close();
  db.close();
}
