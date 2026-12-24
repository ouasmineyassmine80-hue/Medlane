// One explicit route at a time for a local installation. No location history is stored here.
export function registerRoutes(app, db, request = fetch) {
  let next = 0;
  app.get("/api/v7/route/:id", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { mode, lat, lng } = req.query;
    const a = Number(lat),
      b = Number(lng);
    if (
      !["foot", "car", "bike"].includes(mode) ||
      ![a, b].every(Number.isFinite) ||
      a < 51.25 ||
      a > 51.7 ||
      b < -0.54 ||
      b > 0.35 ||
      !lat ||
      !lng
    )
      return res
        .status(400)
        .json({ error: "Choose a London starting point and travel mode." });
    const end = db
      .prepare(
        "SELECT lat,lng FROM pharmacies WHERE id=? AND active=1 AND source_kind='osm'",
      )
      .get(Number(req.params.id));
    if (!end) return res.status(404).json({ error: "Select a mapped branch." });
    if (process.env.ROUTING_DISABLED === "true")
      return res.status(503).json({ error: "Online routing is disabled." });
    if (next > Date.now())
      return res
        .status(429)
        .json({ error: "Wait a moment before asking for another route." });
    next = Date.now() + 1100;
    try {
      const path =
        mode === "foot"
          ? "routed-foot"
          : mode === "car"
            ? "routed-car"
            : "routed-bike";
      const result = await request(
        "https://routing.openstreetmap.de/" +
          path +
          "/route/v1/driving/" +
          b.toFixed(5) +
          "," +
          a.toFixed(5) +
          ";" +
          end.lng +
          "," +
          end.lat +
          "?overview=full&geometries=geojson&steps=false",
        {
          headers: {
            "User-Agent":
              "MedLaneLondon/7.0 (local pharmacy finder; manual directions)",
          },
          signal: AbortSignal.timeout(9500),
        },
      );
      if (!result.ok) throw Error();
      const route = (await result.json()).routes?.[0];
      if (
        !route ||
        !Number.isFinite(route.duration) ||
        !Number.isFinite(route.distance) ||
        route.geometry?.coordinates?.length < 2 ||
        !Array.isArray(route.geometry?.coordinates)
      )
        throw Error();
      res.json({
        seconds: route.duration,
        metres: route.distance,
        line: route.geometry.coordinates.map(([x, y]) => [y, x]),
      });
    } catch {
      res
        .status(503)
        .json({
          error:
            "Route unavailable. Open directions or choose an arrival time manually.",
        });
    }
  });
}
