import React, { useState, useEffect } from "react";
import {
  Package,
  ShoppingBag,
  ShieldCheck,
  RefreshCw,
  Clock,
  Settings,
  Check,
  Trash2,
  Download,
  Upload,
  Key,
  ExternalLink,
} from "lucide-react";
import { money } from "./Storefront";
const titles = {
  overview: "Business overview",
  orders: "Collection orders",
  batches: "Batches & expiry",
  sync: "Inventory integration",
  branding: "Store branding",
  security: "Account security",
  team: "Team access",
  exceptions: "Holiday hours",
};
export { titles };
const write = (api, url, method, body) =>
  api(url, { method, body: JSON.stringify(body) });
export function BusinessPanel({ tab, api, catalog, flash, onUpdated }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [form, setForm] = useState({}),
    [key, setKey] = useState(""),
    [qr, setQr] = useState(null),
    [csv, setCsv] = useState("medicine_id,price_pence,quantity\n");
  const path = "/v4/owner/" + ({ overview: "summary" }[tab] || tab);
  const load = () => {
    setError("");
    api(path)
      .then((d) => {
        setData(d);
        if (tab === "branding") setForm(d);
      })
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    setData(null);
    setForm({});
    setQr(null);
    setKey("");
    load();
  }, [tab]);
  const change = (k, v) => setForm((s) => ({ ...s, [k]: v }));
  const action = async (url, method, body, msg = "Saved") => {
    setBusy(true);
    setError("");
    try {
      const d = await write(api, url, method, body);
      flash(msg);
      load();
      onUpdated?.();
      return d;
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e, fn) => {
    e.preventDefault();
    fn();
  };
  const rows = () => {
    let s = csv.trim();
    if (s.startsWith("[")) return JSON.parse(s);
    let lines = s.split(/\r?\n/);
    if (lines[0].trim() !== "medicine_id,price_pence,quantity")
      throw Error("Use header medicine_id,price_pence,quantity.");
    return lines
      .slice(1)
      .filter(Boolean)
      .map((l) => {
        let a = l.split(",");
        if (a.length !== 3 || a.some((x) => !/^\d+$/.test(x.trim())))
          throw Error("Each row must have three integers.");
        return { medicine_id: +a[0], price_pence: +a[1], quantity: +a[2] };
      });
  };
  const download = () => {
    const s =
      "medicine_id,price_pence,quantity\n" +
      catalog
        .map((m) => m.id + "," + m.reference_price_pence + ",0")
        .join("\n");
    const u = URL.createObjectURL(new Blob([s], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = u;
    a.download = "medlane-inventory-template.csv";
    a.click();
    URL.revokeObjectURL(u);
  };
  return (
    <div className="v4-business">
      {error && <p className="error">{error}</p>}
      {!data ? (
        <p>Loading workspace…</p>
      ) : (
        <>
          {tab === "overview" && (
            <>
              <div className="v4-business-hero">
                <div>
                  <span>TRAINING WORKSPACE</span>
                  <h2>{data.organization.name}</h2>
                  <p>
                    {data.pharmacy.name} · {data.pharmacy.address}
                  </p>
                </div>
                <a className="btn" href={"/?shop=" + data.organization.slug}>
                  View storefront <ExternalLink size={16} />
                </a>
              </div>
              <div className="v4-metrics">
                {[
                  ["Listed products", data.products, Package],
                  ["Available packs", data.units, Package],
                  ["Low stock", data.low_stock, Clock],
                  ["Pending collection", data.pending, ShoppingBag],
                  [
                    "Test payment value",
                    money(data.sandbox_value),
                    ShieldCheck,
                  ],
                  ["Expiry within 90 days", data.expiring_batches, Clock],
                ].map(([name, value, Icon]) => (
                  <div key={name}>
                    <Icon size={22} />
                    <small>{name}</small>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
              <div className="owner-panel v4-activity">
                <h2>Collection activity</h2>
                <p className="muted">
                  Actual training requests created over the past seven days.
                </p>
                <div className="v4-bars">
                  {data.days.map((d) => (
                    <div key={d.day}>
                      <b>{d.total}</b>
                      <div
                        style={{
                          height: Math.max(
                            3,
                            (120 * d.total) /
                              Math.max(1, ...data.days.map((x) => x.total)),
                          ),
                        }}
                      />
                      <small>
                        {new Date(d.day + "T12:00:00Z").toLocaleDateString(
                          "en-GB",
                          { weekday: "short" },
                        )}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
              <div className="owner-panel">
                <h2>Inventory integration</h2>
                <p>
                  {data.last_sync
                    ? data.last_sync.rows_count +
                      " rows synced · " +
                      new Date(data.last_sync.timestamp).toLocaleString()
                    : "No external or bulk synchronization yet."}
                </p>
                <p>Sandbox data only · no authorized pharmacy connection.</p>
              </div>
            </>
          )}
          {tab === "orders" && (
            <>
              {!data.length ? (
                <div className="empty">
                  No training orders at this branch yet.
                </div>
              ) : (
                data.map((o) => (
                  <article key={o.id} className="owner-panel v4-staff-order">
                    <div className="v4-order-head">
                      <div>
                        <b>{o.id}</b>
                        <small>{new Date(o.created_at).toLocaleString()}</small>
                      </div>
                      <span className="tag">
                        {o.status.replaceAll("_", " ")}
                      </span>
                      <b>{money(o.total_pence)}</b>
                    </div>
                    {o.items.map((i) => (
                      <p key={i.medicine_id}>
                        {i.name} × {i.quantity}
                      </p>
                    ))}
                    <p>Payment: {o.payment_status.replaceAll("_", " ")}</p>
                    <div className="v4-inline-actions">
                      {["requested", "paid"].includes(o.status) && (
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            action(
                              path + "/" + o.id,
                              "PATCH",
                              { action: "ready" },
                              "Ready for collection",
                            )
                          }
                        >
                          Mark ready
                        </button>
                      )}
                      {o.status === "ready" && (
                        <form
                          onSubmit={(e) =>
                            submit(e, () =>
                              action(
                                path + "/" + o.id,
                                "PATCH",
                                { action: "collect", code: form[o.id] },
                                "Collected",
                              ),
                            )
                          }
                        >
                          <input
                            placeholder="Customer pickup code"
                            required
                            value={form[o.id] || ""}
                            onChange={(e) => change(o.id, e.target.value)}
                          />
                          <button className="btn" disabled={busy}>
                            Confirm collection
                          </button>
                        </form>
                      )}
                      {o.provider === "demo" &&
                        [
                          "requested",
                          "awaiting_payment",
                          "paid",
                          "ready",
                        ].includes(o.status) && (
                          <button
                            className="subtle"
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Cancel order and restore available units?",
                                )
                              )
                                action(
                                  path + "/" + o.id,
                                  "PATCH",
                                  { action: "cancel" },
                                  "Cancelled",
                                );
                            }}
                          >
                            Cancel
                          </button>
                        )}
                    </div>
                  </article>
                ))
              )}
            </>
          )}
          {tab === "batches" && (
            <>
              <div className="owner-panel">
                <h2>Record a stock batch</h2>
                <p className="muted">
                  Batch register is informational, separate from
                  available-for-sale quantities.
                </p>
                <form
                  className="v4-business-form"
                  onSubmit={(e) =>
                    submit(e, () =>
                      action(path, "PUT", {
                        medicine_id: +form.medicine_id,
                        batch_code: form.batch_code,
                        expiry_date: form.expiry_date,
                        quantity: +form.quantity,
                      }),
                    )
                  }
                >
                  <label>
                    Product
                    <select
                      required
                      value={form.medicine_id || ""}
                      onChange={(e) => change("medicine_id", e.target.value)}
                    >
                      <option value="">Select product</option>
                      {catalog.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Batch code
                    <input
                      required
                      value={form.batch_code || ""}
                      onChange={(e) => change("batch_code", e.target.value)}
                    />
                  </label>
                  <label>
                    Expiry date
                    <input
                      type="date"
                      required
                      value={form.expiry_date || ""}
                      onChange={(e) => change("expiry_date", e.target.value)}
                    />
                  </label>
                  <label>
                    Quantity
                    <input
                      required
                      min="0"
                      type="number"
                      value={form.quantity ?? ""}
                      onChange={(e) => change("quantity", e.target.value)}
                    />
                  </label>
                  <button className="btn" disabled={busy}>
                    Save batch
                  </button>
                </form>
              </div>
              <div className="owner-panel table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Batch</th>
                      <th>Expiry</th>
                      <th>Units</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((b) => (
                      <tr key={b.id}>
                        <td>{b.name}</td>
                        <td>{b.batch_code}</td>
                        <td>{b.expiry_date}</td>
                        <td>{b.quantity}</td>
                        <td>
                          <button
                            className="subtle"
                            onClick={() => {
                              if (window.confirm("Delete batch record?"))
                                action(path + "/" + b.id, "DELETE", {});
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {tab === "sync" && (
            <>
              <div className="owner-panel">
                <h2>Bulk stock and price update</h2>
                <p>
                  Upload CSV or paste JSON. Every row is validated before the
                  entire update is committed. Quantities must be
                  available-to-promise, excluding reservations.
                </p>
                <button className="subtle" onClick={download}>
                  <Download size={17} /> Download template (zero quantity
                  placeholders)
                </button>
                <label className="v4-upload">
                  <Upload size={18} /> Select CSV or JSON
                  <input
                    type="file"
                    accept=".csv,.json"
                    onChange={async (e) => {
                      const f = e.target.files[0];
                      if (f && f.size <= 256000) setCsv(await f.text());
                      else setError("Choose a file under 256 KB.");
                    }}
                  />
                </label>
                <textarea
                  className="v4-csv"
                  value={csv}
                  onChange={(e) => setCsv(e.target.value)}
                  rows={7}
                />
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    try {
                      const r = rows();
                      if (
                        window.confirm(
                          "Replace available quantities and prices for " +
                            r.length +
                            " products?",
                        )
                      )
                        action(
                          "/v4/owner/import",
                          "POST",
                          { rows: r },
                          "Inventory imported",
                        );
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  Validate & import
                </button>
              </div>
              <div className="owner-panel">
                <h2>
                  <Key size={20} /> Branch integration key
                </h2>
                <p>
                  {data.configured
                    ? "An API key is configured. Rotate it to replace the existing key."
                    : "No integration key configured."}
                </p>
                <div className="v4-inline-actions">
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        !data.configured ||
                        window.confirm("Rotate existing key?")
                      ) {
                        const d = await action(
                          "/v4/owner/sync-key",
                          "POST",
                          {},
                          "Key created",
                        );
                        if (d) setKey(d.key);
                      }
                    }}
                  >
                    {data.configured ? "Rotate key" : "Create key"}
                  </button>
                  {data.configured && (
                    <button
                      className="subtle"
                      onClick={() =>
                        action(
                          "/v4/owner/sync-key",
                          "DELETE",
                          {},
                          "Key revoked",
                        )
                      }
                    >
                      Revoke
                    </button>
                  )}
                </div>
                {key && (
                  <p className="v4-key">
                    Copy once: <code>{key}</code>
                  </p>
                )}
                <p>
                  <code>POST /api/v4/inventory/sync</code> · header{" "}
                  <code>x-medlane-sync-key</code> · JSON {"{ rows: [...] }"}
                </p>
              </div>
              <div className="owner-panel">
                <h2>Sync history</h2>
                {data.runs.length ? (
                  data.runs.map((r) => (
                    <p key={r.id}>
                      {r.source} · {r.rows_count} rows · {r.status} ·{" "}
                      {new Date(r.timestamp).toLocaleString()}
                    </p>
                  ))
                ) : (
                  <p>No sync history.</p>
                )}
              </div>
            </>
          )}
          {tab === "branding" && (
            <div className="owner-panel">
              <h2>Customize your storefront</h2>
              <form
                className="v4-business-form"
                onSubmit={(e) =>
                  submit(e, () =>
                    action(path, "PUT", form, "Store branding saved"),
                  )
                }
              >
                <label>
                  Store name
                  <input
                    required
                    value={form.name || ""}
                    onChange={(e) => change("name", e.target.value)}
                  />
                </label>
                <label>
                  Accent colour
                  <input
                    type="color"
                    value={form.accent || "#087f76"}
                    onChange={(e) => change("accent", e.target.value)}
                  />
                </label>
                <label>
                  Tagline
                  <input
                    value={form.tagline || ""}
                    onChange={(e) => change("tagline", e.target.value)}
                  />
                </label>
                <button className="btn" disabled={busy}>
                  Save branding
                </button>
              </form>
              <div
                className="v4-brand-preview"
                style={{ background: form.accent }}
              >
                <h2>{form.name}</h2>
                <p>{form.tagline}</p>
                <a
                  href={"/?shop=" + data.slug}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open storefront ↗
                </a>
              </div>
            </div>
          )}
          {tab === "exceptions" && (
            <>
              <div className="owner-panel">
                <h2>Holiday and exception schedule</h2>
                <form
                  className="v4-business-form"
                  onSubmit={(e) =>
                    submit(e, () => {
                      const minutes = (s) => {
                        const [h, m] = s.split(":").map(Number);
                        return h * 60 + m;
                      };
                      action(path, "PUT", {
                        date: form.date,
                        label: form.label,
                        is_closed: form.closed ?? true,
                        opens: minutes(form.opens || "09:00"),
                        closes: minutes(form.closes || "18:00"),
                      });
                    })
                  }
                >
                  <label>
                    Date
                    <input
                      type="date"
                      required
                      value={form.date || ""}
                      onChange={(e) => change("date", e.target.value)}
                    />
                  </label>
                  <label>
                    Reason
                    <input
                      required
                      value={form.label || ""}
                      onChange={(e) => change("label", e.target.value)}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.closed ?? true}
                      onChange={(e) => change("closed", e.target.checked)}
                    />{" "}
                    Closed all day
                  </label>
                  {form.closed === false && (
                    <>
                      <label>
                        Opens
                        <input
                          type="time"
                          value={form.opens || "09:00"}
                          onChange={(e) => change("opens", e.target.value)}
                        />
                      </label>
                      <label>
                        Closes
                        <input
                          type="time"
                          value={form.closes || "18:00"}
                          onChange={(e) => change("closes", e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  <button className="btn">Save exception</button>
                </form>
              </div>
              <div className="owner-panel">
                {data.map((x) => (
                  <p key={x.date}>
                    {x.date} · {x.label} ·{" "}
                    {x.is_closed ? "Closed" : "Special hours"}
                  </p>
                ))}
              </div>
            </>
          )}
          {tab === "security" && (
            <div className="owner-panel">
              <h2>Authenticator verification</h2>
              <p>
                Two-step sign-in with a time-based one-time code. Keep access to
                your authenticator; recovery is not included in this classroom
                build.
              </p>
              <p className="tag">{data.enabled ? "Enabled" : "Not enabled"}</p>
              {!data.enabled && !qr && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    const d = await action(
                      path + "/setup",
                      "POST",
                      {},
                      "Authenticator setup started",
                    );
                    if (d) setQr(d);
                  }}
                >
                  Set up authenticator
                </button>
              )}
              {qr && !data.enabled && (
                <>
                  <img
                    className="v4-qr"
                    src={qr.qr}
                    alt="Authenticator setup QR"
                  />
                  <p className="v4-key">Manual key: {qr.manual_key}</p>
                </>
              )}
              {(data.enabled || qr) && (
                <form
                  className="v4-business-form"
                  onSubmit={(e) =>
                    submit(e, async () => {
                      if (
                        await action(
                          path + (data.enabled ? "/disable" : "/enable"),
                          "POST",
                          { code: form.code },
                          data.enabled ? "Disabled" : "Enabled",
                        )
                      ) {
                        setQr(null);
                        setForm({});
                      }
                    })
                  }
                >
                  <label>
                    Six digit code
                    <input
                      required
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      value={form.code || ""}
                      onChange={(e) => change("code", e.target.value)}
                    />
                  </label>
                  <button className="btn" disabled={busy}>
                    {data.enabled
                      ? "Disable verification"
                      : "Enable verification"}
                  </button>
                </form>
              )}
            </div>
          )}
          {tab === "team" && (
            <div className="owner-panel">
              <h2>Organization members</h2>
              <p>
                Only accounts assigned to this organization and branch have
                access. Organization owners may create or revoke a new manager
                account; no email invitation is sent.
              </p>
              {data.map((u) => (
                <div className="v4-inline-actions" key={u.id}>
                  <p>
                    {u.email} · <b>{u.role}</b>
                  </p>
                  {u.role === "manager" && (
                    <button
                      className="subtle"
                      onClick={() => {
                        if (window.confirm("Revoke manager access?"))
                          action(
                            path + "/" + u.id,
                            "DELETE",
                            {},
                            "Access revoked",
                          );
                      }}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
              <h2>Create training manager</h2>
              <form
                className="v4-business-form"
                onSubmit={(e) =>
                  submit(e, async () => {
                    const d = await action(
                      path,
                      "POST",
                      { email: form.email, password: form.password },
                      "Manager created",
                    );
                    if (d) setForm({});
                  })
                }
              >
                <label>
                  New account email
                  <input
                    type="email"
                    required
                    value={form.email || ""}
                    onChange={(e) => change("email", e.target.value)}
                  />
                </label>
                <label>
                  Temporary password (12+ characters)
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={72}
                    autoComplete="new-password"
                    value={form.password || ""}
                    onChange={(e) => change("password", e.target.value)}
                  />
                </label>
                <button className="btn" disabled={busy}>
                  Create manager
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
