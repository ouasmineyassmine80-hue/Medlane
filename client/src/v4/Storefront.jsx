import React, { useState, useMemo } from "react";
import { rankProducts, sku } from "../v5/search";
import {
  Pill,
  Flower2,
  Droplets,
  Thermometer,
  Bandage,
  Eye,
  Bot,
  ChevronDown,
  LocateFixed,
  Search,
  ArrowRight,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  ChevronRight,
  Package,
  Clock,
  Heart,
  SlidersHorizontal,
  X,
  Store,
  Check,
  ScanBarcode,
  Bell,
  CalendarDays,
  Compass,
} from "lucide-react";
export const money = (n) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
    Number(n) / 100,
  );
export const eligible = (m) => ["care", "gsl"].includes(m.commerce_kind);
export const label = (m) =>
  m.commerce_kind === "care"
    ? "Everyday care"
    : m.commerce_kind === "gsl"
      ? "Medicine"
      : m.prescription
        ? "Prescription only"
        : "Pharmacist review";
export const photo = (m, cls = "") => (
  <img
    className={"v4-photo " + cls}
    src={m.image_path}
    alt={m.name + " retail packshot"}
    loading="lazy"
  />
);
function Product({ m, offer, onDetail, add, onFind }) {
  return (
    <article className="v4-product">
      <button className="v4-product-photo" onClick={() => onDetail(m)}>
        {photo(m)}
      </button>
      <div className="v4-product-info">
        <span className="v4-label">{m.category}</span>
        <button className="v4-title" onClick={() => onDetail(m)}>
          {m.name}
        </button>
        <p>
          {m.commerce_kind === "care"
            ? m.pack_units + " " + m.pack_unit
            : m.ingredient + " · " + m.strength}
        </p>
        <div className="v4-product-bottom">
          <div>
            <strong>{money(m.reference_price_pence)}</strong>
            <small>Reference price</small>
          </div>
          {offer && eligible(m) ? (
            <button
              className="v4-add"
              aria-label={"Add " + m.name + " to basket"}
              onClick={() => (m.commerce_kind === "gsl" ? onDetail(m) : add(m))}
            >
              <ShoppingBag size={17} />
              <span>Add</span>
            </button>
          ) : (
            <button className="v4-add secondary" onClick={() => onFind(m)}>
              <MapPin size={16} /> Find
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
export function Storefront({
  origin,
  districts,
  locate,
  geo,
  ask,
  error,
  catalog,
  shop,
  stores,
  slug,
  switchShop,
  home,
  onFind,
  onDetail,
  add,
  nav,
}) {
  const [q, setQ] = useState(""),
    [cat, setCat] = useState("All"),
    [sort, setSort] = useState("recommended"),
    [limit, setLimit] = useState(16),
    [focus, setFocus] = useState(false);
  const offers = useMemo(
    () => new Map((shop?.offers || []).map((x) => [x.medicine_id, x])),
    [shop],
  );
  const ranked = useMemo(
    () =>
      rankProducts(
        catalog.filter(
          (m) =>
            cat === "All" ||
            (cat === "Everyday care" && m.commerce_kind === "care") ||
            cat === m.category,
        ),
        q,
      ).sort((a, b) =>
        sort === "price"
          ? (offers.get(a.id)?.price_pence ?? a.reference_price_pence) -
            (offers.get(b.id)?.price_pence ?? b.reference_price_pence)
          : sort === "name"
            ? a.name.localeCompare(b.name)
            : q
              ? 0
              : Number(offers.has(b.id)) - Number(offers.has(a.id)),
      ),
    [catalog, q, cat, sort, offers],
  );
  const featured = [
    "Aveeno Daily Moisturising Body Lotion",
    "Arm & Hammer Sensitive Care",
    "Simple Kind To Hair",
    "Oral-B Satin Tape",
    "Pears Transparent Soap",
    "Vaseline Pure Petroleum Jelly",
    "Clean & Clear",
    "Palmolive For Men",
  ];
  const featuredItems = featured
    .map((n) => catalog.find((m) => m.name.startsWith(n)))
    .filter(Boolean);
  const [cursor, highlight] = useState(-1);
  const filtered = home && !q && cat === "All" ? featuredItems : ranked;
  const auto = q ? ranked.slice(0, 5) : [];
  const choose = (m) => {
    setFocus(false);
    onDetail(m);
  };

  const categories = [
    "All",
    "Everyday care",
    ...new Set(
      catalog.map((m) => m.category).filter((x) => x !== "Everyday care"),
    ),
  ];
  return (
    <main
      className="v4-store"
      style={{ "--shop-accent": shop?.organization?.accent || "#087f76" }}
    >
      <section className={"cover6 " + (home ? "" : "compact6")}>
        {home && (
          <div className="photo6">
            <img src="/counter.png" alt="" fetchPriority="high" />
          </div>
        )}
        <div className="container intro6">
          <h1>
            {home ? (
              <>
                Find medicine
                <br />
                <i>near you.</i>
              </>
            ) : (
              "Product catalogue"
            )}
          </h1>
          <p>
            {home
              ? "Choose the right pack and find a London pharmacy to call."
              : "Explore packs and compare reference prices."}
          </p>
          <form
            className="v4-search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              if (focus && auto[cursor]) return choose(auto[cursor]);
              setFocus(false);
              setLimit(16);
              document
                .getElementById("v4-products")
                ?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <Search size={25} />
            <input
              aria-label="Search products"
              placeholder="Medicine or ingredient"
              autoComplete="off"
              onKeyDown={(e) => {
                if (e.key === "Escape") setFocus(false);
                if (!auto.length || !["ArrowUp", "ArrowDown"].includes(e.key))
                  return;
                e.preventDefault();
                setFocus(true);
                highlight(
                  (cursor + (e.key === "ArrowDown" ? 1 : -1) + auto.length) %
                    auto.length,
                );
              }}
              value={q}
              onFocus={() => setFocus(true)}
              onChange={(e) => {
                setQ(e.target.value);
                highlight(-1);
                setLimit(16);
                setFocus(true);
              }}
            />
            {q && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQ("");
                  highlight(-1);
                }}
              >
                <X size={18} />
              </button>
            )}
            <label className="loc7">
              <MapPin size={19} />
              <select
                aria-label="Search near"
                value={origin.name}
                onChange={(e) => {
                  if (e.target.value === "gps") geo();
                  else
                    locate(
                      districts.find((d) => d.name === e.target.value) ||
                        origin,
                    );
                }}
              >
                <option value="gps">Use my location</option>
                {!districts.some((d) => d.name === origin.name) && (
                  <option>{origin.name}</option>
                )}
                {districts.map((d) => (
                  <option key={d.name}>{d.name}</option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
            <button className="v4-search-btn">
              Search <ArrowRight size={18} />
            </button>
            {focus && auto.length > 0 && (
              <div className="v4-autocomplete">
                {auto.map((m, i) => (
                  <button
                    className={i === cursor ? "hover6" : ""}
                    type="button"
                    key={m.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(m)}
                  >
                    {photo(m)}
                    <span>
                      <b>{m.name}</b>
                      <small>
                        {m.strength === "—"
                          ? m.category
                          : m.strength + " · " + m.form}{" "}
                        · {label(m)}
                      </small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
            )}
          </form>
          <div className="links6">
            <button onClick={() => nav("directory")}>
              <MapPin size={18} />
              Explore the map
            </button>
            <button onClick={() => nav("barcode")}>
              <ScanBarcode size={20} />
              Scan a barcode
            </button>
          </div>
        </div>
      </section>
      {error && !catalog.length && (
        <div role="alert" className="container error">
          Catalogue unavailable.{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      )}
      {home && !q && (
        <section className="container needs7">
          <h2>Browse by need</h2>
          <div>
            {[
              ["Pain relief", Pill],
              ["Allergy", Flower2],
              ["Skin care", Droplets],
              ["Cold & cough", Thermometer],
              ["First aid", Bandage],
              ["Eye care", Eye],
            ].map(([name, Icon]) => (
              <button
                key={name}
                onClick={() => {
                  setCat(name);
                  setLimit(16);
                  document
                    .getElementById("v4-products")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <span>
                  <Icon size={31} />
                </span>
                {name}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="container v4-products" id="v4-products">
        <div className="v4-section-head">
          <div>
            <h2>
              {home && !q && cat === "All"
                ? "Everyday care"
                : q
                  ? "Search results"
                  : "Browse products"}
            </h2>
            <p>
              {home && !q && cat === "All"
                ? ""
                : filtered.length + " matching products"}
            </p>
          </div>
          {home && (
            <button className="v4-text-button" onClick={() => nav("catalog")}>
              Full catalogue <ArrowRight size={17} />
            </button>
          )}
        </div>
        {!home && (
          <div className="store6">
            <label>
              Collection store{" "}
              <select value={slug} onChange={(e) => switchShop(e.target.value)}>
                {stores.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <small>Test checkout only</small>
          </div>
        )}
        <div className="v4-category-row">
          {categories.slice(0, home ? 10 : 30).map((c) => (
            <button
              key={c}
              className={cat === c ? "picked" : ""}
              onClick={() => {
                setCat(c);
                setLimit(16);
                setFocus(false);
              }}
            >
              {c}
            </button>
          ))}
        </div>
        {(!home || q || cat !== "All") && (
          <div className="v4-sort">
            <span>{ranked.length} products</span>
            <label>
              <SlidersHorizontal size={16} /> Sort{" "}
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recommended">Recommended</option>
                <option value="price">Price: low to high</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
          </div>
        )}
        <div className="v4-product-grid">
          {filtered.slice(0, limit).map((m) => (
            <Product
              key={m.id}
              m={m}
              offer={offers.get(m.id)}
              onDetail={onDetail}
              onFind={onFind}
              add={add}
            />
          ))}
        </div>
        {!filtered.length && (
          <div className="empty">
            No matching products. Try another brand or ingredient.
          </div>
        )}
        {filtered.length > limit && (
          <button
            className="btn v4-more"
            onClick={() => setLimit((n) => n + 16)}
          >
            Show more products
          </button>
        )}
      </section>
      {home && (
        <section className="container actions7">
          <h2>Plan your pharmacy visit</h2>
          <div>
            {[
              [
                ShoppingBag,
                "Compare a basket",
                "See which store covers your whole list.",
                () => nav("planner"),
              ],
              [
                Bot,
                "Ask Pip",
                "Check product uses and precautions.",
                () => ask(),
              ],
              [
                Bell,
                "Stock alerts",
                "Follow a pack at a selected branch.",
                () => nav("alerts"),
              ],
            ].map(([Icon, label, subtitle, action]) => (
              <button onClick={action} key={label}>
                <Icon />
                <span>
                  <b>{label}</b>
                  {subtitle}
                </span>
                <ArrowRight />
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
export function ProductDetail({ ask, m, shop, close, onFind, add }) {
  const offer = shop?.offers?.find((o) => o.medicine_id === m.id);
  return (
    <div className="overlay" onClick={close}>
      <section
        className="modal v4-product-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Product details"
      >
        <button className="modal-x" onClick={close} aria-label="Close">
          <X />
        </button>
        <div className="v4-detail-photo">{photo(m)}</div>
        <div>
          <span className="v4-label">{label(m)}</span>
          <h2>{m.name}</h2>
          <p>
            {m.commerce_kind === "care"
              ? m.category
              : m.ingredient + " · " + m.strength + " · " + m.form}
          </p>
          <p>
            Pack: {m.pack_units} {m.pack_unit}
          </p>
          <div className="v5-id-block">
            <small>Product reference</small>
            <b>{sku(m.id)}</b>
            <small>
              {m.gtin ? "GTIN: " + m.gtin : ""}{" "}
              {m.dmd_code ? "dm+d " + m.dmd_code : ""}
            </small>
          </div>
          <div className="v4-detail-price">
            {money(offer?.price_pence ?? m.reference_price_pence)}
            <small>
              {offer
                ? "Training store price · no real sale"
                : "Sourced retail reference price"}
            </small>
          </div>
          <p className="caution">
            {m.commerce_kind === "care"
              ? "Test checkout only. No payment or collection will take place."
              : m.commerce_kind === "gsl"
                ? "One test pack per order. Read the label and leaflet; no actual medicine is supplied."
                : "Informational listing only. A pharmacist must assess suitability before any supply."}
          </p>
          {m.leaflet_url && (
            <a href={m.leaflet_url} target="_blank" rel="noreferrer">
              Read patient leaflet ↗
            </a>
          )}
          <button className="ask7" onClick={() => ask(m)}>
            <Bot size={20} /> Ask Pip about uses and precautions
          </button>
          <div className="v4-detail-actions">
            {offer && eligible(m) && (
              <button
                className="btn"
                onClick={() => {
                  add(m);
                  close();
                }}
              >
                <ShoppingBag size={18} /> Add to basket
              </button>
            )}
            <button
              className="btn secondary"
              onClick={() => {
                close();
                onFind(m);
              }}
            >
              <MapPin size={18} /> Find nearby
            </button>
          </div>
          <a
            className="photo-source"
            href={m.product_source_url}
            target="_blank"
            rel="noreferrer"
          >
            Product photo and price source ↗
          </a>
        </div>
      </section>
    </div>
  );
}
