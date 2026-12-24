import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  X,
  Search,
  ExternalLink,
  MapPin,
  Heart,
  ArrowRight,
  Instagram,
  Facebook,
  Linkedin,
  Store,
  ArrowUpRight,
} from "lucide-react";
import { rankProducts } from "../v5/search";
import { guidance } from "./guide";
import { contact } from "./contact";
const logos = {
  Instagram,
  Facebook,
  LinkedIn: Linkedin,
  X: () => (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor">
      <path d="M2 2h6.6l5.1 7 6.1-7H22l-7.3 8.4L22 22h-6.5l-5.7-8-7 8H.6l8.2-9.4zm3 1.7 11.4 16.6H19L7.7 3.7z" />
    </svg>
  ),
};
export function Footer({ nav, owner, showGuide }) {
  return (
    <footer className="foot7">
      <div className="container">
        <section>
          <button className="brand" onClick={() => nav("home")}>
            <img width="36" src="/medlane-logo.png" alt="" />
            MedLane
          </button>
          <p>Medicine search across London.</p>
          <div className="social7">
            {Object.entries(contact.social).map(([name, url]) => {
              const Logo = logos[name];
              return url ? (
                <a
                  key={name}
                  aria-label={name}
                  href={url}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Logo size={19} />
                </a>
              ) : (
                <span
                  key={name}
                  title={name + " · profile not connected"}
                  aria-label={name + " not connected"}
                >
                  <Logo size={19} />
                </span>
              );
            })}
          </div>
        </section>
        <section>
          <b>Find and compare</b>
          <button onClick={() => nav("find")}>Find medicine</button>
          <button onClick={() => nav("planner")}>Compare a basket</button>
          <button onClick={() => nav("barcode")}>Look up a code</button>
          <button onClick={showGuide}>Product guide</button>
        </section>
        <section>
          <b>My MedLane</b>
          <button onClick={() => nav("orders")}>My orders</button>
          <button onClick={() => nav("alerts")}>Stock alerts</button>
          <button onClick={() => nav("consultations")}>Appointments</button>
          <button onClick={owner}>
            Pharmacy portal <ArrowUpRight size={15} />
          </button>
        </section>
        <section>
          <b>
            <MapPin size={18} /> Where to find us
          </b>
          <p>{contact.address || "London, United Kingdom"}</p>
          {contact.fictional && (
            <small>Fictional storefront · no walk-ins</small>
          )}
          {contact.address && contact.directions && (
            <a href={contact.directions} target="_blank" rel="noreferrer">
              Store directions ↗
            </a>
          )}
          <button className="flink" onClick={() => nav("directory")}>
            London pharmacy map <ArrowRight size={16} />
          </button>
        </section>
        <div className="legal7">
          <span>© 2026 MedLane</span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap contributors
          </a>
        </div>
      </div>
    </footer>
  );
}
export function Guide({ catalog, find, context, close }) {
  const [m, set] = useState(context || null),
    [q, query] = useState(""),
    [tab, change] = useState("uses");
  const g = m && guidance(m),
    ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current.focus();
    const k = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", k, true);
    return () => {
      window.removeEventListener("keydown", k, true);
      prev?.focus();
    };
  }, []);
  const items = rankProducts(catalog, q);
  return (
    <aside
      className="guide7"
      aria-label="Pip product guide"
      role="dialog"
      ref={ref}
      tabIndex="-1"
    >
      <header>
        <Bot size={30} />
        <div>
          <strong>Hi, I’m Pip</strong>
          <small>MedLane product guide</small>
        </div>
        <button aria-label="Close guide" onClick={close}>
          <X />
        </button>
      </header>
      <section>
        {!m ? (
          <>
            <p>
              Choose the exact pack. I can explain its usual purpose and key
              precautions.
            </p>
            <label>
              <Search size={18} />
              <input
                type="search"
                aria-label="Search guide"
                placeholder="Product or ingredient"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
            </label>
            {items.length ? (
              items.map((x) => (
                <button
                  key={x.id}
                  className="choice7"
                  onClick={() => {
                    set(x);
                    change("uses");
                  }}
                >
                  <img src={x.image_path} alt="" />
                  <span>
                    {x.name}
                    <small>
                      {x.category} {x.strength !== "—" && "· " + x.strength}
                    </small>
                  </span>
                </button>
              ))
            ) : (
              <p>No exact match. Check the strength or try a brand name.</p>
            )}
          </>
        ) : (
          <>
            <button className="change7" onClick={() => set(null)}>
              ← Choose a different pack
            </button>
            <div className="choice7">
              <img src={m.image_path} alt="" />
              <strong>{m.name}</strong>
            </div>
            {g ? (
              <>
                <div className="topics7">
                  {Object.entries({
                    uses: "What is it for?",
                    check: "Who should avoid it?",
                    pregnancy: "Pregnancy & breastfeeding",
                  }).map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={tab === id}
                      onClick={() => change(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p aria-live="polite" className="reply7">
                  {g[tab]}
                </p>
                <small>
                  General information only. Avoid if allergic to any ingredient.
                  Check the full label and ask a pharmacist about your
                  situation.
                </small>
                <a href={g.url} target="_blank" rel="noreferrer">
                  {g.medical
                    ? g.url.includes("nhs.uk")
                      ? "NHS ingredient guide"
                      : "eMC medicine information"
                    : "Product information"}{" "}
                  <ExternalLink size={14} />
                </a>
              </>
            ) : (
              <p>
                Please check the leaflet or ask a pharmacist about this product.
              </p>
            )}
            <button
              className="btn"
              onClick={() => {
                close();
                find(m);
              }}
            >
              <MapPin size={16} />
              Find nearby
            </button>
          </>
        )}
      </section>
      <div className="urgent7">
        In the UK, call 999 for severe breathing problems or throat swelling.
        For urgent advice, call 111.
      </div>
    </aside>
  );
}
