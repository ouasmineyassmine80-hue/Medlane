import React, { useState, useEffect, useRef } from "react";
import { X, Eye, EyeOff, ArrowRight } from "lucide-react";

export function Access({ mode, setMode, api, close, done, recovery }) {
  const dialog = useRef(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [otp, setOtp] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [twoFactor, setTwoFactor] = useState(false);
  const register = mode === "register",
    staff = mode === "owner";
  useEffect(() => {
    const d = dialog.current;
    const opener = document.activeElement;
    const native = typeof d.showModal === "function";
    if (native) d.showModal();
    else {
      d.classList.add("access-fallback");
      d.setAttribute("open", "");
      document.body.classList.add("access-open");
    }
    d.querySelector("input").focus();
    return () => {
      if (native) d.close();
      else {
        d.removeAttribute("open");
        document.body.classList.remove("access-open");
      }
      opener?.focus();
    };
  }, []);
  function changeMode(next) {
    setMode(next);
    setError("");
    setPassword("");
    setConfirmation("");
    setOtp("");
    setTwoFactor(false);
    setShow(false);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (register && password !== confirmation)
      return setError("Passwords do not match. Check both entries.");
    if (new TextEncoder().encode(password).length > 72)
      return setError("Please use a password of at most 72 bytes.");
    setBusy(true);
    setError("");
    try {
      const data = await api(register ? "/auth/register" : "/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          otp,
          staff,
        }),
      });
      await done(data);
    } catch (e) {
      if (/authenticator/.test(e.message)) setTwoFactor(true);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="access"
      ref={dialog}
      aria-labelledby="accessTitle"
      aria-modal="true"
      role="dialog"
      onKeyDown={(event) => {
        const modal = dialog.current;
        if (!modal.classList.contains("access-fallback")) return;
        if (event.key === "Escape" && !busy) close();
        if (event.key !== "Tab") return;
        const controls = modal.querySelectorAll("input:enabled,button:enabled");
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close();
      }}
    >
      <div>
        <button
          className="modal-x"
          onClick={close}
          aria-label="Close"
          disabled={busy}
        >
          <X />
        </button>
        <img width="42" height="42" src="/medlane-logo.png" alt="MedLane" />
        <h2 id="accessTitle">
          {staff
            ? "Pharmacy sign in"
            : register
              ? "Create your account"
              : "Welcome back"}
        </h2>
        {!staff && (
          <div className="tabs6">
            {["login", "register"].map((key, i) => (
              <button
                key={key}
                disabled={busy}
                aria-pressed={mode === key}
                onClick={() => changeMode(key)}
              >
                {i ? "Register" : "Sign in"}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit}>
          <label>
            Email address
            <input
              name="email"
              required
              type="email"
              value={email}
              maxLength={150}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <span className="pass6">
              <input
                aria-label="Password"
                name="password"
                type={show ? "text" : "password"}
                required
                minLength={register ? 10 : 1}
                autoComplete={register ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </span>
          </label>
          {register && (
            <>
              <small>Use at least 10 characters.</small>
              {password.length > 0 && (
                <div className="pw7">
                  <meter
                    min="0"
                    max="3"
                    value={
                      password.length < 10 ? 1 : password.length < 14 ? 2 : 3
                    }
                  />
                  <small>
                    {password.length < 10
                      ? "Too short"
                      : password.length < 14
                        ? "Minimum length reached"
                        : "Longer passphrase"}
                  </small>
                </div>
              )}
              <label>
                Confirm password
                <input
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  required
                />
              </label>
            </>
          )}
          {!register && twoFactor && (
            <label>
              Authenticator code
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="btn" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}{" "}
            <ArrowRight size={17} />
          </button>
        </form>
        {!register && (
          <button className="subtle" onClick={recovery} disabled={busy}>
            Use a recovery code
          </button>
        )}
      </div>
    </dialog>
  );
}
