// Shared deterministic search ranking (client suggestions + server search).
// Exact terms win over fuzzy matches; never use this to infer clinical equivalence.
export const normalize = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const synonyms = {
  acetaminophen: "paracetamol",
  antihistamine: "allergy",

  moisturizer: "moisturising",
  moisturiser: "moisturising",
  hayfever: "hay fever",
};
function editDistance(a, b) {
  const p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = p[0];
    p[0] = i;
    for (let j = 1; j <= b.length; j++) {
      let old = p[j];
      p[j] = Math.min(
        p[j] + 1,
        p[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = old;
    }
  }
  return p[b.length];
}
export function sku(id) {
  return "MLSKU-" + String(id).padStart(6, "0");
}
export function rankProducts(catalog, q) {
  const original = String(q ?? "").trim(),
    norm = normalize(original);
  if (!norm) return catalog.slice();
  if (/^MLSKU-\d+$/i.test(original)) {
    const id = Number(original.split("-")[1]);
    return catalog.filter((m) => m.id === id);
  }
  if (/^\d{8,14}$/.test(original))
    return catalog.filter(
      (m) => m.gtin === original || m.dmd_code === original,
    );
  // Never allow partial matching or edit distance to change a strength.
  // A concentration must match its denominator and a pack count is not a dose.
  const units =
    /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(mcg|mg|g|%|µg|μg|micrograms?|milligrams?)(?:\s*\/\s*(?:(\d+(?:[.,]\d+)?)?\s*(ml)|spray))?(?=$|[\s,)-])/giu;
  function doseKey(text) {
    return text
      .toLowerCase()
      .replace(/\s/g, "")
      .replace("milligrams", "mg")
      .replace("milligram", "mg")
      .replace(/micrograms?|µg|μg/gu, "mcg")
      .replace(",", ".");
  }
  const strengths = Array.from(original.matchAll(units), (m) => doseKey(m[0]));
  const rest = normalize(original.replace(units, " "));
  const tokens = rest
    .split(" ")
    .flatMap((t) => (Object.hasOwn(synonyms, t) ? synonyms[t] : t).split(" "))
    .filter(Boolean);
  const ranked = [];
  for (const m of catalog) {
    if (strengths.some((s) => doseKey(m.strength || "") !== s)) continue;
    const name = normalize(m.name),
      ing = normalize(m.ingredient),
      brand = normalize(m.brand),
      other = normalize(
        [
          m.strength,
          m.category,
          m.form,
          m.japanese,
          m.ingredient_japanese,
        ].join(" "),
      );
    const words = (name + " " + ing + " " + brand + " " + other)
      .split(" ")
      .filter(Boolean);
    let score = 0,
      ok = true;
    for (const t of tokens) {
      if (/^\d+$/.test(t)) {
        if (!words.includes(t) && String(m.pack_units) !== t) {
          ok = false;
          break;
        }
        score += 7;
        continue;
      }
      if (name === t || name.startsWith(t + " ")) score += 14;
      else if (name.includes(t)) score += 11;
      else if (ing.includes(t)) score += 10;
      else if (brand.includes(t)) score += 9;
      else if (other.includes(t)) score += 6;
      else if (
        t.length >= 5 &&
        /^[a-z]+$/.test(t) &&
        words.some(
          (w) =>
            /^[a-z]+$/.test(w) &&
            Math.abs(w.length - t.length) <= 1 &&
            editDistance(t, w) <= 1,
        )
      )
        score += 2;
      else {
        ok = false;
        break;
      }
    }
    if (ok) ranked.push([m, score + (name === norm ? 60 : 0)]);
  }
  // If there are exact/prefix matches, omit broad low-score typo suggestions.
  const exact = ranked.filter(([, s]) => s >= tokens.length * 6);
  return (exact.length ? exact : ranked)
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
    .map((x) => x[0]);
}
export function validGtin(s) {
  return (
    /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(String(s)) &&
    [...String(s)]
      .reverse()
      .reduce((n, v, i) => n + Number(v) * (i % 2 === 0 ? 1 : 3), 0) %
      10 ===
      0
  );
}
