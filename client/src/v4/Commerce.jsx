import React, { useState, useEffect, useRef } from "react";
import {
  ShoppingBag,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Check,
  Clock,
  CreditCard,
  Smartphone,
  Package,
  Trash2,
  ChevronLeft,
} from "lucide-react";
import { money, photo } from "./Storefront";
const methods = [
  ["visa", "VISA", "Card payment"],
  ["mastercard", "Mastercard", "Card payment"],
  ["alipay", "Alipay", "Wallet QR"],
  ["wechat", "WeChat Pay", "Wallet QR"],
  ["collect", "On collection", "Reserve first"],
];
const status = (s) => s.replaceAll("_", " ");
const post = (api, path, data) =>
  api(path, { method: "POST", body: JSON.stringify(data || {}) });
export function Payment({ order, api, onChange }) {
  const [payment, setPayment] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const launch = async () => {
    setBusy(true);
    setError("");
    try {
      const p = await post(api, "/v4/orders/" + order.id + "/payment");
      if (p.provider === "stripe_test") {
        const u = new URL(p.url);
        if (u.protocol !== "https:" || u.hostname !== "checkout.stripe.com")
          throw Error("Unexpected checkout destination.");
        window.location.assign(u.href);
      } else setPayment(p);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const o = await post(api, "/v4/orders/" + order.id + "/demo-confirm");
      onChange(o);
      setPayment(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="v4-payment-panel">
      <div className="v4-safe">
        <ShieldCheck size={19} /> Sandbox · no money will be charged
      </div>
      <h3>{methods.find((m) => m[0] === order.method)?.[1]} payment</h3>
      {error && <p className="error">{error}</p>}
      {!payment ? (
        <button className="btn" disabled={busy} onClick={launch}>
          {busy ? "Preparing…" : "Continue to test payment"}{" "}
          <ArrowRight size={17} />
        </button>
      ) : (
        <>
          <p>
            {payment.qr
              ? "Demonstration QR — it encodes a test order reference, not an Alipay or WeChat payment address. Do not scan it with a banking app."
              : "Classroom card simulation. No card details are requested or stored."}
          </p>
          {payment.qr && (
            <img
              className="v4-qr"
              src={payment.qr}
              alt="Non-payable demonstration QR code"
            />
          )}
          <b>{money(order.total_pence)}</b>
          <button className="btn" disabled={busy} onClick={confirm}>
            <Check size={17} /> Simulate payment confirmation
          </button>
        </>
      )}
    </div>
  );
}
export function Checkout({
  basket,
  setBasket,
  shop,
  catalog,
  user,
  login,
  api,
  clear,
  onOrder,
  nav,
}) {
  const [method, setMethod] = useState("visa"),
    [ack, setAck] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [order, setOrder] = useState(null);
  const request = useRef(
    crypto.randomUUID?.() || Date.now() + "-" + Math.random(),
  );
  const lines = Object.entries(basket)
    .map(([id, qty]) => ({
      m: catalog.find((m) => m.id === +id),
      offer: shop?.offers?.find((o) => o.medicine_id === +id),
      qty,
    }))
    .filter((x) => x.m);
  const total = lines.reduce(
      (n, x) => n + (x.offer?.price_pence ?? x.m.reference_price_pence) * x.qty,
      0,
    ),
    med = lines.some((x) => x.m.commerce_kind === "gsl");
  const update = (id, n) => {
    setBasket((b) => {
      const next = { ...b };
      if (n <= 0) delete next[id];
      else next[id] = n;
      return next;
    });
    request.current = crypto.randomUUID?.() || Date.now() + "-" + Math.random();
  };
  const submit = async () => {
    if (!user) return login();
    if (user.role !== "customer") {
      setError("Sign in with a customer account to checkout.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const o = await post(api, "/v4/orders", {
        pharmacy_id: shop.branches[0].id,
        method,
        items: lines.map((x) => ({ medicine_id: x.m.id, quantity: x.qty })),
        request_id: request.current,
        acknowledge: ack,
      });
      setOrder(o);
      clear();
      onOrder();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  if (order)
    return (
      <main className="container v4-checkout">
        <div className="v4-order-result">
          <div className="v4-order-icon">
            <Check />
          </div>
          <h1>
            {order.status === "awaiting_payment"
              ? "Your order is reserved"
              : "Training order recorded"}
          </h1>
          <p>
            {order.id} · {money(order.total_pence)} · {status(order.status)}
          </p>
          {order.status === "awaiting_payment" ? (
            <Payment order={order} api={api} onChange={setOrder} />
          ) : (
            <p>
              No real payment or medicine collection will take place. Follow the
              status in My orders.
            </p>
          )}
          <button className="btn secondary" onClick={() => nav("orders")}>
            View my orders <ArrowRight size={17} />
          </button>
        </div>
      </main>
    );
  return (
    <main className="container v4-checkout">
      <button className="v4-text-button" onClick={() => nav("catalog")}>
        <ChevronLeft size={17} /> Continue browsing
      </button>
      <h1>
        Your basket <span className="v4-count">{lines.length}</span>
      </h1>
      <p className="muted">
        Training store checkout · no real purchases or delivery
      </p>
      {!lines.length ? (
        <div className="v4-empty-bag">
          <ShoppingBag size={44} />
          <h2>Your basket is empty</h2>
          <p>Browse everyday essentials in the training store.</p>
          <button className="btn" onClick={() => nav("catalog")}>
            Browse products
          </button>
        </div>
      ) : (
        <div className="v4-checkout-grid">
          <section>
            <div className="v4-checkout-card">
              <h2>
                <MapPin size={21} /> Collection store
              </h2>
              <b>{shop?.branches?.[0]?.name || "Loading…"}</b>
              <p>{shop?.branches?.[0]?.address}</p>
            </div>
            <div className="v4-checkout-card">
              <h2>Items in your basket</h2>
              {lines.map(({ m, offer, qty }) => (
                <div className="v4-basket-line" key={m.id}>
                  {photo(m)}
                  <div>
                    <b>{m.name}</b>
                    <small>
                      {offer
                        ? money(offer.price_pence) + " / pack"
                        : "Unavailable"}
                    </small>
                    <div className="v4-quantity">
                      <button
                        onClick={() => update(m.id, qty - 1)}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span>{qty}</span>
                      <button
                        disabled={
                          qty >=
                          Math.min(
                            offer?.quantity || 0,
                            m.commerce_kind === "gsl" ? 1 : 5,
                          )
                        }
                        onClick={() => update(m.id, qty + 1)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <strong>
                    {money(
                      (offer?.price_pence ?? m.reference_price_pence) * qty,
                    )}
                  </strong>
                  <button
                    className="icon-btn"
                    onClick={() => update(m.id, 0)}
                    aria-label="Remove item"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </div>
            <div className="v4-checkout-card">
              <h2>
                <CreditCard size={21} /> Payment method
              </h2>
              <div className="v4-payment-options">
                {methods.map(([k, a, b]) => (
                  <label className={method === k ? "active" : ""} key={k}>
                    <input
                      type="radio"
                      name="method"
                      checked={method === k}
                      onChange={() => setMethod(k)}
                    />
                    <div className={"v4-payment-brand " + k}>
                      {k === "mastercard" ? (
                        <span className="v4-mastercard">
                          <i />
                          <i />
                        </span>
                      ) : k === "alipay" || k === "wechat" ? (
                        <Smartphone size={23} />
                      ) : k === "visa" ? (
                        <CreditCard size={23} />
                      ) : (
                        <Package size={23} />
                      )}
                    </div>
                    <div>
                      <b>{a}</b>
                      <small>{b}</small>
                    </div>
                  </label>
                ))}
              </div>
              <p className="muted">
                Demo wallet QR codes are non-payable. Approved Stripe test
                configuration is optional and accepts only eligible non-medicine
                items.
              </p>
            </div>
          </section>
          <aside className="v4-checkout-card v4-summary">
            <h2>Order summary</h2>
            <div>
              <span>Subtotal</span>
              <b>{money(total)}</b>
            </div>
            <div>
              <span>Collection</span>
              <b>Free</b>
            </div>
            <div className="v4-total">
              <b>Total (test)</b>
              <strong>{money(total)}</strong>
            </div>
            {med && (
              <label className="v4-ack">
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />{" "}
                I have read the pack label and understand this is a one-pack
                training demonstration, not a medicine supply.
              </label>
            )}
            <button
              className="btn"
              disabled={
                busy ||
                !shop?.branches?.length ||
                lines.some((x) => !x.offer || x.qty > x.offer.quantity) ||
                (med && !ack)
              }
              onClick={submit}
            >
              {busy
                ? "Creating order…"
                : !user
                  ? "Sign in to continue"
                  : method === "collect"
                    ? "Request collection"
                    : "Place test order"}{" "}
              <ArrowRight size={18} />
            </button>
            {error && <p className="error">{error}</p>}
            <p className="v4-safe">
              <ShieldCheck size={17} /> Server-validated prices and stock
            </p>
            <p className="muted">
              No actual sale, charge or dispensing. Unpaid demo reservations
              expire automatically.
            </p>
          </aside>
        </div>
      )}
    </main>
  );
}
export function Orders({ api, user, login, nav }) {
  const [orders, setOrders] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    api("/v4/orders")
      .then(setOrders)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (user) load();
  }, [user]);
  const change = (o) => setOrders((a) => a.map((x) => (x.id === o.id ? o : x)));
  return (
    <main className="container v4-checkout">
      <h1>My orders</h1>
      <p className="muted">
        Track your training collection requests and test payment status.
      </p>
      {!user ? (
        <button className="btn" onClick={login}>
          Sign in
        </button>
      ) : (
        <>
          <button className="v4-text-button" onClick={load}>
            Refresh orders
          </button>
          {error && <p className="error">{error}</p>}
          {loading ? (
            <p>Loading orders…</p>
          ) : !orders.length ? (
            <div className="empty">
              No orders yet.{" "}
              <button className="v4-text-button" onClick={() => nav("catalog")}>
                Browse products
              </button>
            </div>
          ) : (
            orders.map((o) => (
              <article className="v4-checkout-card v4-order-card" key={o.id}>
                <div className="v4-order-head">
                  <div>
                    <b>{o.id}</b>
                    <small>
                      {new Date(o.created_at).toLocaleString("en-GB")}
                    </small>
                  </div>
                  <span className="tag">{status(o.status)}</span>
                  <strong>{money(o.total_pence)}</strong>
                </div>
                {o.items.map((i) => (
                  <div className="v4-order-item" key={i.medicine_id}>
                    <img src={i.image_path} alt="" />
                    <span>
                      {i.name || i.product_name} × {i.quantity}
                    </span>
                    <b>{money(i.unit_price_pence * i.quantity)}</b>
                  </div>
                ))}
                <p>Payment: {status(o.payment_status)} · Training order</p>
                <button
                  className="v5-text-link"
                  onClick={async () => {
                    try {
                      const r = await api("/v5/orders/" + o.id + "/receipt");
                      const receipt = [
                        "MEDLANE TRAINING RECEIPT — NO REAL PAYMENT",
                        r.order,
                        r.pharmacy,
                        r.created_at,
                        "Status: " + r.status,
                        "Payment: " + r.payment_status,
                        ...r.items.map(
                          (i) =>
                            i.quantity +
                            " × " +
                            i.name +
                            " — " +
                            money(i.unit_price_pence * i.quantity),
                        ),
                        "Total (test): " + money(r.total_pence),
                      ].join("\n");
                      const url = URL.createObjectURL(
                        new Blob([receipt], { type: "text/plain" }),
                      );
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = r.order + "-training-receipt.txt";
                      a.click();
                      URL.revokeObjectURL(url);
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  Download training receipt
                </button>
                {o.status === "ready" && (
                  <div className="v4-safe">
                    Pickup code: <b>{o.pickup_code}</b>
                  </div>
                )}
                {o.status === "awaiting_payment" && (
                  <Payment order={o} api={api} onChange={change} />
                )}{" "}
                {["awaiting_payment", "requested", "paid"].includes(o.status) &&
                  o.provider === "demo" && (
                    <button
                      className="v4-text-button"
                      onClick={async () => {
                        if (window.confirm("Cancel this training order?"))
                          try {
                            change(
                              await post(api, "/v4/orders/" + o.id + "/cancel"),
                            );
                          } catch (e) {
                            setError(e.message);
                          }
                      }}
                    >
                      Cancel order
                    </button>
                  )}
              </article>
            ))
          )}
        </>
      )}
    </main>
  );
}
