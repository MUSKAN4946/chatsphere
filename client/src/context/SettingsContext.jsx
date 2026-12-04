import { createContext, useContext, useEffect, useState } from "react";

export const themes = [
  { name: "indigo", label: "Indigo", from: "#4f46e5", to: "#9333ea" },
  { name: "ocean", label: "Ocean", from: "#0ea5e9", to: "#14b8a6" },
  { name: "sunset", label: "Sunset", from: "#f97316", to: "#ec4899" },
  { name: "forest", label: "Forest", from: "#16a34a", to: "#65a30d" },
  { name: "rose", label: "Rose", from: "#e11d48", to: "#f472b6" },
  { name: "violet", label: "Violet", from: "#7c3aed", to: "#d946ef" },
  { name: "teal", label: "Teal", from: "#0d9488", to: "#06b6d4" },
  { name: "ember", label: "Ember", from: "#d97706", to: "#ef4444" },
  { name: "sunshine", label: "Sunshine", from: "#ca8a04", to: "#dc2626" },
  { name: "sky", label: "Sky", from: "#0284c7", to: "#38bdf8" },
  { name: "cherry", label: "Cherry", from: "#dc2626", to: "#111827" },
  { name: "mono", label: "Mono", from: "#1f2937", to: "#6b7280" },
];

export const wallpapers = [
  { id: "plain", label: "Plain", style: {} },
  {
    id: "dots",
    label: "Dots",
    style: {
      backgroundImage: "radial-gradient(var(--line) 1.5px, transparent 1.5px)",
      backgroundSize: "22px 22px",
    },
  },
  {
    id: "grid",
    label: "Grid",
    style: {
      backgroundImage:
        "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
      backgroundSize: "28px 28px",
    },
  },
  {
    id: "aurora",
    label: "Aurora",
    style: {
      backgroundImage:
        "linear-gradient(135deg, color-mix(in srgb, var(--primary) 22%, var(--bg)), color-mix(in srgb, var(--accent) 22%, var(--bg)))",
    },
  },
];

const fontSizes = { small: "14px", medium: "16px", large: "18px" };

const defaults = {
  theme: "indigo",
  mode: "light",
  fontSize: "medium",
  wallpaper: "dots",
  enterToSend: true,
  sound: true,
  readReceipts: true,
  showOnline: true,
  showLastSeen: true,
};

const SettingsContext = createContext();

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    const base = {
      ...defaults,
      theme: localStorage.getItem("theme") || defaults.theme,
      mode: localStorage.getItem("mode") || defaults.mode,
    };
    try {
      return { ...base, ...JSON.parse(localStorage.getItem("settings")) };
    } catch {
      return base;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", settings.theme);
    root.style.fontSize = fontSizes[settings.fontSize] || "16px";
    localStorage.setItem("settings", JSON.stringify(settings));
    localStorage.setItem("theme", settings.theme);
    localStorage.setItem("mode", settings.mode);
  }, [settings]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark =
        settings.mode === "dark" || (settings.mode === "system" && media.matches);
      document.documentElement.setAttribute(
        "data-mode",
        dark ? "dark" : "light"
      );
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [settings.mode]);

  const update = (changes) => setSettings((prev) => ({ ...prev, ...changes }));

  return (
    <SettingsContext.Provider value={{ settings, update }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);