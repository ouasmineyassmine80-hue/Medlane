// Always evaluate at an instant in the Europe/London time zone, including midnight and DST.
const uk = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function clock(date) {
  const a = Object.fromEntries(
    uk.formatToParts(date).map((d) => [d.type, d.value]),
  );
  return {
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
      a.weekday,
    ),
    minute: +a.hour * 60 + +a.minute,
    label: a.hour + ":" + a.minute,
    date: [a.year, a.month, a.day].join("-"),
  };
}
export function openAt(p, c) {
  const special = p.special_hours?.date === c.date ? p.special_hours : null;
  if (special?.is_closed) return false;
  if (!special && !p.hours?.length) return null;
  const h = special || p.hours.find((h) => h.weekday === c.weekday);
  return !!h && h.opens <= c.minute && c.minute < h.closes;
}
export function trip(p, mode = "foot", from) {
  const origin = from ? from.lat + "," + from.lng + ";" : "";
  return (
    "https://www.openstreetmap.org/directions?engine=fossgis_osrm_" +
    mode +
    "&route=" +
    origin +
    p.lat +
    "," +
    p.lng
  );
}
export function boundList(
  points,
  { phone = false, now = false, later = false, when, limit = 20000 },
) {
  return points.filter(
    (p) =>
      p.distance <= limit &&
      (!phone || p.phone) &&
      (!now || p.openNow) &&
      (!later || openAt(p, when) === true),
  );
}
