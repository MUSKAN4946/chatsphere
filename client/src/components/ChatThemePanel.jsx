import { chatThemes, chatWallpapers, bubbleColors } from "../chatThemes";
import Icon from "./Icon";

function Card({ wallpaperStyle, bubble, selected, label, onClick }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5">
      <span
        style={{ backgroundColor: "var(--bg)", ...wallpaperStyle }}
        className={`relative block w-full h-24 rounded-2xl border border-line overflow-hidden ring-offset-2 ring-offset-surface transition hover:scale-[1.03] ${
          selected ? "ring-2 ring-primary" : ""
        }`}
      >
        <span className="absolute left-3 top-3 h-4 w-14 rounded-lg bg-white shadow" />
        <span
          style={{ backgroundColor: bubble }}
          className="absolute right-3 bottom-3 h-4 w-16 rounded-lg shadow"
        />
        {selected && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-7 h-7 rounded-full bg-black/70 text-white text-sm flex items-center justify-center">
              ✓
            </span>
          </span>
        )}
      </span>
      <span className="text-xs text-muted">{label}</span>
    </button>
  );
}

export default function ChatThemePanel({
  username,
  setting,
  defaultWallpaper,
  onChange,
  onClose,
}) {
  const wp = setting.wallpaper || "";
  const bb = setting.bubble || "";

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full sm:w-96 flex flex-col bg-surface border-l border-line shadow-2xl">
      <div className="shrink-0 flex items-center gap-3 px-4 py-4 border-b border-line">
        <button
          onClick={onClose}
          className="rounded-full w-9 h-9 flex items-center justify-center text-main hover:bg-soft transition"
          title="Back"
        >
          <Icon name="back" className="w-5 h-5" />
        </button>
        <h3 className="text-lg font-bold text-main">Chat theme</h3>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-7">
        {/* Themes */}
        <div>
          <p className="font-semibold text-main">Themes</p>
          <p className="text-sm text-muted mb-3">
            The chat color and wallpaper will both change for your chat with{" "}
            {username}.
          </p>
          <div className="grid grid-cols-3 gap-3">
            <Card
              label="Default"
              wallpaperStyle={defaultWallpaper.style}
              bubble="var(--primary)"
              selected={!wp && !bb}
              onClick={() => onChange({ wallpaper: "", bubble: "" })}
            />
            {chatThemes.map((t) => {
              const w = chatWallpapers.find((x) => x.id === t.wallpaper);
              return (
                <Card
                  key={t.id}
                  label={t.label}
                  wallpaperStyle={w?.style || {}}
                  bubble={t.bubble}
                  selected={wp === t.wallpaper && bb === t.bubble}
                  onClick={() =>
                    onChange({ wallpaper: t.wallpaper, bubble: t.bubble })
                  }
                />
              );
            })}
          </div>
        </div>

        {/* Customize */}
        <div>
          <p className="font-semibold text-main mb-3">Customize</p>

          <p className="text-sm text-muted mb-2">Chat bubble color</p>
          <div className="flex flex-wrap gap-3 mb-6">
            <button
              onClick={() => onChange({ bubble: "" })}
              title="Default"
              style={{ backgroundColor: "var(--primary)" }}
              className={`w-9 h-9 rounded-full shadow ring-offset-2 ring-offset-surface transition hover:scale-110 ${
                bb === "" ? "ring-2 ring-primary" : ""
              }`}
            />
            {bubbleColors.map((c) => (
              <button
                key={c.value}
                onClick={() => onChange({ bubble: c.value })}
                title={c.name}
                style={{ backgroundColor: c.value }}
                className={`w-9 h-9 rounded-full shadow ring-offset-2 ring-offset-surface transition hover:scale-110 ${
                  bb === c.value ? "ring-2 ring-primary" : ""
                }`}
              />
            ))}
          </div>

          <p className="text-sm text-muted mb-2">Wallpaper</p>
          <div className="grid grid-cols-4 gap-3">
            <button
              onClick={() => onChange({ wallpaper: "" })}
              className="flex flex-col items-center gap-1"
            >
              <span
                style={{
                  backgroundColor: "var(--bg)",
                  ...defaultWallpaper.style,
                }}
                className={`block w-full h-14 rounded-xl border border-line ring-offset-2 ring-offset-surface transition hover:scale-105 ${
                  wp === "" ? "ring-2 ring-primary" : ""
                }`}
              />
              <span className="text-[11px] text-muted">Default</span>
            </button>
            {chatWallpapers.map((w) => (
              <button
                key={w.id}
                onClick={() => onChange({ wallpaper: w.id })}
                className="flex flex-col items-center gap-1"
              >
                <span
                  style={{ backgroundColor: "var(--bg)", ...w.style }}
                  className={`block w-full h-14 rounded-xl border border-line ring-offset-2 ring-offset-surface transition hover:scale-105 ${
                    wp === w.id ? "ring-2 ring-primary" : ""
                  }`}
                />
                <span className="text-[11px] text-muted">{w.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="shrink-0 p-4 border-t border-line">
        <button
          onClick={() => onChange({ wallpaper: "", bubble: "" })}
          className="w-full rounded-xl border border-line text-main font-medium py-3 hover:bg-soft transition"
        >
          Reset to default
        </button>
      </div>
    </div>
  );
}