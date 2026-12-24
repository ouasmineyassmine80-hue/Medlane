import { Guide, Footer } from "./v7/Guide";
import { Bot, List, Phone } from "lucide-react";
import { clock, boundList } from "./v7/visit";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  MapPin,
  Crosshair,
  ChevronDown,
  ArrowUpRight,
  Clock,
  Heart,
  Store,
  Plus,
  Minus,
  Package,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  SlidersHorizontal,
  Check,
  AlertCircle,
  Pill,
  ArrowRight,
  Navigation,
  LayoutDashboard,
  History,
  Settings,
  RefreshCw,
  Map,
  ChevronRight,
  ShoppingBag,
  BarChart3,
  KeyRound,
  CalendarDays,
  Palette,
  Users,
  Bell,
  ScanBarcode,
  UserCircle,
  Truck,
  Compass,
} from "lucide-react";
import { LondonMap as MapPane } from "./v6/LondonMap";
import { Access as Auth } from "./v6/Access";
import "leaflet/dist/leaflet.css";
import "./style.css";
import "./v4.css";
import "./v5.css";
import "./v6/medlane.css";
import "./v7/design.css";
import { ToolsPage, OwnerTools, newOwnerTitles, Recovery } from "./v5/Tools";
import { rankProducts } from "./v5/search";
import { Storefront, ProductDetail } from "./v4/Storefront";
import { Checkout, Orders } from "./v4/Commerce";
import { BusinessPanel, titles } from "./v4/Business";
// Prices are stored and transported as integer pence; forms use pounds.
const gbpFormatter = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});
const GBP = (pence) => gbpFormatter.format(Number(pence) / 100);
const poundInput = (pence) =>
  pence == null ? "" : (Number(pence) / 100).toFixed(2);
function toPence(value) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value).trim())) {
    throw Error("Enter a price in pounds with up to two decimal places.");
  }
  const [whole, fraction = ""] = String(value).trim().split(".");
  const pence = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(pence) || pence < 1 || pence > 1000000)
    throw Error("Price must be between £0.01 and £10,000.");
  return pence;
}
const time = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const today = () =>
  days.indexOf(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      weekday: "short",
    }).format(new Date()),
  );
