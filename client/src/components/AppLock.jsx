import { useEffect, useRef, useState } from "react";

const KEY = "applock";

const sha = async (text) => {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

export const hasPin = () => !!localStorage.getItem(KEY);
export const savePin = async (pin, salt) =>
  localStorage.setItem(KEY, await sha(`${salt}:${pin}`));
export const checkPin = async (pin, salt) =>
  localStorage.getItem(KEY) === (await sha(`${salt}:${pin}`));
export const removePin = () => localStorage.removeItem(KEY);

/* ---------------- Lock screen ---------------- */
export default function LockScreen({ salt, onUnlock, onForgot }) {
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState(false);
  const busy = useRef(false);

  const press = (d) => {
    if (busy.current) return;
    setBad(false);
    setPin((p) => (p.length < 4 ? p + d : p));
  };
  const back = () => setPin((p) => p.slice(0, -1));

  useEffect(() => {
    if (pin.length !== 4 || busy.current) return;
    busy.current = true;
    checkPin(pin, salt).then((ok) => {
      if (ok) {
        busy.current = false;
        onUnlock();
      } else {
        setBad(true);
        setTimeout(() => {
          setPin("");
          busy.current = false;
        }, 500);
      }
    });
  }, [pin]);

  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-primary to-accent p-4">
      <div className="w-full max-w-xs rounded-3xl bg-white/15 backdrop-blur-xl border border-white/25 p-8 text-center text-white shadow-2xl">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-white/25 flex items-center justify-center text-3xl mb-4">
          🔒
        </div>
        <h2 className="text-xl font-bold">ChatSphere is locked</h2>
        <p className="text-sm text-white/80 mt-1">Enter your 4-digit PIN</p>

        <div className={`flex justify-center gap-4 my-6 ${bad ? "animate-pulse" : ""}`}>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition ${
                bad
                  ? "bg-red-400 border-red-400"
                  : i < pin.length
                  ? "bg-white border-white"
                  : "border-white/70"
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              onClick={() => press(d)}
              className="h-14 rounded-2xl bg-white/20 text-xl font-semibold hover:bg-white/30 active:scale-95 transition"
            >
              {d}
            </button>
          ))}
          <span />
          <button
            onClick={() => press("0")}
            className="h-14 rounded-2xl bg-white/20 text-xl font-semibold hover:bg-white/30 active:scale-95 transition"
          >
            0
          </button>
          <button
            onClick={back}
            className="h-14 rounded-2xl bg-white/10 text-xl hover:bg-white/20 active:scale-95 transition"
          >
            ⌫
          </button>
        </div>

        <button
          onClick={onForgot}
          className="mt-6 text-sm text-white/80 underline"
        >
          Forgot PIN? Log out
        </button>
      </div>
    </div>
  );
}

/* ---------------- Settings dialog ---------------- */
const inputClass =
  "w-full rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40 tracking-widest";

export function AppLockDialog({ salt, onClose, onLockNow, onToast }) {
  const [view, setView] = useState(hasPin() ? "home" : "set");
  const [cur, setCur] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");

  const digits = (v) => v.replace(/\D/g, "").slice(0, 4);

  const submitSet = async () => {
    if (pin.length !== 4) return setErr("PIN must be 4 digits");
    if (pin !== confirm) return setErr("PINs do not match");
    if (view === "change" && !(await checkPin(cur, salt))) {
      return setErr("Current PIN is wrong");
    }
    await savePin(pin, salt);
    onToast(view === "change" ? "PIN changed 🔒" : "App lock is on 🔒");
    onClose();
  };

  const submitOff = async () => {
    if (!(await checkPin(cur, salt))) return setErr("PIN is wrong");
    removePin();
    onToast("App lock turned off");
    onClose();
  };

  const go = (v) => {
    setView(v);
    setErr("");
    setCur("");
    setPin("");
    setConfirm("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-main">🔒 App lock</h3>
          <button
            onClick={onClose}
            className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
          >
            ✕
          </button>
        </div>

        {view === "home" && (
          <div className="space-y-2">
            <p className="text-sm text-muted mb-3">
              App lock is ON. ChatSphere locks when you refresh the page and
              after 2 minutes of inactivity. The PIN stays only in this browser.
            </p>
            <button
              onClick={onLockNow}
              className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition"
            >
              Lock now
            </button>
            <button
              onClick={() => go("change")}
              className="w-full rounded-xl bg-soft text-main font-medium py-3 hover:opacity-80 transition"
            >
              Change PIN
            </button>
            <button
              onClick={() => go("off")}
              className="w-full rounded-xl text-red-500 font-medium py-3 hover:bg-soft transition"
            >
              Turn off app lock
            </button>
          </div>
        )}

        {(view === "set" || view === "change") && (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {view === "set"
                ? "Choose a 4-digit PIN to lock ChatSphere."
                : "Enter your current PIN, then a new one."}
            </p>
            {view === "change" && (
              <input
                type="password"
                inputMode="numeric"
                placeholder="Current PIN"
                value={cur}
                onChange={(e) => setCur(digits(e.target.value))}
                className={inputClass}
              />
            )}
            <input
              type="password"
              inputMode="numeric"
              placeholder="New 4-digit PIN"
              value={pin}
              onChange={(e) => setPin(digits(e.target.value))}
              className={inputClass}
            />
            <input
              type="password"
              inputMode="numeric"
              placeholder="Confirm PIN"
              value={confirm}
              onChange={(e) => setConfirm(digits(e.target.value))}
              className={inputClass}
            />
            {err && <p className="text-sm text-red-500">{err}</p>}
            <button
              onClick={submitSet}
              className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition"
            >
              {view === "set" ? "Turn on app lock" : "Save new PIN"}
            </button>
          </div>
        )}

        {view === "off" && (
          <div className="space-y-3">
            <p className="text-sm text-muted">Enter your PIN to turn off the lock.</p>
            <input
              type="password"
              inputMode="numeric"
              placeholder="PIN"
              value={cur}
              onChange={(e) => setCur(digits(e.target.value))}
              className={inputClass}
            />
            {err && <p className="text-sm text-red-500">{err}</p>}
            <button
              onClick={submitOff}
              className="w-full rounded-xl bg-red-500 text-white font-semibold py-3 hover:bg-red-600 transition"
            >
              Turn off
            </button>
          </div>
        )}
      </div>
    </div>
  );
}