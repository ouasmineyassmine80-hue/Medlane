import {
  createHmac,
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} from "node:crypto";
import QRCode from "qrcode";
const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32(buf) {
  let out = "",
    value = 0,
    bits = 0;
  for (const n of buf) {
    value = (value << 8) | n;
    bits += 8;
    while (bits >= 5) {
      out += alpha[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) out += alpha[(value << (5 - bits)) & 31];
  return out;
}
function decode(s) {
  let val = 0,
    bits = 0,
    arr = [];
  for (const ch of s) {
    val = (val << 5) | alpha.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      arr.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(arr);
}
export function totp(secret, counter) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", decode(secret)).update(b).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, "0");
}
export function security(db, secret) {
  const key = createHash("sha256")
    .update("medlane-mfa:" + secret)
    .digest();
  const encrypt = (s) => {
    const iv = randomBytes(12),
      c = createCipheriv("aes-256-gcm", key, iv);
    return [
      iv.toString("hex"),
      Buffer.concat([c.update(s, "utf8"), c.final()]).toString("hex"),
      c.getAuthTag().toString("hex"),
    ].join(":");
  };
  const decrypt = (s) => {
    const [iv, val, tag] = s.split(":");
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "hex"));
    d.setAuthTag(Buffer.from(tag, "hex"));
    return Buffer.concat([
      d.update(Buffer.from(val, "hex")),
      d.final(),
    ]).toString();
  };
  const valid = (encrypted, code, last = -1) => {
    if (!/^\d{6}$/.test(String(code || ""))) return null;
    try {
      const s = decrypt(encrypted),
        cur = Math.floor(Date.now() / 30000);
      for (let i = -1; i <= 1; i++) {
        const n = cur + i;
        if (
          n > last &&
          timingSafeEqual(Buffer.from(totp(s, n)), Buffer.from(String(code)))
        )
          return n;
      }
    } catch {}
    return null;
  };
  return {
    enabled: (id) =>
      !!db.prepare("SELECT enabled FROM owner_security WHERE user_id=?").get(id)
        ?.enabled,
    check: (id, code) => {
      const r = db
        .prepare("SELECT * FROM owner_security WHERE user_id=?")
        .get(id);
      if (!r?.enabled) return true;
      const n = valid(r.totp_secret, code, r.last_counter);
      if (n === null) return false;
      db.prepare(
        "UPDATE owner_security SET last_counter=? WHERE user_id=?",
      ).run(n, id);
      return true;
    },
    mount(app, auth, owner) {
      app.get("/api/v4/owner/security", auth, owner, (req, res) =>
        res.json({
          enabled: !!db
            .prepare("SELECT enabled FROM owner_security WHERE user_id=?")
            .get(req.user.id)?.enabled,
        }),
      );
      app.post(
        "/api/v4/owner/security/setup",
        auth,
        owner,
        async (req, res) => {
          const r = db
            .prepare("SELECT enabled FROM owner_security WHERE user_id=?")
            .get(req.user.id);
          if (r?.enabled)
            return res.status(409).json({ error: "MFA already enabled." });
          const s = b32(randomBytes(20));
          db.prepare(
            "INSERT INTO owner_security(user_id,pending_secret) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET pending_secret=excluded.pending_secret",
          ).run(req.user.id, encrypt(s));
          const url =
            "otpauth://totp/MedLane:" +
            encodeURIComponent(req.user.email) +
            "?secret=" +
            s +
            "&issuer=MedLane&digits=6&period=30";
          res.json({
            qr: await QRCode.toDataURL(url, { width: 220 }),
            manual_key: s,
          });
        },
      );
      app.post("/api/v4/owner/security/enable", auth, owner, (req, res) => {
        const r = db
          .prepare("SELECT * FROM owner_security WHERE user_id=?")
          .get(req.user.id);
        const n = r?.pending_secret
          ? valid(r.pending_secret, req.body?.code)
          : null;
        if (n === null)
          return res.status(400).json({ error: "Invalid authenticator code." });
        db.prepare(
          "UPDATE owner_security SET totp_secret=pending_secret,pending_secret=NULL,enabled=1,last_counter=? WHERE user_id=?",
        ).run(n, req.user.id);
        res.json({ enabled: true });
      });
      app.post("/api/v4/owner/security/disable", auth, owner, (req, res) => {
        const r = db
          .prepare("SELECT * FROM owner_security WHERE user_id=?")
          .get(req.user.id);
        const n = r?.enabled
          ? valid(r.totp_secret, req.body?.code, r.last_counter)
          : null;
        if (n === null)
          return res
            .status(400)
            .json({
              error: "A current unused authenticator code is required.",
            });
        db.prepare("DELETE FROM owner_security WHERE user_id=?").run(
          req.user.id,
        );
        res.json({ enabled: false });
      });
    },
  };
}