const hours = (p) => {
  if (p.special_hours)
    return p.special_hours.is_closed
      ? "Closed · " + p.special_hours.label
      : time(p.special_hours.opens) +
          " – " +
          time(p.special_hours.closes) +
          " · " +
          p.special_hours.label;
  const h = p.hours?.find((h) => h.weekday === today());
  return h
    ? time(h.opens) + " – " + time(h.closes)
    : p.hours?.length
      ? "Closed today"
      : p.raw_hours || "Hours unrecorded";
};
const defaultOrigin = { name: "Trafalgar Square", lat: 51.5074, lng: -0.1278 };
const age = (s) => {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(s)) / 60000));
  return m < 1
    ? "just now"
    : m < 60
      ? m + " min ago"
      : m < 1440
        ? Math.floor(m / 60) + " h ago"
        : Math.floor(m / 1440) + " d ago";
};
async function api(path, options = {}, token = "") {
  const r = await fetch("/api" + path, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...options.headers,
    },
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Request failed");
  return d;
}
function ProductPhoto({ med, className = "" }) {
  return (
    <img
      className={"product-photo " + className}
      src={med.image_path}
      alt={med.name + " packaging"}
      loading="lazy"
    />
  );
}
const pack = (m) => m.pack_units + " " + (m.pack_unit || "units");
function CatalogGrid({ catalog, selectMed, compact = false }) {
  const [term, setTerm] = useState(""),
    [cat, setCat] = useState("All");
  const categories = ["All", ...new Set(catalog.map((m) => m.category))];
  const filtered = catalog.filter(
    (m) =>
      (cat === "All" || m.category === cat) &&
      [m.name, m.ingredient, m.strength]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()),
  );
  const featured = [
    "Panadol Advance",
    "Nurofen Pain Relief 200mg Tablets",
    "Treathay",
    "Canesten",
  ];
  const shown = compact
    ? featured
        .map((x) => catalog.find((m) => m.name.startsWith(x)))
        .filter(Boolean)
    : filtered;
  return (
    <section
      className={"catalog-section " + (compact ? "compact-catalog" : "")}
    >
      <div className="catalog-heading">
        <div>
          <h2>
            {compact ? "Explore popular medicines" : "Medicine catalogue"}
          </h2>
          <p>Authentic retail packshots · reference prices in GBP</p>
        </div>
        {!compact && <span className="tag">{shown.length} products</span>}
      </div>
      {!compact && (
        <div className="catalog-controls">
          <label className="catalog-search">
            <Search size={20} />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search name or active ingredient"
            />
          </label>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
      <div className="catalog-grid">
        {shown.map((m) => (
          <article className="product-card" key={m.id}>
            <button
              className="product-image-button"
              onClick={() => selectMed(m)}
            >
              <ProductPhoto med={m} />
            </button>
            <div className="product-body">
              <span className="product-category">{m.category}</span>
              <h3>{m.name}</h3>
              <p>
                {m.ingredient} · {m.strength} · {pack(m)}
              </p>
              <div className="product-price">
                <div>
                  <small>Retail reference</small>
                  <b>{GBP(m.reference_price_pence)}</b>
                </div>
                <button className="find-product" onClick={() => selectMed(m)}>
                  Find nearby <ArrowRight size={15} />
                </button>
              </div>
              <a
                className="photo-source"
                href={m.product_source_url}
                target="_blank"
                rel="noreferrer"
              >
                Packshot source ↗
              </a>
            </div>
          </article>
        ))}
      </div>
      {!shown.length && (
        <div className="empty">No products match this search.</div>
      )}
    </section>
  );
}
function mapView(id, setActive) {
  setActive(id);
  document
    .querySelector(".london6")
    ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function App() {
  const view = () =>
    [
      "home",
      "find",
      "catalog",
      "directory",
      "saved",
      "owner",
      "basket",
      "orders",
      "account",
      "alerts",
      "consultations",
      "planner",
      "barcode",
    ].includes(location.hash.slice(1).split("?")[0])
      ? location.hash.slice(1).split("?")[0]
      : "home";
  const [page, showPage] = useState(() =>
    new URLSearchParams(location.search).has("order") ? "orders" : view(),
  );
  function setPage(next) {
    showPage(next);
    if (location.hash !== "#" + next) history.pushState(null, "", "#" + next);
  }
  useEffect(() => {
    const back = () => {
      showPage(view());
      const restored = Number(location.hash.match(/^#find[?]pack=(\d+)/)?.[1]);
      if (restored) setRestore(restored);
      setDetail(null);
      setAuth(null);
      setProduct(null);
      setMobile(false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const [sample, setSample] = useState(false),
    [hasPhone, phoneOnly] = useState(false),
    [openFilter, setOpenFilter] = useState(false);
  const [catalog, setCatalog] = useState([]),
    [districts, setDistricts] = useState([]),
    [origin, setOrigin] = useState(defaultOrigin),
    [query, setQuery] = useState(""),
    [matched, setMatched] = useState([]),
    [selected, setSelected] = useState(null),
    [suggestions, setSuggestions] = useState([]),
    [allPharmacies, setAllPharmacies] = useState([]),
    [active, setActive] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [category, setCategory] = useState("All"),
    [sort, setSort] = useState("distance"),
    [radius, setRadius] = useState(
      () => sessionStorage.getItem("ml-radius") || "2",
    ),
    [resultLimit, setResultLimit] = useState(30),
    [directoryTerm, setDirectoryTerm] = useState(""),
    [pendingFavorite, setPendingFavorite] = useState(null),
    [onlyOpen, setOnlyOpen] = useState(false),
    [focus, setFocus] = useState(false),
    [token, setToken] = useState(""),
    [user, setUser] = useState(null),
    [favs, setFavs] = useState([]),
    [auth, setAuth] = useState(null),
    [detail, setDetail] = useState(null),
    [mobile, setMobile] = useState(false);
  const [pip, setPip] = useState(false),
    [mobileMap, setMobileMap] = useState(false),
    [minutes, setMinutes] = useState(0),
    [tick, refresh] = useState(0),
    [quotes, setQuotes] = useState(null),
    [finderPhone, setFinderPhone] = useState(false),
    [message7, setMessage7] = useState("");
  const [restoreId, setRestore] = useState(() =>
    Number(location.hash.match(/^#find[?]pack=(\d+)/)?.[1]),
  );
  const ask = (item = true) => {
    setProduct(null);
    setPip(item);
  };
  const mobileView = (
    <div className="switch7">
      <button aria-pressed={!mobileMap} onClick={() => setMobileMap(false)}>
        <List size={17} />
        List
      </button>
      <button aria-pressed={mobileMap} onClick={() => setMobileMap(true)}>
        <Map size={17} />
        Map
      </button>
    </div>
  );
  const arrival = (
    <label className="arrival7">
      <Clock size={16} />{" "}
      <select
        aria-label="Open at arrival"
        value={minutes}
        onChange={(e) => setMinutes(Number(e.target.value))}
      >
        <option value={0}>Any arrival</option>
        {[10, 20, 30, 45, 60, 90].map((n) => (
          <option key={n} value={n}>
            Open in {n} min
          </option>
        ))}
      </select>
    </label>
  );
  const choosePin = (id) => {
    setMobileMap(true);
    setActive(id);
    requestAnimationFrame(() => mapView(id, setActive));
  };
  const chooseRow = (id) => {
    setActive(id);
    if (id && !matchMedia("(max-width:1000px)").matches) {
      const a = page === "find" ? points : dirPoints;
      const i = a.findIndex((x) => x.id === id);
      setResultLimit((n) => Math.max(n, i + 1));
      requestAnimationFrame(() =>
        document
          .getElementById("row-" + id)
          ?.scrollIntoView({ block: "nearest" }),
      );
    }
  };
  const seq = useRef(0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) refresh((t) => t + 1);
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setMobileMap(false);
    setPip(false);
    setMinutes(0);
  }, [page]);
  useEffect(() => {
    sessionStorage.setItem("ml-radius", radius);
  }, [radius]);
  useEffect(() => {
    if (page === "find" && selected && !loading && view() === "find")
      history.replaceState(null, "", "#find?pack=" + selected);
  }, [page, selected, loading]);

  const [recovery, setRecovery] = useState(false);
  const [branchList, setBranchList] = useState([]);
  const [locationQuery, setLocationQuery] = useState(""),
    [locationResults, setLocationResults] = useState([]),
    [locationFocus, setLocationFocus] = useState(false);
  const [slug, setSlug] = useState(
      new URLSearchParams(location.search).get("shop") || "medlane",
    ),
    [shop, setShop] = useState(null),
    [stores, setStores] = useState([]),
    [basket, setBasket] = useState({}),
    [product, setProduct] = useState(null);
  const refreshShop = () => {
    api("/v4/shop/" + encodeURIComponent(slug))
      .then((s) => {
        setShop(s);
        setBranchList((old) => [
          ...s.branches,
          ...old.filter((x) => !s.branches.some((y) => y.id === x.id)),
        ]);
      })
      .catch((e) => flash(e.message));
  };
  useEffect(() => {
    if (shop?.organization?.slug !== slug) refreshShop();
  }, [slug]);
  useEffect(() => {
    api("/v4/stores")
      .then((st) => {
        setStores(st);
        return Promise.all(
          st.map((x) => (x.slug === slug ? null : api("/v4/shop/" + x.slug))),
        );
      })
      .then((sh) =>
        setBranchList((old) =>
          [...old, ...sh.filter(Boolean).flatMap((x) => x.branches)].filter(
            (x, i, a) => a.findIndex((y) => y.id === x.id) === i,
          ),
        ),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (locationQuery.length < 2) {
      setLocationResults([]);
      return;
    }
    const t = setTimeout(
      () =>
        api("/v5/locations?q=" + encodeURIComponent(locationQuery))
          .then(setLocationResults)
          .catch(() => setLocationResults([])),
      220,
    );
    return () => clearTimeout(t);
  }, [locationQuery]);

  useEffect(() => {
    sessionStorage.removeItem("medlane-token");
    api("/auth/me")
      .then((u) => {
        setUser(u);
        return api("/favorites");
      })
      .then(setFavs)
      .catch(() => {});
  }, []);
  const switchShop = (next) => {
    if (
      Object.keys(basket).length &&
      !window.confirm("Switching stores clears your basket. Continue?")
    )
      return;
    setBasket({});
    setShop(null);
    setSlug(next);
    const url = new URL(location.href);
    url.searchParams.set("shop", next);
    history.replaceState(null, "", url);
  };
  const addToBag = (m) => {
    const o = shop?.offers?.find((o) => o.medicine_id === m.id);
    if (!o || !["care", "gsl"].includes(m.commerce_kind))
      return flash("This product cannot be checked out.");
    const n = basket[m.id] || 0;
    if (n >= Math.min(o.quantity, m.commerce_kind === "gsl" ? 1 : 5))
      return flash("Maximum available quantity reached.");
    setBasket((b) => ({ ...b, [m.id]: n + 1 }));
    flash("Added to basket");
  };
  const clientApi = (p, o = {}) => api(p, o, token);

  useEffect(() => {
    setResultLimit(30);
    setActive(null);
  }, [
    selected,
    radius,
    sort,
    onlyOpen,
    page,
    origin,
    directoryTerm,
    hasPhone,
    openFilter,
    sample,
    minutes,
    finderPhone,
  ]);
  const params = () =>
    new URLSearchParams({ lat: origin.lat, lng: origin.lng });
  const flash = (s) => {
    setNotice(s);
    setTimeout(() => setNotice(""), 3200);
  };
  const search = async (q = query, id = null, change = true) => {
    const n = ++seq.current;
    setLoading(true);
    setError("");
    setFocus(false);
    if (change) {
      setQuery(q);
      setCategory("All");
    }
    try {
      const p = new URLSearchParams();
      p.set("q", q);
      p.set("catalogOnly", "1");
      if (id) p.set("id", id);
      const r = await api("/search?" + p);
      if (n !== seq.current) return;
      setMatched(r.results);
      setSelected(r.results[0]?.medicine.id ?? null);
      if (!r.results.length && view() === "find")
        history.replaceState(null, "", "#find");
      setSuggestions(r.suggestions);
      setActive(null);
    } catch (e) {
      if (n === seq.current) {
        setError(e.message);
        setMatched([]);
        setSelected(null);
      }
    } finally {
      if (n === seq.current) setLoading(false);
    }
  };
  useEffect(() => {
    Promise.all([api("/catalog"), api("/districts")])
      .then(([c, d]) => {
        setCatalog(c);
        setDistricts(d);
        if (c.length) {
          const initial =
            c.find((m) => m.id === restoreId) ||
            c.find((m) => m.id === 1) ||
            c[0];
          search(initial.name, initial.id);
        }
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);
  useEffect(() => {
    const item = catalog.find((x) => x.id === restoreId);
    if (item && item.id !== selected) search(item.name, item.id);
    if (catalog.length) setRestore(0);
  }, [restoreId]);
  useEffect(() => {
    if (!["directory", "find", "saved"].includes(page)) return;
    let live = true;
    setMessage7("");
    const params7 = params();
    if (page === "find") params7.set("radius", radius);
    api("/v7/places?" + params7)
      .then((data) => {
        if (live) setAllPharmacies(data);
      })
      .catch(() => {
        if (live) {
          setAllPharmacies([]);
          setMessage7("Could not load the map. Please retry.");
        }
      });
    return () => {
      live = false;
    };
  }, [origin, page, radius, tick]);
  useEffect(() => {
    let live = true;
    setQuotes(null);
    if (sample && selected && page === "find")
      api("/v7/sample/" + selected)
        .then((r) => {
          if (live)
            setQuotes({
              id: r.medicine_id,
              byId: new globalThis.Map(r.items.map((x) => [x.pharmacy_id, x])),
            });
        })
        .catch(() => {
          if (live) setMessage7("Sample comparison unavailable. Please retry.");
        });
    return () => {
      live = false;
    };
  }, [sample, selected, page, tick]);
  const med = matched.find((r) => r.medicine.id === selected)?.medicine;
  const when = useMemo(
    () => clock(new Date(Date.now() + minutes * 60000)),
    [minutes, tick],
  );
  const points = useMemo(() => {
    if (!med) return [];
    const raw = sample
      ? quotes?.id === selected
        ? allPharmacies
            .filter((p) => quotes.byId.has(p.id))
            .map((p) => ({ ...p, ...quotes.byId.get(p.id) }))
        : []
      : allPharmacies.filter((p) => p.source_kind === "osm");
    return boundList(raw, {
      phone: finderPhone,
      now: onlyOpen,
      later: !!minutes,
      when,
      limit: Number(radius),
    }).sort((a, b) =>
      sample && sort === "price"
        ? a.price_pence - b.price_pence
        : sample && sort === "stock"
          ? b.quantity - a.quantity
          : a.distance - b.distance,
    );
  }, [
    med,
    allPharmacies,
    quotes,
    selected,
    sample,
    sort,
    radius,
    onlyOpen,
    when,
    finderPhone,
    minutes,
  ]);
  const dirPoints = useMemo(
    () =>
      page === "saved"
        ? allPharmacies.filter((p) => favs.includes(p.id))
        : boundList(allPharmacies, {
            phone: hasPhone,
            now: openFilter,
            later: !!minutes,
            when,
          }).filter(
            (p) =>
              p.source_kind === "osm" &&
              [p.name, p.district, p.address]
                .join(" ")
                .toLowerCase()
                .includes(directoryTerm.toLowerCase()),
          ),
    [
      allPharmacies,
      page,
      favs,
      hasPhone,
      openFilter,
      directoryTerm,
      when,
      minutes,
    ],
  );
  const retry = (
    <div className="error">
      {message7}{" "}
      <button onClick={() => refresh((t) => t + 1)}>Try again</button>
    </div>
  );
  const auto = rankProducts(
    catalog.filter((m) => category === "All" || m.category === category),
    query,
  ).slice(0, 7);
  const selectMed = (m) => {
    setPage("find");
    setMobileMap(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    search(m.name, m.id);
  };
  const selectedCategory = (cat) => {
    setCategory(cat);
    setQuery("");
    setPage("find");
    if (cat === "All") {
      setPage("catalog");
      return;
    } else {
      const first = catalog.find((m) => m.category === cat);
      if (first) search(cat, first.id, false);
    }
  };
  function geo() {
    if (!navigator.geolocation) return flash("Location is not supported.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (
          p.coords.latitude < 51.25 ||
          p.coords.latitude > 51.7 ||
          p.coords.longitude < -0.54 ||
          p.coords.longitude > 0.35
        )
          return flash(
            "Outside London. Select a London district or drop a pin.",
          );
        setOrigin({
          name: "My location",
          lat: p.coords.latitude,
          lng: p.coords.longitude,
        });
        flash("Search origin updated.");
      },
      () => flash("Location unavailable. Choose a London district instead."),
      { timeout: 7000 },
    );
  }
  async function toggleFav(id) {
    if (!user) {
      setPendingFavorite(id);
      setAuth("login");
      return;
    }
    try {
      const exists = favs.includes(id);
      await api(
        "/favorites/" + id,
        { method: exists ? "DELETE" : "PUT" },
        token,
      );
      setFavs((f) => (exists ? f.filter((x) => x !== id) : [...f, id]));
      flash(exists ? "Removed from saved pharmacies" : "Saved pharmacy");
    } catch (e) {
      flash(e.message);
    }
  }
  async function onLogin(d) {
    const session = await api("/auth/me").catch(() => {
      throw Error(
        "Could not keep you signed in. Allow cookies for this site and try again.",
      );
    });
    setUser(session);
    setMobile(false);
    setToken("");

    setAuth(null);
    try {
      if (pendingFavorite && d.user.role === "customer") {
        await api("/favorites/" + pendingFavorite, { method: "PUT" }, d.token);
        setPendingFavorite(null);
      }
      setFavs(await api("/favorites", {}, d.token));
    } catch {
      flash("Signed in. Please retry saving your pharmacy.");
      return;
    }
    if (d.user.role === "owner") nav("owner");
    flash("Signed in successfully");
  }
  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" }, token);
    } catch (e) {
      if (e.message !== "Please sign in.")
        return flash("Unable to sign out. Check the connection and retry.");
    }
    setToken("");
    sessionStorage.removeItem("medlane-token");
    setUser(null);
    setBasket({});
    setPendingFavorite(null);
    setMobile(false);
    setFavs([]);
    nav("home");
  }
  const openOwner = () => {
    if (user?.role === "owner") nav("owner");
    else setAuth("owner");
  };
  const nav = (p) => {
    setPip(false);
    setPage(p);
    setMobile(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openDetails = async (p) => {
    try {
      setDetail(await api("/pharmacies/" + p.id));
    } catch (e) {
      flash(e.message);
    }
  };
  return (
    <>
      <a className="v5-skip" href="#main-content">
        Skip to content
      </a>
      <header className="head6">
        <div className="header-inner">
          <button className="brand" onClick={() => nav("home")}>
            <img
              className="brand-logo"
              src="/medlane-logo.png"
              alt="MedLane logo"
            />
            MedLane
          </button>
          <nav className={mobile ? "nav mobile-open" : "nav"}>
            <button
              className={["home", "find"].includes(page) ? "current" : ""}
              onClick={() => nav("find")}
            >
              Find medicine
            </button>
            <button
              className={page === "catalog" ? "current" : ""}
              onClick={() => nav("catalog")}
            >
              Shop
            </button>
            <button
              className={page === "directory" ? "current" : ""}
              onClick={() => nav("directory")}
            >
              Pharmacies
            </button>
            <button
              className={page === "saved" ? "current" : ""}
              onClick={() => (user ? nav("saved") : setAuth("login"))}
            >
              Saved {favs.length > 0 && "(" + favs.length + ")"}
            </button>
            <button
              className={
                "tools7 " +
                ([
                  "planner",
                  "barcode",
                  "alerts",
                  "consultations",
                  "account",
                ].includes(page)
                  ? "current"
                  : "")
              }
              onClick={() => nav("planner")}
            >
              Tools
            </button>
            <button className="orders6" onClick={() => nav("orders")}>
              Orders
            </button>
            <button
              className="v4-mobile-nav"
              onClick={() => {
                setMobile(false);
                user ? logout() : setAuth("register");
              }}
            >
              {user ? "Sign out" : "Register"}
            </button>
            <button
              className="v4-mobile-nav"
              onClick={() => {
                setMobile(false);
                openOwner();
              }}
            >
              Pharmacy portal
            </button>
          </nav>
          <div className="header-right">
            <button
              className="v4-header-bag"
              onClick={() => nav("basket")}
              aria-label="Open basket"
            >
              <ShoppingBag size={21} />
              <span>{Object.values(basket).reduce((a, b) => a + b, 0)}</span>
            </button>
            <button
              className="identity6"
              onClick={() => (user ? nav("account") : setAuth("login"))}
            >
              <UserCircle size={21} />
              {user ? "Account" : "Sign in"}
            </button>
            {!user ? (
              <button className="join6" onClick={() => setAuth("register")}>
                Register
              </button>
            ) : (
              <button className="join6" onClick={logout}>
                Sign out
              </button>
            )}
            <button
              className="mobile-menu"
              onClick={() => setMobile(!mobile)}
              aria-label="Menu"
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <div id="main-content" tabIndex={-1} />
      {(page === "home" || page === "catalog") && (
        <Storefront
          origin={origin}
          districts={districts}
          locate={setOrigin}
          geo={geo}
          ask={ask}
          key={page}
          home={page === "home"}
          catalog={catalog}
          error={error}
          shop={shop}
          stores={stores}
          slug={slug}
          switchShop={switchShop}
          onFind={selectMed}
          onDetail={setProduct}
          add={addToBag}
          nav={nav}
        />
      )}
      {["planner", "barcode", "alerts", "consultations", "account"].includes(
        page,
      ) && (
        <ToolsPage
          key={page}
          page={page}
          catalog={catalog}
          api={clientApi}
          origin={origin}
          nav={nav}
          onDetail={setProduct}
          branches={branchList}
          user={user}
          login={() => setAuth("login")}
          flash={flash}
          logout={logout}
        />
      )}
      {recovery && (
        <Recovery
          api={clientApi}
          close={() => setRecovery(false)}
          flash={flash}
        />
      )}
      {page === "basket" && (
        <Checkout
          basket={basket}
          setBasket={setBasket}
          shop={shop}
          catalog={catalog}
          user={user}
          login={() => setAuth("login")}
          api={clientApi}
          clear={() => setBasket({})}
          onOrder={refreshShop}
          nav={nav}
        />
      )}
      {page === "orders" && (
        <Orders
          api={clientApi}
          user={user}
          login={() => setAuth("login")}
          nav={nav}
        />
      )}
      {product && (
        <ProductDetail
          ask={ask}
          m={product}
          shop={shop}
          close={() => setProduct(null)}
          onFind={selectMed}
          add={addToBag}
        />
      )}
      {page === "find" && (
        <main>
          <section className="hero">
            <div className="container hero-inner">
              <h1>Medicine finder</h1>
              <form
                className="searchbar"
                onSubmit={(e) => {
                  e.preventDefault();
                  search(query);
                }}
              >
                <div className="search-field">
                  <Search size={23} />
                  <div className="fieldcontent">
                    <label htmlFor="medicine-search">
                      Medicine or ingredient
                    </label>
                    <input
                      id="medicine-search"
                      autoComplete="off"
                      value={query}
                      onFocus={() => setFocus(true)}
                      onBlur={() => setTimeout(() => setFocus(false), 160)}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setFocus(true);
                      }}
                      placeholder="e.g. Paracetamol, Ibuprofen"
                    />
                  </div>
                  {query && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Clear query"
                      onClick={() => {
                        setQuery("");
                        setFocus(true);
                      }}
                    >
                      <X size={18} />
                    </button>
                  )}
                  {focus && auto.length > 0 && (
                    <div className="autocomplete">
                      {auto.map((m) => (
                        <button
                          type="button"
                          key={m.id}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => selectMed(m)}
                        >
                          <ProductPhoto med={m} className="mini-photo" />
                          <div>
                            <b>{m.name}</b>
                            <small>
                              {m.ingredient} · {m.strength} · {m.form}
                            </small>
                          </div>
                          <ChevronRight size={15} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="loc-field">
                  <MapPin size={22} />
                  <div className="fieldcontent">
                    <label htmlFor="district">Search location</label>
                    <select
                      id="district"
                      value={origin.name}
                      onChange={(e) => {
                        const d = districts.find(
                          (x) => x.name === e.target.value,
                        );
                        if (d) setOrigin(d);
                      }}
                    >
                      {!districts.some((d) => d.name === origin.name) && (
                        <option value={origin.name}>{origin.name}</option>
                      )}
                      {(districts.length ? districts : [defaultOrigin]).map(
                        (d) => (
                          <option key={d.name}>{d.name}</option>
                        ),
                      )}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Use my location"
                    onClick={geo}
                  >
                    <Crosshair size={20} />
                  </button>
                </div>
                <button className="btn search-submit" disabled={loading}>
                  <Search size={19} />{" "}
                  {loading ? "Searching…" : "Find medicine"}
                </button>
              </form>
              <div className="v5-location-search">
                <label className="v5-location-field">
                  <MapPin size={17} />
                  <input
                    aria-label="Search London postcode or address"
                    placeholder="Or search postcode / address"
                    value={locationQuery}
                    onFocus={() => setLocationFocus(true)}
                    onBlur={() =>
                      setTimeout(() => setLocationFocus(false), 150)
                    }
                    onChange={(e) => {
                      setLocationQuery(e.target.value);
                      setLocationFocus(true);
                    }}
                  />
                </label>
                {locationFocus && locationResults.length > 0 && (
                  <div className="v5-location-results">
                    {locationResults.map((p) => (
                      <button
                        key={p.id}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setOrigin({
                            name: p.name + " · " + p.district,
                            lat: p.lat,
                            lng: p.lng,
                          });
                          setLocationQuery(p.address);
                          setLocationFocus(false);
                        }}
                      >
                        <b>{p.name}</b>
                        <small>{p.address}</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="quick" hidden>
                <span>Browse by category</span>
                {[
                  "All",
                  "Pain relief",
                  "Allergy",
                  "Digestive care",
                  "Cold & cough",
                  "Skin care",
                  "Eye care",
                ].map((c) => (
                  <button
                    key={c}
                    onClick={() => selectedCategory(c)}
                    className={category === c ? "chosen" : ""}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section className="container result-section">
            <div className="results-heading">
              <div>
                <h2>{sample ? "Sample availability" : "Pharmacies to call"}</h2>
                <p>
                  Contact the branch to confirm availability and today’s price.
                </p>
              </div>
              <button
                className="subtle"
                onClick={() => {
                  refresh((t) => t + 1);
                  search(query, selected, false);
                }}
              >
                <RefreshCw size={15} /> Refresh
              </button>
            </div>
            {error && (
              <div className="error">
                <AlertCircle size={18} />
                {error}
              </div>
            )}
            {matched.length > 1 && (
              <div className="product-choices">
                <label>Matching products ({matched.length})</label>
                <select
                  value={selected ?? ""}
                  onChange={(e) => {
                    setSelected(Number(e.target.value));
                    setActive(null);
                  }}
                >
                  {matched.map((r) => (
                    <option value={r.medicine.id} key={r.medicine.id}>
                      {r.medicine.name} · {r.medicine.strength} ·{" "}
                      {pack(r.medicine)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {med && (
              <div className="medicine-banner">
                <ProductPhoto med={med} className="banner-photo" />
                <div className="medicine-title">
                  <span className="medicine-jp">Pack details</span>
                  <h3>{med.name}</h3>
                  <p>
                    {med.ingredient} · {med.strength} · {med.form} · {pack(med)}
                  </p>
                  <div className="reference-price">
                    Retail reference: <b>{GBP(med.reference_price_pence)}</b> ·{" "}
                    <a
                      href={med.product_source_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Photo & price source ↗
                    </a>
                  </div>
                </div>
                <div className="med-tags">
                  <span className={med.prescription ? "rx" : "tag"}>
                    {med.prescription ? "Prescription only" : "Catalogue"}
                  </span>
                  <span className="tag">{med.category}</span>
                  <button className="watch-btn" onClick={() => ask(med)}>
                    <Bot size={15} />
                    Ask Pip
                  </button>
                  <button className="watch-btn" onClick={() => nav("alerts")}>
                    <Bell size={14} /> Stock alert
                  </button>
                  <button className="watch-btn" onClick={() => setProduct(med)}>
                    <ShoppingBag size={16} /> Product details
                  </button>
                  <button
                    className="watch-btn"
                    onClick={() => {
                      if (!user) {
                        setAuth("login");
                        return;
                      }
                      const value = window.prompt(
                        "Target price in pounds (£) per pack:",
                        "4.00",
                      );
                      if (value === null) return;
                      let target;
                      try {
                        target = toPence(value);
                      } catch (e) {
                        flash(e.message);
                        return;
                      }
                      api(
                        "/watchlist/" + med.id,
                        {
                          method: "PUT",
                          body: JSON.stringify({ target_pence: target }),
                        },
                        token,
                      )
                        .then(() => flash("Medicine added to your watchlist"))
                        .catch((e) => flash(e.message));
                    }}
                  >
                    <Heart size={14} /> Watch price
                  </button>
                </div>
              </div>
            )}
            {med?.prescription === 1 && (
              <p className="caution">
                <ShieldCheck size={17} /> Prescription products are
                informational only. A valid prescription and pharmacist
                assessment may be required.
              </p>
            )}
            <label className="compare6">
              <input
                type="checkbox"
                checked={sample}
                onChange={(e) => {
                  setSample(e.target.checked);
                  setSort("distance");
                }}
              />
              Compare simulated stock and prices
            </label>
            <div className="filter-bar">
              {arrival}
              <label className="checkfilter">
                <input
                  type="checkbox"
                  checked={finderPhone}
                  onChange={() => setFinderPhone(!finderPhone)}
                />
                Has phone
              </label>
              <div className="filter-count">
                <SlidersHorizontal size={17} />
                <b>{points.length} pharmacies</b>
              </div>
              <label className="checkfilter">
                <input
                  type="checkbox"
                  checked={onlyOpen}
                  onChange={(e) => setOnlyOpen(e.target.checked)}
                />{" "}
                Open now
              </label>
              <label>
                Within{" "}
                <select
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                >
                  <option value="1">1 km</option>
                  <option value="2">2 km</option>
                  <option value="5">5 km</option>
                  <option value="10">10 km</option>
                  <option value="20">20 km</option>
                  <option value="20000">Any distance</option>
                </select>
              </label>
              <label>
                Sort by{" "}
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="distance">Nearest</option>
                  {sample && <option value="price">Lowest price</option>}
                  {sample && <option value="stock">Stock level</option>}
                </select>
              </label>
            </div>
            {message7 && retry}
            {mobileView}
            <div className={"results-grid " + (mobileMap ? "map7" : "list7")}>
              <div className="listing">
                <div className="list-label">
                  <span>PHARMACY</span>
                  <span>{sample ? "SAMPLE PRICE / PACK" : "CONTACT"}</span>
                </div>
                {loading ? (
                  <div className="empty">Looking for products…</div>
                ) : points.length === 0 ? (
                  <div className="empty">
                    <Pill size={32} />
                    <h3>
                      {med
                        ? "No pharmacies match these filters"
                        : "No matching product"}
                    </h3>
                    <p>
                      Try another medicine, larger radius or different location.
                    </p>
                  </div>
                ) : (
                  points
                    .slice(0, resultLimit)
                    .map((p, index) => (
                      <PharmacyCard
                        number={index + 1}
                        key={p.id}
                        p={p}
                        active={active === p.id}
                        favorite={favs.includes(p.id)}
                        choose={() => choosePin(p.id)}
                        favoriteAction={() => toggleFav(p.id)}
                        details={() => openDetails(p)}
                      />
                    ))
                )}
                {points.length > resultLimit && (
                  <button
                    className="btn load-more"
                    onClick={() => setResultLimit((n) => n + 30)}
                  >
                    Show 30 more ({points.length - resultLimit} remaining)
                  </button>
                )}
              </div>
              <div className="map-column">
                <MapPane
                  points={points}
                  details={openDetails}
                  favorites={favs}
                  save={toggleFav}
                  origin={origin}
                  active={active}
                  onSelect={chooseRow}
                  districts={districts}
                  onMapSearch={(p) => {
                    setOrigin(p);
                    setLocationQuery("");
                  }}
                />
                <div className="help-card">
                  <ShieldCheck size={21} />
                  <div>
                    <b>Check before you go</b>
                    <p>
                      Distances are straight-line. Check the route and call
                      ahead before travelling.
                    </p>
                  </div>
                </div>
              </div>
            </div>
            {med && (
              <section className="alternatives">
                <h2>Comparable formulations</h2>
                <p>
                  Exact ingredient, strength, dosage form, route and
                  release-type matches only. These are not pharmacist-approved
                  substitutions.
                </p>
                <div className="alt-grid">
                  {catalog
                    .filter(
                      (x) =>
                        x.id !== med.id &&
                        x.commerce_kind !== "care" &&
                        med.commerce_kind !== "care" &&
                        [
                          "ingredient_id",
                          "strength",
                          "form",
                          "route",
                          "release_type",
                        ].every((k) => x[k] === med[k]),
                    )
                    .map((x) => (
                      <button
                        className="alt-card"
                        key={x.id}
                        onClick={() => selectMed(x)}
                      >
                        <ProductPhoto med={x} className="alt-photo" />
                        <span>
                          <b>{x.name}</b>
                          <small>
                            {x.strength} · {x.form} · {pack(x)} ·{" "}
                            {GBP(x.reference_price_pence)} reference
                          </small>
                        </span>
                        <ArrowRight size={18} />
                      </button>
                    ))}
                </div>
              </section>
            )}
            <CatalogGrid catalog={catalog} selectMed={selectMed} compact />
            <button className="btn browse-all" onClick={() => nav("catalog")}>
              View all {catalog.length} medicines <ArrowRight size={18} />
            </button>
          </section>
        </main>
      )}

      {(page === "directory" || page === "saved") && (
        <main className="container directory dir6">
          <h1>{page === "saved" ? "Saved pharmacies" : "London pharmacies"}</h1>
          <p className="muted">
            Opening hours come from OpenStreetMap. Check with the branch before
            travelling.
          </p>
          {page === "saved" && (
            <Watchlist
              token={token}
              catalog={catalog}
              pharmacies={dirPoints}
              flash={flash}
              selectMed={selectMed}
            />
          )}
          {page === "directory" && (
            <div className="directory-search">
              <label className="catalog-search">
                <Search size={20} />
                <input
                  placeholder="Search pharmacy or neighbourhood"
                  value={directoryTerm}
                  onChange={(e) => setDirectoryTerm(e.target.value)}
                />
              </label>
              <button
                className="chip6"
                aria-pressed={openFilter}
                onClick={() => setOpenFilter(!openFilter)}
              >
                <Clock size={16} />
                Open now
              </button>
              <button
                className="chip6"
                aria-pressed={hasPhone}
                onClick={() => phoneOnly(!hasPhone)}
              >
                Has phone
              </button>
              <button className="chip6" onClick={geo}>
                <Crosshair size={16} />
                Locate me
              </button>
              {arrival}
              <b>{dirPoints.length.toLocaleString("en-GB")} locations</b>
            </div>
          )}
          {message7 && retry}
          {mobileView}
          <div className={"results-grid " + (mobileMap ? "map7" : "list7")}>
            <div className="listing">
              {dirPoints.length ? (
                dirPoints
                  .slice(0, resultLimit)
                  .map((p, index) => (
                    <PharmacyCard
                      number={index + 1}
                      key={p.id}
                      p={p}
                      active={active === p.id}
                      favorite={favs.includes(p.id)}
                      choose={() => choosePin(p.id)}
                      favoriteAction={() => toggleFav(p.id)}
                      details={() => openDetails(p)}
                    />
                  ))
              ) : (
                <div className="empty">
                  {page === "saved"
                    ? "Save a pharmacy with the heart button to find it here."
                    : "Try a different area or remove a filter."}
                </div>
              )}
              {dirPoints.length > resultLimit && (
                <button
                  className="btn load-more"
                  onClick={() => setResultLimit((n) => n + 30)}
                >
                  Show 30 more ({dirPoints.length - resultLimit} remaining)
                </button>
              )}
            </div>
            <div className="map-column">
              <MapPane
                follow={directoryTerm.trim() || page === "saved"}
                points={dirPoints}
                details={openDetails}
                favorites={favs}
                save={toggleFav}
                origin={origin}
                active={active}
                onSelect={chooseRow}
                districts={districts}
                onMapSearch={(p) => {
                  setOrigin(p);
                  setLocationQuery("");
                }}
              />
            </div>
          </div>
        </main>
      )}
      {page === "owner" && user?.role === "owner" && (
        <Owner
          catalog={catalog}
          user={user}
          logout={logout}
          onDetail={setProduct}
          token={token}
          flash={flash}
          onUpdated={() => {
            refresh((t) => t + 1);
            search(query, selected, false);
            refreshShop();
          }}
        />
      )}
      <nav className="v5-bottom-nav" aria-label="Mobile navigation">
        <button
          onClick={() => nav("home")}
          className={page === "home" ? "active" : ""}
        >
          <Store size={19} />
          Home
        </button>
        <button
          onClick={() => nav("find")}
          className={page === "find" ? "active" : ""}
        >
          <Search size={19} />
          Find
        </button>
        <button
          onClick={() => nav("catalog")}
          className={page === "catalog" ? "active" : ""}
        >
          <Package size={19} />
          Shop
        </button>
        <button
          onClick={() => nav("directory")}
          className={page === "directory" ? "active" : ""}
        >
          <Map size={19} />
          Map
        </button>
        <button
          onClick={() => (user ? nav("account") : setAuth("login"))}
          className={page === "account" ? "active" : ""}
        >
          <UserCircle size={19} />
          Account
        </button>
      </nav>
      <Footer nav={nav} owner={openOwner} showGuide={() => ask()} />
      {!auth &&
        !detail &&
        !product &&
        !recovery &&
        page !== "owner" &&
        (pip ? (
          <Guide
            catalog={catalog}
            find={selectMed}
            context={pip === true ? null : pip}
            close={() => setPip(false)}
          />
        ) : (
          <button
            className="pip7"
            aria-label="Ask Pip"
            onClick={() => ask(page === "find" && med ? med : true)}
          >
            <Bot size={25} />
            <span>Ask Pip</span>
          </button>
        ))}
      {auth && (
        <Auth
          api={api}
          recovery={() => {
            setAuth(null);
            setRecovery(true);
          }}
          mode={auth}
          setMode={setAuth}
          close={() => {
            setAuth(null);
            setPendingFavorite(null);
          }}
          done={onLogin}
        />
      )}
      {detail && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <div className="modal detail" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-x"
              onClick={() => setDetail(null)}
              aria-label="Close"
            >
              <X />
            </button>
            <span className="medicine-icon">
              <Store />
            </span>
            <h2>{detail.name}</h2>
            <p>{detail.address}</p>
            <p className="caution">
              {detail.source_kind === "training"
                ? "Sample branch for test collections."
                : "Call the pharmacy to confirm stock and prices."}
            </p>

            {detail.source_kind === "osm" && (
              <button
                className="subtle"
                onClick={async () => {
                  if (!user) {
                    setAuth("login");
                    setDetail(null);
                    return;
                  }
                  const registration_code = window.prompt(
                    "UK pharmacy registration number (7 digits):",
                  );
                  if (!registration_code) return;
                  const contact_email = window.prompt(
                    "Business contact email:",
                    user.email,
                  );
                  if (!contact_email) return;
                  try {
                    const r = await clientApi(
                      "/v4/pharmacies/" + detail.id + "/claim",
                      {
                        method: "POST",
                        body: JSON.stringify({
                          registration_code,
                          contact_email,
                        }),
                      },
                    );
                    flash(r.message);
                    setDetail(null);
                  } catch (e) {
                    flash(e.message);
                  }
                }}
              >
                Request ownership verification
              </button>
            )}
            {detail.source_kind === "osm" && (
              <div className="v5-directions">
                <b>Directions</b>
                <p>
                  Open a route planner for real journey times. Coordinates are
                  shared only if you open the link.
                </p>
                <a
                  href={
                    "https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=" +
                    origin.lat +
                    "," +
                    origin.lng +
                    ";" +
                    detail.lat +
                    "," +
                    detail.lng
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Walking route ↗
                </a>
                <a
                  href={
                    "https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=" +
                    origin.lat +
                    "," +
                    origin.lng +
                    ";" +
                    detail.lat +
                    "," +
                    detail.lng
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Driving route ↗
                </a>
              </div>
            )}
            <h3>Weekly opening hours (UK time)</h3>
            {detail.raw_hours && <p>Mapped schedule: {detail.raw_hours}</p>}
            {detail.phone && (
              <a
                className="call6"
                href={"tel:" + detail.phone.replace(/[^+0-9]/g, "")}
              >
                Call {detail.phone}
              </a>
            )}
            {days.map((d, i) => {
              const h = detail.hours.find((x) => x.weekday === i);
              return (
                <div className="detail-hours" key={d}>
                  <b>{d}</b>
                  <span>
                    {h
                      ? time(h.opens) + " – " + time(h.closes)
                      : detail.hours.length
                        ? "Closed"
                        : "Not recorded"}
                  </span>
                </div>
              );
            })}
            <a
              className="btn"
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.openstreetmap.org/?mlat=" +
                detail.lat +
                "&mlon=" +
                detail.lng +
                "#map=17/" +
                detail.lat +
                "/" +
                detail.lng
              }
            >
              View location on OpenStreetMap <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={19} />
          {notice}
        </div>
      )}
    </>
  );
}
function Watchlist({ token, catalog, pharmacies, flash, selectMed }) {
  const [items, setItems] = useState([]),
    [notes, setNotes] = useState({}),
    [medicine, setMedicine] = useState(""),
    [target, setTarget] = useState("4.00");
  const load = () =>
    Promise.all([
      api("/watchlist", {}, token),
      api("/favorite-notes", {}, token),
    ])
      .then(([items, rows]) => {
        setItems(items);
        setNotes(Object.fromEntries(rows.map((r) => [r.pharmacy_id, r.note])));
      })
      .catch((e) => flash(e.message));
  useEffect(() => {
    load();
  }, [token]);
  const put = async (id, value) => {
    try {
      await api(
        "/watchlist/" + id,
        {
          method: "PUT",
          body: JSON.stringify({ target_pence: toPence(value) }),
        },
        token,
      );
      await load();
      flash("Watchlist updated");
    } catch (e) {
      flash(e.message);
    }
  };
  const remove = async (id) => {
    try {
      await api("/watchlist/" + id, { method: "DELETE" }, token);
      await load();
    } catch (e) {
      flash(e.message);
    }
  };
  return (
    <section className="owner-panel watchlist">
      <h2>Medicine price watchlist</h2>
      <p className="muted">
        Track sample prices when you open this page. No automatic notifications.
      </p>
      <form
        className="watch-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (medicine) put(medicine, target);
        }}
      >
        <select
          aria-label="Medicine to watch"
          value={medicine}
          onChange={(e) => setMedicine(e.target.value)}
        >
          <option value="">Choose medicine</option>
          {catalog.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Target price in pounds (£)"
          type="number"
          min="0.01"
          step="0.01"
          required
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        <button className="btn" disabled={!medicine}>
          Add watch
        </button>
      </form>
      {items.map((i) => (
        <div className="watch-row" key={i.medicine_id}>
          <div>
            {catalog.find((m) => m.id === i.medicine_id) && (
              <ProductPhoto
                med={catalog.find((m) => m.id === i.medicine_id)}
                className="mini-photo"
              />
            )}
            <b>{i.name}</b>
            <small>
              {i.strength} · {i.form} · {i.pack_units} units
            </small>
          </div>
          <span>Target: {GBP(i.target_pence)}</span>
          <span
            className={
              i.best_price != null && i.best_price <= i.target_pence
                ? "stock"
                : "muted"
            }
          >
            {i.best_price != null ? "Lowest " + GBP(i.best_price) : "No stock"}
          </span>
          <button
            className="small-btn"
            onClick={() => {
              const v = window.prompt(
                "Edit target price (£)",
                poundInput(i.target_pence),
              );
              if (v !== null) put(i.medicine_id, v);
            }}
          >
            Edit
          </button>
          <button
            className="small-btn"
            onClick={() =>
              selectMed(catalog.find((m) => m.id === i.medicine_id))
            }
          >
            Search
          </button>
          <button className="remove-btn" onClick={() => remove(i.medicine_id)}>
            Remove
          </button>
        </div>
      ))}
      {pharmacies.length > 0 && (
        <>
          <h3>Saved pharmacy notes</h3>
          {pharmacies.map((p) => (
            <div className="watch-row" key={p.id}>
              <b>{p.name}</b>
              <input
                aria-label={"Note for " + p.name}
                maxLength={200}
                value={notes[p.id] || ""}
                placeholder="Personal note"
                onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })}
              />
              <button
                className="small-btn"
                onClick={() =>
                  api(
                    "/favorites/" + p.id,
                    {
                      method: "PATCH",
                      body: JSON.stringify({ note: notes[p.id] || "" }),
                    },
                    token,
                  )
                    .then(() => flash("Note saved"))
                    .catch((e) => flash(e.message))
                }
              >
                Save note
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
function PharmacyCard({
  number,
  p,
  active,
  favorite,
  choose,
  favoriteAction,
  details,
}) {
  return (
    <article
      id={"row-" + p.id}
      className={"pharmacy-card " + (active ? "active" : "")}
    >
      <div className="card-top">
        <button className="store-icon" onClick={choose} title="Show on map">
          {number || <Store size={22} />}
        </button>
        <div className="card-name">
          <button onClick={details}>{p.name}</button>
          <span>
            <MapPin size={13} />{" "}
            {p.source_kind === "osm" &&
            !p.address.startsWith("Street address not recorded")
              ? p.address.replace(", London, United Kingdom", "")
              : p.district}{" "}
            · {p.distance.toFixed(1)} km
          </span>
        </div>
        <div className="card-price">
          {p.price_pence !== undefined ? (
            <>
              <b>{GBP(p.price_pence)}</b>
              <small>simulated / pack</small>
            </>
          ) : p.phone ? (
            <a
              className="call6"
              href={"tel:" + p.phone.replace(/[^+0-9]/g, "")}
            >
              Call
            </a>
          ) : null}
        </div>
        <button
          className={"heart " + (favorite ? "favorited" : "")}
          title={favorite ? "Remove from saved" : "Save pharmacy"}
          onClick={favoriteAction}
        >
          <Heart size={20} fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-info">
        <span className={p.openNow ? "open" : "closed"}>
          <i />
          {p.openNow === null
            ? "Hours unknown"
            : p.openNow
              ? "Open now"
              : "Closed now"}
        </span>
        {p.openNow !== null && (
          <span>
            <Clock size={14} />
            {hours(p)}
          </span>
        )}
        {p.quantity !== undefined && (
          <span className={p.quantity <= 5 ? "low" : "stock"}>
            <Package size={14} />
            {p.source_kind === "osm"
              ? "Unverified stock"
              : p.quantity <= 5
                ? "Low stock (test)"
                : "In stock (test)"}{" "}
            · {p.quantity} packs
          </span>
        )}
      </div>
      <div className="card-bottom">
        <small>
          {p.updated_at
            ? (p.source_kind === "osm"
                ? "Mapped store · simulated record · "
                : "Training update · ") + age(p.updated_at)
            : p.source_kind === "training"
              ? "Training location"
              : ""}
        </small>
        <button onClick={choose}>
          <MapPin size={15} /> Map
        </button>
        <button onClick={details}>
          Details <ChevronRight size={15} />
        </button>
      </div>
    </article>
  );
}
function Owner({ token, catalog, flash, onUpdated, user, logout, onDetail }) {
  const [tab, setTab] = useState("overview"),
    [items, setItems] = useState([]),
    [profile, setProfile] = useState(null),
    [audit, setAudit] = useState([]),
    [filter, setFilter] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const load = () =>
    Promise.all([
      api("/owner/inventory", {}, token),
      api("/owner/profile", {}, token),
      api("/owner/audit", {}, token),
    ])
      .then(([i, p, a]) => {
        setItems(i);
        setProfile(p);
        setAudit(a);
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  useEffect(() => {
    load();
  }, [token]);
  const save = async (id, price, quantity) => {
    await api(
      "/owner/inventory/" + id,
      { method: "PUT", body: JSON.stringify({ price_pence: price, quantity }) },
      token,
    );
    await load();
    onUpdated();
    flash("Inventory updated");
  };
  const remove = async (id) => {
    if (!window.confirm("Remove this medicine listing?")) return;
    try {
      await api("/owner/inventory/" + id, { method: "DELETE" }, token);
      await load();
      onUpdated();
      flash("Listing removed");
    } catch (e) {
      flash(e.message);
    }
  };
  const saveProfile = async () => {
    try {
      await api(
        "/owner/profile",
        { method: "PUT", body: JSON.stringify(profile) },
        token,
      );
      await api(
        "/owner/hours",
        { method: "PUT", body: JSON.stringify({ hours: profile.hours }) },
        token,
      );
      await load();
      onUpdated();
      flash("Profile and hours saved");
    } catch (e) {
      flash(e.message);
    }
  };
  return (
    <main className="container owner-layout">
      <aside>
        <div className="owner-label">
          <Store size={22} />
          <div>
            <b>Owner workspace</b>
            <small>London branch</small>
          </div>
        </div>
        {[
          ["overview", BarChart3, "Overview"],
          ["analytics", BarChart3, "Demand analytics"],
          ["consultations", CalendarDays, "Consultations"],
          ["orders", ShoppingBag, "Collection orders"],
          ["inventory", Package, "Inventory"],
          ["batches", Package, "Batches & expiry"],
          ["reconcile", Check, "Batch reconciliation"],
          ["suppliers", Truck, "Supplier plans"],
          ["movements", History, "Stock movements"],
          ["barcode", ScanBarcode, "Barcode tools"],
          ["sync", RefreshCw, "Bulk & API sync"],
          ["branding", Palette, "Store branding"],
          ["exceptions", CalendarDays, "Holiday hours"],
          ["team", Users, "Team access"],
          ["security", KeyRound, "Security"],
          ["account", UserCircle, "Account access"],
          ["profile", Settings, "Pharmacy profile"],
          ["audit", History, "Change history"],
        ].map(([key, Icon, label]) => (
          <button
            key={key}
            className={tab === key ? "selected-tab" : ""}
            onClick={() => setTab(key)}
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </aside>
      <section className="owner-main">
        <h1>
          {newOwnerTitles[tab] ||
            titles[tab] ||
            (tab === "inventory"
              ? "Inventory management"
              : tab === "profile"
                ? "Pharmacy profile"
                : "Inventory change history")}
        </h1>
        <p className="muted">{profile?.name} · Owner access</p>
        {error && <p className="error">{error}</p>}
        {newOwnerTitles[tab] ? (
          <OwnerTools
            key={tab}
            tab={tab}
            api={(p, o) => api(p, o, token)}
            catalog={catalog}
            flash={flash}
            onDetail={onDetail}
            user={user}
            logout={logout}
          />
        ) : titles[tab] ? (
          <BusinessPanel
            key={tab}
            tab={tab}
            api={(p, o) => api(p, o, token)}
            catalog={catalog}
            flash={flash}
            onUpdated={() => {
              load();
              onUpdated();
            }}
          />
        ) : loading ? (
          <p>Loading workspace…</p>
        ) : tab === "inventory" ? (
          <>
            <div className="stats">
              <div>
                <span>Listed products</span>
                <b>{items.length}</b>
              </div>
              <div>
                <span>Available packs</span>
                <b>{items.reduce((n, i) => n + i.quantity, 0)}</b>
              </div>
              <div>
                <span>Low / out of stock</span>
                <b>{items.filter((i) => i.quantity <= 5).length}</b>
              </div>
            </div>
            <div className="owner-panel">
              <div className="owner-panel-head">
                <h2>Product listings</h2>
                <label className="owner-filter">
                  <Search size={17} />
                  <input
                    placeholder="Filter medicine"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                </label>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Price (£)</th>
                      <th>Stock (packs)</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog
                      .filter((m) =>
                        m.name.toLowerCase().includes(filter.toLowerCase()),
                      )
                      .map((m) => (
                        <InventoryRow
                          key={m.id}
                          med={m}
                          item={items.find((i) => i.medicine_id === m.id)}
                          save={save}
                          remove={remove}
                          flash={flash}
                        />
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : tab === "profile" && profile ? (
          <div className="owner-panel profile">
            <label>
              Pharmacy name
              <input
                value={profile.name}
                onChange={(e) =>
                  setProfile({ ...profile, name: e.target.value })
                }
              />
            </label>
            <label>
              Address
              <input
                value={profile.address}
                onChange={(e) =>
                  setProfile({ ...profile, address: e.target.value })
                }
              />
            </label>
            <label>
              Description
              <textarea
                value={profile.description}
                onChange={(e) =>
                  setProfile({ ...profile, description: e.target.value })
                }
              />
            </label>
            <h2>Opening hours (UK time)</h2>
            {days.map((d, i) => {
              const h = profile.hours.find((x) => x.weekday === i);
              const update = (v) =>
                setProfile((p) => ({
                  ...p,
                  hours: [
                    ...p.hours.filter((x) => x.weekday !== i),
                    ...(v ? [v] : []),
                  ],
                }));
              return (
                <div className="hours-edit" key={d}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!h}
                      onChange={(e) =>
                        update(
                          e.target.checked
                            ? { weekday: i, opens: 540, closes: 1200 }
                            : null,
                        )
                      }
                    />
                    {d}
                  </label>
                  <input
                    type="time"
                    disabled={!h}
                    value={h ? time(h.opens) : ""}
                    onChange={(e) => {
                      let [a, b] = e.target.value.split(":").map(Number);
                      update({ ...h, opens: a * 60 + b });
                    }}
                  />
                  <input
                    type="time"
                    disabled={!h}
                    value={h ? time(h.closes) : ""}
                    onChange={(e) => {
                      let [a, b] = e.target.value.split(":").map(Number);
                      update({ ...h, closes: a * 60 + b });
                    }}
                  />
                </div>
              );
            })}
            <button className="btn" onClick={saveProfile}>
              Save profile & hours <Check size={18} />
            </button>
          </div>
        ) : (
          <div className="owner-panel">
            {audit.length === 0 ? (
              <p className="empty">No inventory changes yet.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Action</th>
                      <th>Price (old → new)</th>
                      <th>Stock</th>
                      <th>Time (UK time)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((a) => (
                      <tr key={a.id}>
                        <td>{a.name}</td>
                        <td>{a.action}</td>
                        <td>
                          {a.old_price == null ? "—" : GBP(a.old_price)} →{" "}
                          {a.new_price == null ? "—" : GBP(a.new_price)}
                        </td>
                        <td>
                          {a.old_quantity ?? "—"} → {a.new_quantity ?? "—"}
                        </td>
                        <td>
                          {new Date(a.timestamp).toLocaleString("en-GB", {
                            timeZone: "Europe/London",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
function InventoryRow({ med, item, save, remove, flash }) {
  const [price, setPrice] = useState(poundInput(item?.price_pence)),
    [qty, setQty] = useState(item?.quantity ?? 0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setPrice(poundInput(item?.price_pence));
    setQty(item?.quantity ?? 0);
  }, [item?.price_pence, item?.quantity]);
  return (
    <tr>
      <td>
        <div className="inventory-product">
          <ProductPhoto med={med} className="mini-photo" />
          <div>
            <b>{med.name}</b>
            <small>
              {med.strength} · {med.form} · {pack(med)}
            </small>
          </div>
        </div>
      </td>
      <td>
        <input
          aria-label={med.name + " price"}
          type="number"
          value={price}
          min="0.01"
          step="0.01"
          onChange={(e) => setPrice(e.target.value)}
        />
      </td>
      <td>
        <input
          aria-label={med.name + " stock"}
          type="number"
          value={qty}
          min="0"
          step="1"
          onChange={(e) => setQty(e.target.value)}
        />
      </td>
      <td>
        <span className={!item ? "tag" : item.quantity > 5 ? "stock" : "low"}>
          {!item
            ? "Not listed"
            : item.quantity === 0
              ? "Out of stock"
              : item.quantity <= 5
                ? "Low stock"
                : "In stock"}
        </span>
      </td>
      <td>
        <button
          className="small-btn"
          disabled={busy || !price || qty === ""}
          onClick={async () => {
            setBusy(true);
            try {
              await save(med.id, toPence(price), Number(qty));
            } catch (e) {
              flash(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {item ? "Save" : "Add"}
        </button>
        {item && (
          <button className="remove-btn" onClick={() => remove(med.id)}>
            Delete
          </button>
        )}
      </td>
    </tr>
  );
}
createRoot(document.getElementById("root")).render(<App />);
