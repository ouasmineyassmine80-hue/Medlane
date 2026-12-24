import React, { useRef, useEffect, useState } from "react";
import L from "leaflet";
import { clock, openAt, trip } from "../v7/visit";
import {
  Crosshair,
  Maximize2,
  Minimize2,
  Radius,
  Phone,
  Heart,
  ArrowUpRight,
  X,
  MapPin,
} from "lucide-react";

// Bin only visible locations, in screen pixels. Selected locations stay individually selectable.
function groupsInView(map, points, selected) {
  const bins = [],
    bounds = map.getBounds().pad(0.1);
  const zoom = map.getZoom(),
    spacing = zoom < 14 ? 59 : 39;
  for (const p of points) {
    if (!bounds.contains([p.lat, p.lng])) continue;
    const xy = map.project([p.lat, p.lng]);
    const group =
      zoom < 17 &&
      p.id !== selected &&
      bins.find(
        (b) => b.rows[0].id !== selected && b.xy.distanceTo(xy) < spacing,
      );
    if (group) group.rows.push(p);
    else bins.push({ xy, rows: [p] });
  }
  return bins.map((bin) => bin.rows);
}

export function LondonMap({
  follow,
  points,
  origin,
  active,
  onSelect,
  onMapSearch,
  details,
  favorites,
  save,
}) {
  const host = useRef(null),
    map = useRef(),
    layer = useRef();
  const [expanded, expand] = useState(false),
    [ring, setRing] = useState(false);
  const [count, setCount] = useState(0);
  const [pick, setPick] = useState(false);
  const selected = points.find((p) => p.id === active);
  const [route, setRoute] = useState(null),
    [show, setShow] = useState(false),
    [price, prices] = useState(false);
  const run = useRef(0);
  const canPrice = points.some((x) => x.price_pence !== undefined);
  const showPrice = price && canPrice;
  const plan = async (mode) => {
    const current = ++run.current;
    setRoute({ pending: true });
    try {
      const res = await fetch(
        "/api/v7/route/" +
          selected.id +
          "?" +
          new URLSearchParams({ lat: origin.lat, lng: origin.lng, mode }),
      );
      const r = await res.json();
      if (!res.ok) throw Error(r.error);
      const at = clock(new Date(Date.now() + r.seconds * 1000));
      if (run.current === current)
        setRoute({ ...r, mode, at, open: openAt(selected, at) });
    } catch (e) {
      if (run.current === current) setRoute({ error: e.message });
    }
  };
  useEffect(() => {
    setRoute(null);
    setShow(false);
    return () => {
      run.current++;
    };
  }, [selected?.id, origin]);
  useEffect(() => {
    if (!route?.line) return;
    const m = map.current,
      line = L.polyline(route.line, {
        color: "#325adc",
        weight: 5,
        opacity: 0.87,
      }).addTo(m);
    m.fitBounds(line.getBounds(), {
      paddingTopLeft: [35, 45],
      paddingBottomRight: [35, Math.min(245, m.getSize().y * 0.5)],
      maxZoom: 16,
      animate: false,
    });
    return () => line.remove();
  }, [route]);
  const actions = useRef();
  actions.current = { onSelect, onMapSearch, pick };
  useEffect(() => {
    const m = (map.current = L.map(host.current, {
      zoomControl: false,
      scrollWheelZoom: false,
      minZoom: 10,
      maxZoom: 18,
      maxBounds: [
        [51.25, -0.54],
        [51.7, 0.35],
      ],
      maxBoundsViscosity: 1,
    }).setView([51.5074, -0.1278], 14));
    L.tileLayer("/map/{z}/{x}/{y}.png", {
      maxNativeZoom: 15,
      maxZoom: 18,
      noWrap: true,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
    }).addTo(m);
    m.attributionControl.setPrefix(false);
    L.control.zoom({ position: "topright" }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("click", ({ latlng }) => {
      if (actions.current.pick) {
        actions.current.onMapSearch({
          name: "Dropped pin",
          lat: latlng.lat,
          lng: latlng.lng,
        });
        setPick(false);
      } else actions.current.onSelect(null);
    });
    const observer = new ResizeObserver(() => m.invalidateSize({ pan: false }));
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    m.setView([origin.lat, origin.lng], Math.max(13, m.getZoom()), {
      animate: false,
    });
  }, [origin]);
  useEffect(() => {
    if (!follow || !points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.current.fitBounds(bounds, {
      padding: [40, 40],
      maxZoom: 15,
      animate: false,
    });
  }, [follow, points]);
  useEffect(() => {
    if (selected)
      map.current.panTo([selected.lat, selected.lng], {
        animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
  }, [selected?.id]);
  useEffect(() => {
    if (!expanded) return;
    const escape = (e) => {
      if (e.key === "Escape") expand(false);
    };
    document.addEventListener("keydown", escape);
    document.body.style.overflow = "hidden";
    map.current.scrollWheelZoom.enable();
    return () => {
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = "";
      map.current.scrollWheelZoom.disable();
    };
  }, [expanded]);
  useEffect(() => {
    const m = map.current,
      g = layer.current;
    const positions = new Map(points.map((p, i) => [p.id, i + 1]));
    function draw() {
      g.clearLayers();
      const center = [origin.lat, origin.lng];
      if (ring)
        L.circle(center, {
          radius: 1000,
          weight: 1.6,
          dashArray: "5 6",
          color: "#2764c0",
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(g);
      L.circleMarker(center, {
        radius: 8,
        weight: 3,
        color: "white",
        fillColor: "#2862ca",
        fillOpacity: 1,
      })
        .bindTooltip("Search centre")
        .addTo(g);
      setCount(
        points.filter((p) => m.getBounds().contains([p.lat, p.lng])).length,
      );
      for (const bin of groupsInView(m, points, active)) {
        const p = bin[0],
          multi = bin.length > 1;
        const bounds = L.latLngBounds(bin.map((x) => [x.lat, x.lng]));
        const title = multi
          ? bin.length + " pharmacies"
          : p.name + " · " + p.distance.toFixed(1) + " km";
        const icon = L.divIcon({
          className:
            "pin6 " +
            (showPrice && !multi ? "money7 " : "") +
            (multi
              ? "cluster6"
              : p.id === active
                ? "chosen6"
                : p.openNow
                  ? "open6"
                  : ""),
          iconAnchor: multi ? [19, 19] : showPrice ? [31, 16] : [17, 17],
          iconSize: multi ? [38, 38] : showPrice ? [63, 32] : [35, 35],
          html: multi
            ? "+" + String(bin.length)
            : showPrice
              ? "£" + (p.price_pence / 100).toFixed(2)
              : String(positions.get(p.id)),
        });
        const label = document.createElement("span");
        label.textContent = title;
        L.marker([p.lat, p.lng], {
          icon,
          title,
          alt: title,
          zIndexOffset: p.id === active ? 1000 : 0,
        })
          .bindTooltip(label, { direction: "top", offset: [0, -14] })
          .on("click", () => {
            if (multi)
              m.setView(bounds.getCenter(), Math.min(18, m.getZoom() + 2));
            else actions.current.onSelect(p.id);
          })
          .addTo(g);
      }
    }
    draw();
    m.on("moveend resize", draw);
    return () => m.off("moveend resize", draw);
  }, [points, origin, active, ring, showPrice]);
  return (
    <section
      className={
        "london6 " + (expanded ? "expanded6 " : "") + (pick ? "pick6" : "")
      }
      aria-label="London map"
    >
      <div className="maptools6">
        <b>{count} in view</b>
        {canPrice && (
          <button aria-pressed={showPrice} onClick={() => prices(!price)}>
            £ Sample
          </button>
        )}
        <button
          title="Fit the nearest five results"
          disabled={!points.length}
          onClick={() => {
            map.current.fitBounds(
              [
                [origin.lat, origin.lng],
                ...points.slice(0, 5).map((x) => [x.lat, x.lng]),
              ],
              { padding: [42, 42], maxZoom: 16, animate: false },
            );
          }}
        >
          Top 5
        </button>
        <button aria-pressed={ring} onClick={() => setRing(!ring)}>
          <Radius size={16} />1 km
        </button>
        <button aria-pressed={pick} onClick={() => setPick(!pick)}>
          <MapPin size={16} />
          {pick ? "Cancel" : "Drop pin"}
        </button>
        <button
          aria-label="Recenter"
          onClick={() => map.current.setView([origin.lat, origin.lng], 14)}
        >
          <Crosshair size={17} />
        </button>
        <button
          aria-label={expanded ? "Exit full screen" : "Full screen map"}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
      </div>
      <div className="canvas6">
        <div ref={host} className="streets6" />
        <button
          className="area6"
          onClick={() => {
            if (pick) return;
            const c = map.current.getCenter();
            onMapSearch({ name: "Map centre", lat: c.lat, lng: c.lng });
          }}
        >
          {pick ? "Tap a street to set the centre" : "Search this area"}
        </button>
        {selected && (
          <div className="spot6">
            <div>
              <b>
                {points.findIndex((p) => p.id === selected.id) + 1} ·{" "}
                {selected.name}
              </b>
              <span>
                {selected.distance.toFixed(2)} km ·{" "}
                {selected.openNow == null
                  ? "Hours unavailable"
                  : selected.openNow
                    ? "Open now"
                    : "Closed"}
              </span>
            </div>
            <button aria-label="Close selection" onClick={() => onSelect(null)}>
              <X size={20} />
            </button>
            <p>{selected.address}</p>
            <button
              onClick={() => {
                expand(false);
                save(selected.id);
              }}
            >
              <Heart
                size={17}
                fill={favorites.includes(selected.id) ? "currentColor" : "none"}
              />{" "}
              {favorites.includes(selected.id) ? "Saved" : "Save"}
            </button>
            {selected.phone && (
              <a href={"tel:" + selected.phone.replace(/[^+0-9]/g, "")}>
                <Phone size={16} />
                Call
              </a>
            )}
            <button
              onClick={() => {
                expand(false);
                details(selected);
              }}
            >
              Details <ArrowUpRight size={16} />
            </button>
            {selected.source_kind === "osm" && (
              <>
                <button
                  className="route7"
                  aria-expanded={show}
                  onClick={() => {
                    setShow(!show);
                    run.current++;
                    setRoute(null);
                  }}
                >
                  {show ? "Close route" : "Plan route"}
                </button>
                {show && (
                  <section className="routebox7">
                    <small>
                      Choosing a mode sends both points to{" "}
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href="https://routing.openstreetmap.de/about.html"
                      >
                        FOSSGIS
                      </a>{" "}
                      for routing.
                    </small>
                    <div>
                      {[
                        ["foot", "Walk"],
                        ["bike", "Cycle"],
                        ["car", "Drive"],
                      ].map(([k, v]) => (
                        <button
                          key={k}
                          disabled={route?.pending}
                          aria-pressed={route?.mode === k}
                          onClick={() => plan(k)}
                        >
                          {v}
                        </button>
                      ))}
                      <a
                        href={trip(selected, "foot", origin)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Directions ↗
                      </a>
                    </div>
                    <small role="status">
                      {route?.pending
                        ? "Planning…"
                        : route?.error
                          ? route.error
                          : route?.line
                            ? { foot: "Walk", bike: "Cycle", car: "Drive" }[
                                route.mode
                              ] +
                              " · " +
                              Math.ceil(route.seconds / 60) +
                              " min · " +
                              (route.metres / 1000).toFixed(2) +
                              " km · " +
                              route.at.label +
                              " London · " +
                              (route.open == null
                                ? "Hours unknown"
                                : route.open
                                  ? "Scheduled open on arrival"
                                  : "Scheduled closed on arrival")
                            : ""}
                    </small>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <div className="legend6">
        <span>Search centre</span>
        <span>{canPrice ? "Sample prices" : "Open now"}</span>
        <span>Closed or unknown</span>
        <a
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noreferrer"
        >
          Fix the map
        </a>
      </div>
    </section>
  );
}
