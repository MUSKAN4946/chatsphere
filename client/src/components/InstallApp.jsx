import { useEffect, useState } from "react";

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export default function InstallApp() {
  const [evt, setEvt] = useState(null);
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    const snoozed = Number(localStorage.getItem("install-snooze") || 0);
    if (Date.now() - snoozed < SNOOZE_MS) return;

    const onPrompt = (e) => {
      e.preventDefault();
      setEvt(e);
      setShow(true);
    };
    const onInstalled = () => {
      setShow(false);
      setEvt(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (isIOS()) setShow(true); // iPhone mein prompt event nahi hota

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const later = () => {
    localStorage.setItem("install-snooze", String(Date.now()));
    setShow(false);
    setHelp(false);
  };

  const install = async () => {
    if (!evt) return setHelp(true);
    evt.prompt();
    await evt.userChoice.catch(() => {});
    setEvt(null);
    setShow(false);
  };

  if (!show) return null;

  return (
    <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[65] w-[92vw] max-w-sm rounded-2xl bg-surface text-main border border-line shadow-2xl p-4">
      <div className="flex items-center gap-3">
        <img
          src="/pwa-192x192.png"
          alt=""
          className="w-12 h-12 rounded-xl shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Install ChatSphere</p>
          <p className="text-xs text-muted">
            Open it like an app, even with a weak connection.
          </p>
        </div>
      </div>

      {help && (
        <p className="mt-3 rounded-xl bg-soft px-3 py-2 text-xs text-muted">
          In Safari tap <b>Share</b> (the square with an arrow), then{" "}
          <b>Add to Home Screen</b>.
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          onClick={later}
          className="flex-1 rounded-xl bg-soft py-2 text-sm font-medium hover:opacity-80 transition"
        >
          Not now
        </button>
        <button
          onClick={install}
          className="flex-1 rounded-xl bg-primary text-white py-2 text-sm font-semibold hover:opacity-90 transition"
        >
          {evt ? "Install" : "How to install"}
        </button>
      </div>
    </div>
  );
}