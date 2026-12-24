import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  MapPin,
  ShoppingBag,
  Bell,
  ScanBarcode,
  CalendarDays,
  LineChart,
  ArrowRight,
  Check,
  ShieldCheck,
  Camera,
  Download,
  RefreshCw,
  Package,
  X,
  BadgeCheck,
  Store,
  KeyRound,
  ChevronRight,
  Truck,
} from "lucide-react";
import { money, photo, label } from "../v4/Storefront";
import { rankProducts, sku } from "./search";
const post = (api, p, body) =>
  api(p, { method: "POST", body: JSON.stringify(body) });
const patch = (api, p, body) =>
  api(p, { method: "PATCH", body: JSON.stringify(body) });
const del = (api, p) => api(p, { method: "DELETE" });
function useLoad(api, path, enabled = true) {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const load = () => {
    if (enabled)
      api(path)
        .then(setData)
        .catch((e) => setError(e.message));
  };
  useEffect(load, [path, enabled]);
  return { data, error, load, setError };
}
function ProductSelect({ catalog, value, onChange, all = false }) {
  return (
    <select
      aria-label="Select product"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required
    >
      <option value="">Choose product</option>
      {catalog
        .filter((m) => all || m.commerce_kind === "care")
        .map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
    </select>
  );
}
function useAction(load, setError, flash) {
  const [busy, setBusy] = useState(false);
  const run = async (fn, msg) => {
    setBusy(true);
    setError("");
    try {
      const r = await fn();
      if (msg) flash(msg);
      load?.();
      return r;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}
export function Planner({ catalog, api, origin, nav, onDetail }) {
  const [items, setItems] = useState([]),
    [q, setQ] = useState(""),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sort, setSort] = useState("complete");
  const choose = (m) => {
    if (items.length < 10 && !items.includes(m.id)) {
      setItems((a) => [...a, m.id]);
      setResult(null);
    }
    setQ("");
  };
  const found = rankProducts(catalog, q)
    .filter((m) => !items.includes(m.id))
    .slice(0, 6);
  const compare = async () => {
    setBusy(true);
    setError("");
    try {
      setResult(
        await post(api, "/v5/planner", {
          items,
          lat: origin.lat,
          lng: origin.lng,
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="v5-tool-layout">
      <div className="v5-tool-panel">
        <h2>
          Your product list <span>{items.length}/10</span>
        </h2>
        <label className="v5-input-label">
          Search by name or ingredient
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. Aveeno, toothpaste"
          />
        </label>
        {q && (
          <div className="v5-select-list">
            {found.length ? (
              found.map((m) => (
                <button key={m.id} onClick={() => choose(m)}>
                  {photo(m)}
                  <span>
                    {m.name}
                    <small>{label(m)}</small>
                  </span>
                  <span>+</span>
                </button>
              ))
            ) : (
              <p>No results</p>
            )}
          </div>
        )}
        {items.map((id) => {
          const m = catalog.find((m) => m.id === id);
          return (
            m && (
              <div className="v5-selected" key={id}>
                {photo(m)}
                <b>{m.name}</b>
                <button
                  aria-label={"Remove " + m.name}
                  onClick={() => {
                    setItems((a) => a.filter((x) => x !== id));
                    setResult(null);
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            )
          );
        })}
        <button
          className="btn"
          disabled={!items.length || busy}
          onClick={compare}
        >
          {busy ? "Comparing…" : "Compare collection options"}
          <ArrowRight size={18} />
        </button>
        <p className="muted">
          One pack per selected product. No reservations or purchases occur
          here.
        </p>
        {error && <p className="error">{error}</p>}
      </div>
      <div className="v5-tool-panel">
        <h2>Collection options</h2>
        <p className="muted">
          Only fictional MedLane training stores are compared. Actual pharmacy
          stock is unverified.
        </p>
        {!result ? (
          <div className="v5-empty-illustration">
            <ShoppingBag size={49} />
            <b>Build a list to see your options</b>
            <p>
              Compare total training prices, product coverage and straight-line
              distance.
            </p>
          </div>
        ) : (
          <>
            <label className="v5-input-label">
              Sort results
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="complete">Complete basket first</option>
                <option value="distance">Nearest first</option>
              </select>
            </label>
            {[...result.results]
              .sort((a, b) =>
                sort === "distance"
                  ? a.distance_km - b.distance_km
                  : b.available - a.available || a.total_pence - b.total_pence,
              )
              .map((r) => (
                <article className="v5-plan-result" key={r.id}>
                  <div className="v5-plan-top">
                    <div>
                      <span
                        className={"v5-state " + (r.complete ? "good" : "warn")}
                      >
                        {r.available}/{result.items} available
                      </span>
                      <h3>{r.name}</h3>
                      <small>{r.distance_km} km straight-line</small>
                    </div>
                    <div>
                      <b>{money(r.total_pence)}</b>
                      <small>Available items only</small>
                    </div>
                  </div>
                  {r.offers.map((o) => (
                    <div className="v5-plan-item" key={o.id}>
                      <span>{o.name}</span>
                      <b>
                        {o.available ? money(o.price_pence) : "Unavailable"}
                      </b>
                    </div>
                  ))}
                  <a className="btn secondary" href={"/?shop=" + r.slug}>
                    Visit training storefront <ArrowRight size={16} />
                  </a>
                  {!r.checkout_eligible && (
                    <small>
                      Some products may require review; this comparison does not
                      authorize supply.
                    </small>
                  )}
                </article>
              ))}
          </>
        )}
      </div>
    </section>
  );
}
export function Barcode({ catalog, api, onDetail, ownerMode = false }) {
  const [code, setCode] = useState(""),
    [result, setResult] = useState(null),
    [labelData, setLabelData] = useState(null),
    [error, setError] = useState(""),
    [camera, setCamera] = useState(false),
    [sample, setSample] = useState("");
  const video = useRef(null),
    stream = useRef(null),
    timer = useRef(null);
  const stop = () => {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  };
  useEffect(
    () => () => {
      clearInterval(timer.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  const lookup = async (c = code) => {
    setResult(null);
    setError("");
    try {
      if (!/^(MLSKU-\d+|\d{8,14})$/i.test(c.trim()))
        throw Error("Enter a manufacturer GTIN or MedLane training SKU.");
      const r = await api(
        "/v5/products/search?q=" + encodeURIComponent(c.trim()),
      );
      if (!r.items.length)
        throw Error("No verified identifier match. No product was guessed.");
      setResult(r.items[0]);
      return r.items[0];
    } catch (e) {
      setError(e.message);
    }
  };
  const start = async () => {
    setError("");
    if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera scanning is not supported by this browser. Enter the printed code instead.",
      );
      return;
    }
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      const detector = new window.BarcodeDetector({
        formats: formats.filter((f) =>
          ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"].includes(
            f,
          ),
        ),
      });
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      setCamera(true);
      setTimeout(() => {
        if (video.current && stream.current) {
          video.current.srcObject = stream.current;
          video.current.play().catch(() => {});
          timer.current = setInterval(async () => {
            try {
              const codes = await detector.detect(video.current);
              if (codes.length) {
                const v = codes[0].rawValue;
                setCode(v);
                stop();
                lookup(v);
              }
            } catch {}
          }, 350);
        }
      }, 50);
    } catch (e) {
      setError("Camera unavailable. Enter a code manually.");
      stop();
    }
  };
  const generate = async () => {
    try {
      setLabelData(await api("/v5/product/" + sample + "/label"));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <section className="v5-tool-layout">
      <div className="v5-tool-panel">
        <h2>Lookup by barcode or training SKU</h2>
        <p>
          Use the manufacturer barcode when a verified GTIN is present, or an
          internal MedLane QR label.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup();
          }}
        >
          <label className="v5-input-label">
            Product identifier
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="MLSKU-000001 or GTIN"
              autoComplete="off"
            />
          </label>
          <button className="btn">
            Find product <Search size={18} />
          </button>
        </form>
        <button className="btn secondary" onClick={camera ? stop : start}>
          <Camera size={18} />
          {camera ? "Stop camera" : "Scan with camera"}
        </button>
        {camera && <video ref={video} className="v5-video" playsInline muted />}
        {error && <p className="error">{error}</p>}
        {result && (
          <div className="v5-scanned-product">
            {photo(result)}
            <div>
              <b>{result.name}</b>
              <span>
                {result.gtin
                  ? "GTIN " + result.gtin
                  : sku(result.id) + " · internal label"}
              </span>
              <button className="btn" onClick={() => onDetail?.(result)}>
                Product details <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="v5-tool-panel">
        <h2>Generate a training label</h2>
        <p>
          These QR labels identify the local product record. They are not
          manufacturer barcodes, prescriptions or payment QR codes.
        </p>
        <label className="v5-input-label">
          Product
          <ProductSelect
            catalog={catalog}
            value={sample}
            onChange={(v) => {
              setSample(v);
              setLabelData(null);
            }}
            all
          />
        </label>
        <button className="btn" disabled={!sample} onClick={generate}>
          <ScanBarcode size={18} /> Generate label
        </button>
        {labelData && (
          <div className="v5-label-preview">
            <img src={labelData.qr} alt="Training product QR code" />
            <b>{labelData.sku}</b>
            <a
              className="v5-text-link"
              download={labelData.sku + ".png"}
              href={labelData.qr}
            >
              <Download size={17} /> Download QR label
            </a>
            <button
              className="btn secondary"
              onClick={() => {
                setCode(labelData.sku);
                lookup(labelData.sku);
              }}
            >
              Test this identifier
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
export function Alerts({ catalog, branches, api, user, login, flash }) {
  const [product, setProduct] = useState(""),
    [branch, setBranch] = useState("");
  const { data, error, load, setError } = useLoad(
    api,
    "/v5/alerts",
    user?.role === "customer",
  );
  const [busy, run] = useAction(load, setError, flash);
  useEffect(() => {
    if (user?.role === "customer") {
      const t = setInterval(load, 15000);
      return () => clearInterval(t);
    }
  }, [user]);
  if (!user)
    return (
      <div className="v5-tool-panel">
        <h2>Sign in for stock alerts</h2>
        <button className="btn" onClick={login}>
          Sign in
        </button>
      </div>
    );
  if (user.role !== "customer")
    return (
      <div className="v5-tool-panel">
        Use a customer account to create alerts.
      </div>
    );
  return (
    <section className="v5-tool-layout">
      <form
        className="v5-tool-panel"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              post(api, "/v5/alerts", {
                medicine_id: +product,
                pharmacy_id: +branch,
              }),
            "Stock alert saved",
          );
        }}
      >
        <h2>Create an in-app restock alert</h2>
        <p>
          Notifications are created when a training store changes from out of
          stock to available. No external messaging is sent.
        </p>
        <label className="v5-input-label">
          Product
          <ProductSelect
            catalog={catalog}
            value={product}
            onChange={setProduct}
            all
          />
        </label>
        <label className="v5-input-label">
          Training store
          <select
            required
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="">Choose store</option>
            {branches.map((b) => (
              <option value={b.id} key={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" disabled={busy}>
          <Bell size={18} /> Create alert
        </button>
        {error && <p className="error">{error}</p>}
      </form>
      <div className="v5-tool-panel">
        <div className="v5-between">
          <h2>Your alerts</h2>
          <button className="v5-text-link" onClick={load}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        {!data ? (
          <p>Loading alerts…</p>
        ) : data.length ? (
          data.map((a) => (
            <div className="v5-alert" key={a.pharmacy_id + ":" + a.medicine_id}>
              {photo(a)}
              <div>
                <b>{a.name}</b>
                <small>{a.pharmacy}</small>
                {a.notified_at && !a.acknowledged_at ? (
                  <span className="v5-state good">Restock recorded</span>
                ) : (
                  <span className="v5-state">
                    {a.quantity ? "Currently available" : "Watching stock"}
                  </span>
                )}
              </div>
              <button
                className="v5-text-link"
                onClick={() =>
                  run(
                    () =>
                      del(
                        api,
                        "/v5/alerts/" + a.pharmacy_id + "/" + a.medicine_id,
                      ),
                    "Alert removed",
                  )
                }
                aria-label="Remove alert"
              >
                <X size={18} />
              </button>
            </div>
          ))
        ) : (
          <p className="muted">No alerts yet.</p>
        )}
        {data?.some((a) => a.notified_at && !a.acknowledged_at) && (
          <button
            className="btn secondary"
            onClick={() =>
              run(() => post(api, "/v5/alerts/read", {}), "Alerts acknowledged")
            }
          >
            Mark notifications read
          </button>
        )}
      </div>
    </section>
  );
}
export function Consultations({ branches, api, user, login, flash }) {
  const [branch, setBranch] = useState(""),
    [topic, setTopic] = useState("general"),
    [date, setDate] = useState("");
  const { data, error, load, setError } = useLoad(
    api,
    "/v5/consultations",
    user?.role === "customer",
  );
  const [busy, run] = useAction(load, setError, flash);
  if (!user)
    return (
      <div className="v5-tool-panel">
        <h2>Sign in to request a training appointment</h2>
        <button className="btn" onClick={login}>
          Sign in
        </button>
      </div>
    );
  if (user.role !== "customer")
    return <div className="v5-tool-panel">Use a customer account.</div>;
  return (
    <section className="v5-tool-layout">
      <form
        className="v5-tool-panel"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () =>
              post(api, "/v5/consultations", {
                pharmacy_id: +branch,
                topic,
                requested_at: new Date(date).toISOString(),
              }),
            "Training request submitted",
          );
        }}
      >
        <h2>Request a time</h2>
        <p className="v5-notice">
          Classroom role-play only. No medical consultation, advice or actual
          appointment is provided. Do not enter personal health information.
        </p>
        <label className="v5-input-label">
          Training branch
          <select
            required
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="">Choose branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="v5-input-label">
          Request category
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="general">General pharmacy service</option>
            <option value="product_information">Product information</option>
            <option value="collection">Collection question</option>
          </select>
        </label>
        <label className="v5-input-label">
          Preferred local date and time
          <input
            required
            type="datetime-local"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <button className="btn" disabled={busy}>
          <CalendarDays size={18} /> Request training appointment
        </button>
        {error && <p className="error">{error}</p>}
      </form>
      <div className="v5-tool-panel">
        <h2>Appointment requests</h2>
        {data?.length ? (
          data.map((c) => (
            <article key={c.id} className="v5-plan-result">
              <span className="v5-state">{c.state}</span>
              <h3>{c.pharmacy}</h3>
              <p>
                {c.topic.replaceAll("_", " ")} ·{" "}
                {new Date(c.appointment_at || c.requested_at).toLocaleString()}
              </p>
              {["requested", "confirmed"].includes(c.state) && (
                <button
                  className="v5-text-link"
                  onClick={() =>
                    run(
                      () =>
                        patch(api, "/v5/consultations/" + c.id + "/cancel", {}),
                      "Request cancelled",
                    )
                  }
                >
                  Cancel request
                </button>
              )}
            </article>
          ))
        ) : (
          <p className="muted">No requests yet.</p>
        )}
      </div>
    </section>
  );
}
export function Account({ api, user, login, flash, logout }) {
  const [current, setCurrent] = useState(""),
    [password, setPassword] = useState(""),
    [codes, setCodes] = useState([]),
    [err, setError] = useState(""),
    [busy, run] = useAction(null, setError, flash);
  if (!user)
    return (
      <div className="v5-tool-panel">
        <h2>Manage your account</h2>
        <button className="btn" onClick={login}>
          Sign in
        </button>
      </div>
    );
  return (
    <section className="v5-tool-layout">
      <form
        className="v5-tool-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await run(
            () => post(api, "/v5/account/password", { current, password }),
            "Password changed",
          );
          if (r) logout();
        }}
      >
        <h2>Change password</h2>
        <p>
          Changing a password invalidates other sessions and previously
          generated recovery codes.
        </p>
        <label className="v5-input-label">
          Current password
          <input
            type="password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <label className="v5-input-label">
          New password
          <input
            type="password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <button className="btn" disabled={busy}>
          Update password
        </button>
        {err && <p className="error">{err}</p>}
      </form>
      <div className="v5-tool-panel">
        <h2>One-time account recovery codes</h2>
        <p>
          Enter your current password in the first panel, then generate codes.
          Save them offline; they will not be shown again. Codes do not bypass
          authenticator MFA.
        </p>
        <button
          className="btn secondary"
          disabled={busy || !current}
          onClick={async () => {
            const r = await run(
              () =>
                post(api, "/v5/account/recovery-codes", { password: current }),
              "Recovery codes created",
            );
            if (r) setCodes(r.codes);
          }}
        >
          <KeyRound size={18} /> Generate recovery codes
        </button>
        {codes.length > 0 && (
          <pre className="v5-recovery-codes">{codes.join("\n")}</pre>
        )}
      </div>
    </section>
  );
}
export function Recovery({ api, close, flash }) {
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [password, setPassword] = useState(""),
    [err, setError] = useState(""),
    [busy, run] = useAction(null, setError, flash);
  return (
    <div className="overlay" onClick={close}>
      <section className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={close} aria-label="Close">
          <X />
        </button>
        <h2>Recover account</h2>
        <p>
          Requires an already generated, unused recovery code. MFA remains
          enabled.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await run(
                () =>
                  post(api, "/v5/account/recover", { email, code, password }),
                "Password reset. Sign in again.",
              )
            )
              close();
          }}
        >
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Recovery code
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              minLength={12}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="btn" disabled={busy}>
            Reset password
          </button>
          {err && <p className="error">{err}</p>}
        </form>
      </section>
    </div>
  );
}
export const newOwnerTitles = {
  analytics: "Demand analytics",
  consultations: "Consultation requests",
  movements: "Stock movements",
  reconcile: "Batch reconciliation",
  suppliers: "Suppliers & purchase plans",
  barcode: "Barcode tools",
  account: "Account access",
};
export function OwnerTools({
  tab,
  api,
  catalog,
  flash,
  onDetail,
  user,
  logout,
}) {
  const path = "/v5/owner/" + tab;
  const { data, error, load, setError } = useLoad(
    api,
    path,
    !["barcode", "account"].includes(tab),
  );
  const [busy, run] = useAction(load, setError, flash);
  const [form, setForm] = useState({}),
    [sample, setSample] = useState(false);
  const change = (k, v) => setForm((s) => ({ ...s, [k]: v }));
  if (tab === "barcode")
    return (
      <Barcode catalog={catalog} api={api} onDetail={onDetail} ownerMode />
    );
  if (tab === "account")
    return <Account api={api} user={user} flash={flash} logout={logout} />;
  return (
    <div className="v5-owner-tools">
      {error && <p className="error">{error}</p>}
      {!data ? (
        <p>Loading…</p>
      ) : (
        <>
          {tab === "analytics" && (
            <>
              <div className="v5-tool-panel">
                <div className="v5-between">
                  <div>
                    <h2>Collected units by day</h2>
                    <p>
                      Training data from completed collection requests only.
                    </p>
                  </div>
                  <label className="v5-switch">
                    <input
                      type="checkbox"
                      checked={sample}
                      onChange={(e) => setSample(e.target.checked)}
                    />{" "}
                    Show illustrative example
                  </label>
                </div>
                {sample && (
                  <p className="v5-notice">
                    Illustrative scenario — not actual sales or measured demand.
                  </p>
                )}
                {(() => {
                  const values = sample
                    ? [3, 5, 2, 6, 4, 7, 5, 6, 8, 5, 7, 8, 7, 9]
                    : data.series.map((d) => d.units);
                  const max = Math.max(1, ...values),
                    forecast = sample
                      ? values.slice(-7).reduce((a, b) => a + b, 0) / 7
                      : data.forecast;
                  return (
                    <>
                      <div className="v5-forecast-metrics">
                        <div>
                          <small>Recorded units (14 days)</small>
                          <b>{values.reduce((a, b) => a + b, 0)}</b>
                        </div>
                        <div>
                          <small>Next-day baseline prediction</small>
                          <b>
                            {forecast == null
                              ? "Insufficient data"
                              : Number(forecast).toFixed(1) + " units"}
                          </b>
                        </div>
                      </div>
                      <div
                        className="v5-chart"
                        role="img"
                        aria-label={"Daily units " + values.join(", ")}
                      >
                        {values.map((v, i) => (
                          <div key={i}>
                            <b>{v}</b>
                            <div
                              style={{ height: Math.max(3, (v * 145) / max) }}
                            />
                            <small>
                              {sample
                                ? "D" + (i + 1)
                                : data.series[i].day.slice(5)}
                            </small>
                          </div>
                        ))}
                      </div>
                      <p className="muted">
                        {data.method}. Forecast is an operational prototype, not
                        a medicine purchasing recommendation.
                      </p>
                    </>
                  );
                })()}
              </div>
              <div className="v5-tool-panel">
                <h2>Top collected products</h2>
                {data.top.length ? (
                  data.top.map((x) => (
                    <div className="v5-between" key={x.name}>
                      <span>{x.name}</span>
                      <b>{x.units} units</b>
                    </div>
                  ))
                ) : (
                  <p>No collected orders yet.</p>
                )}
              </div>
            </>
          )}
          {tab === "consultations" && (
            <div className="v5-tool-panel">
              <h2>Training consultation queue</h2>
              <p>No real medical service or sensitive notes are stored.</p>
              {data.length ? (
                data.map((c) => (
                  <article key={c.id} className="v5-plan-result">
                    <div className="v5-between">
                      <b>
                        Request #{c.id} · {c.topic.replaceAll("_", " ")}
                      </b>
                      <span className="v5-state">{c.state}</span>
                    </div>
                    <p>
                      {new Date(
                        c.appointment_at || c.requested_at,
                      ).toLocaleString()}
                    </p>
                    {c.state === "requested" && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () =>
                              patch(api, path + "/" + c.id, {
                                state: "confirmed",
                              }),
                            "Appointment confirmed",
                          )
                        }
                      >
                        Confirm requested time
                      </button>
                    )}
                    {c.state === "confirmed" && (
                      <button
                        className="btn"
                        onClick={() =>
                          run(
                            () =>
                              patch(api, path + "/" + c.id, {
                                state: "completed",
                              }),
                            "Training request completed",
                          )
                        }
                      >
                        Mark complete
                      </button>
                    )}
                    {["requested", "confirmed"].includes(c.state) && (
                      <button
                        className="btn secondary"
                        onClick={() =>
                          run(
                            () =>
                              patch(api, path + "/" + c.id, {
                                state: "cancelled",
                              }),
                            "Cancelled",
                          )
                        }
                      >
                        Cancel
                      </button>
                    )}
                  </article>
                ))
              ) : (
                <p>No requests.</p>
              )}
            </div>
          )}
          {tab === "movements" && (
            <div className="v5-tool-panel table-scroll">
              <h2>Available stock movements</h2>
              <p>
                All inventory quantity changes since V5 installation, including
                reservation and cancellation changes.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Change</th>
                    <th>Before</th>
                    <th>After</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((x) => (
                    <tr key={x.id}>
                      <td>{x.name}</td>
                      <td>
                        {x.delta > 0 ? "+" : ""}
                        {x.delta}
                      </td>
                      <td>{x.before_qty}</td>
                      <td>{x.after_qty}</td>
                      <td>{new Date(x.at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!data.length && <p>No changes recorded.</p>}
            </div>
          )}
          {tab === "reconcile" && (
            <div className="v5-tool-panel table-scroll">
              <h2>Batch variance and expiry review</h2>
              <p>
                Compare the independent batch register against
                available-to-promise inventory. Review discrepancies and
                earliest expiry before making authorized stock corrections. The
                system does not automatically dispense any stock.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Available</th>
                    <th>Unexpired batches</th>
                    <th>Expired</th>
                    <th>Variance</th>
                    <th>Earliest expiry</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((x) => (
                    <tr key={x.id}>
                      <td>{x.name}</td>
                      <td>{x.available}</td>
                      <td>{x.unexpired_batch_units}</td>
                      <td>{x.expired_units}</td>
                      <td>{x.unexpired_batch_units - x.available}</td>
                      <td>{x.next_expiry || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === "suppliers" && (
            <>
              <form
                className="v5-tool-panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () =>
                      post(api, path, {
                        name: form.name,
                        contact: form.contact || "",
                      }),
                    "Supplier saved",
                  );
                }}
              >
                <h2>Record a training supplier</h2>
                <label className="v5-input-label">
                  Supplier name
                  <input
                    required
                    value={form.name || ""}
                    onChange={(e) => change("name", e.target.value)}
                  />
                </label>
                <label className="v5-input-label">
                  Reference/contact (optional)
                  <input
                    value={form.contact || ""}
                    onChange={(e) => change("contact", e.target.value)}
                  />
                </label>
                <button className="btn" disabled={busy}>
                  Save supplier
                </button>
              </form>
              <form
                className="v5-tool-panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    () =>
                      post(api, "/v5/owner/purchase-plans", {
                        supplier_id: +form.supplier,
                        medicine_id: +form.product,
                        quantity: +form.quantity,
                      }),
                    "Training plan created",
                  );
                }}
              >
                <h2>Purchase planning</h2>
                <p>
                  Local record only; MedLane does not contact suppliers or place
                  orders.
                </p>
                <label className="v5-input-label">
                  Supplier
                  <select
                    value={form.supplier || ""}
                    required
                    onChange={(e) => change("supplier", e.target.value)}
                  >
                    <option value="">Choose supplier</option>
                    {data.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="v5-input-label">
                  Product
                  <ProductSelect
                    catalog={catalog}
                    value={form.product || ""}
                    onChange={(v) => change("product", v)}
                    all
                  />
                </label>
                <label className="v5-input-label">
                  Quantity
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    required
                    value={form.quantity || ""}
                    onChange={(e) => change("quantity", e.target.value)}
                  />
                </label>
                <button className="btn" disabled={busy}>
                  Create draft plan
                </button>
              </form>
              <div className="v5-tool-panel">
                <h2>Purchase plans</h2>
                {data.plans.map((p) => (
                  <article className="v5-plan-result" key={p.id}>
                    <b>
                      {p.product} × {p.quantity} · {p.supplier}
                    </b>
                    <p>{p.state}</p>
                    {p.state === "draft" && (
                      <>
                        <button
                          className="btn"
                          onClick={() =>
                            run(
                              () =>
                                patch(api, "/v5/owner/purchase-plans/" + p.id, {
                                  state: "received",
                                }),
                              "Receipt recorded; reconcile inventory separately",
                            )
                          }
                        >
                          Record received
                        </button>
                        <button
                          className="btn secondary"
                          onClick={() =>
                            run(
                              () =>
                                patch(api, "/v5/owner/purchase-plans/" + p.id, {
                                  state: "cancelled",
                                }),
                              "Cancelled",
                            )
                          }
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
export function ToolsPage({
  page,
  catalog,
  api,
  origin,
  nav,
  onDetail,
  branches,
  user,
  login,
  flash,
  logout,
}) {
  const info = {
    planner: [
      "Plan your pharmacy visit",
      "Compare several products at once to see which training store carries your complete list.",
      ShoppingBag,
    ],
    barcode: [
      "Find an exact product",
      "Scan or type a verified identifier or a MedLane training label.",
      ScanBarcode,
    ],
    alerts: [
      "Stock alerts",
      "Follow product availability changes at a training pharmacy.",
      Bell,
    ],
    consultations: [
      "Consultation requests",
      "Try a non-clinical appointment request workflow.",
      CalendarDays,
    ],
    account: [
      "Your account",
      "Manage password and recovery access.",
      ShieldCheck,
    ],
  }[page];
  const Icon = info[2];
  const props = {
    catalog,
    api,
    origin,
    nav,
    onDetail,
    branches,
    user,
    login,
    flash,
    logout,
  };
  return (
    <main className="container v5-tools-page">
      <div className="v5-page-head">
        <div className="v5-icon">
          <Icon size={27} />
        </div>
        <div>
          <h1>{info[0]}</h1>
          <p>{info[1]}</p>
        </div>
      </div>
      <nav className="v5-tool-nav">
        {[
          ["planner", "Basket planner"],
          ["barcode", "Barcode lookup"],
          ["alerts", "Stock alerts"],
          ["consultations", "Appointments"],
          ["account", "Account"],
        ].map(([k, name]) => (
          <button
            key={k}
            className={page === k ? "active" : ""}
            onClick={() => nav(k)}
          >
            {name}
          </button>
        ))}
      </nav>
      {page === "planner" ? (
        <Planner {...props} />
      ) : page === "barcode" ? (
        <Barcode {...props} />
      ) : page === "alerts" ? (
        <Alerts {...props} />
      ) : page === "consultations" ? (
        <Consultations {...props} />
      ) : (
        <Account {...props} />
      )}
    </main>
  );
}
