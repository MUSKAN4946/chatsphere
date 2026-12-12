import { useEffect, useRef, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useSettings, themes, wallpapers } from "../context/SettingsContext";
import Avatar from "./Avatar";

const modes = [
  { value: "light", label: "Light", icon: "☀️" },
  { value: "dark", label: "Dark", icon: "🌙" },
  { value: "system", label: "System", icon: "💻" },
];

const sizes = [
  { value: "small", label: "Small", cls: "text-xs" },
  { value: "medium", label: "Medium", cls: "text-base" },
  { value: "large", label: "Large", cls: "text-xl" },
];

const inputClass =
  "w-full rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40";
const btnClass =
  "rounded-xl bg-primary text-white font-semibold px-5 py-2.5 text-sm hover:opacity-90 transition disabled:opacity-60";

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const min = Math.min(img.width, img.height);
        const sx = (img.width - min) / 2;
        const sy = (img.height - min) / 2;
        ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function Chevron({ open }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`w-5 h-5 text-muted transition-transform ${
        open ? "rotate-180" : ""
      }`}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-2 px-1">
        {title}
      </p>
      <div className="rounded-2xl border border-line bg-surface overflow-hidden divide-y divide-line">
        {children}
      </div>
    </div>
  );
}

function Row({ icon, title, subtitle, right, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 text-left ${
        onClick ? "hover:bg-soft transition" : ""
      }`}
    >
      <span className="w-9 h-9 shrink-0 rounded-xl bg-soft flex items-center justify-center text-lg">
        {icon}
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-main">{title}</p>
        {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}
      </div>
      {right}
    </Tag>
  );
}

function Toggle({ on, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative w-11 h-6 shrink-0 rounded-full transition ${
        on ? "bg-primary" : "bg-line"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
          on ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

export default function Settings({ onClose }) {
  const { user, logout, updateUser } = useAuth();
  const { settings, update } = useSettings();
  const fileRef = useRef(null);

  const [open, setOpen] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState({
    username: user?.username || "",
    bio: user?.bio || "",
  });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [blocked, setBlocked] = useState([]);
  const [delPw, setDelPw] = useState("");

  const toggle = (key) => setOpen(open === key ? null : key);

  const flash = (type, text) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 3000);
  };

  const currentTheme =
    themes.find((t) => t.name === settings.theme) || themes[0];

  useEffect(() => {
    api
      .get("/api/auth/me")
      .then(({ data }) =>
        setProfile({ username: data.username, bio: data.bio || "" })
      )
      .catch(() => {});
    api
      .get("/api/users/blocked")
      .then(({ data }) => setBlocked(data))
      .catch(() => {});
  }, []);

  const onPickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      return flash("err", "Please choose an image file");
    }
    setBusy(true);
    try {
      const dataUrl = await resizeImage(file);
      await api.put("/api/users/avatar", { avatar: dataUrl });
      updateUser({ avatar: dataUrl });
      flash("ok", "Profile photo updated ✅");
    } catch {
      flash("err", "Could not upload photo");
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    setBusy(true);
    try {
      await api.put("/api/users/avatar", { avatar: "" });
      updateUser({ avatar: "" });
      flash("ok", "Photo removed ✅");
    } catch {
      flash("err", "Could not remove photo");
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/api/users/profile", profile);
      updateUser({ username: data.username, bio: data.bio });
      flash("ok", "Profile updated ✅");
    } catch (err) {
      flash("err", err.response?.data?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (pw.next !== pw.confirm) {
      return flash("err", "New passwords do not match");
    }
    setBusy(true);
    try {
      await api.put("/api/users/password", {
        currentPassword: pw.current,
        newPassword: pw.next,
      });
      setPw({ current: "", next: "", confirm: "" });
      setOpen(null);
      flash("ok", "Password changed ✅");
    } catch (err) {
      flash("err", err.response?.data?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (id) => {
    try {
      await api.delete(`/api/users/block/${id}`);
      setBlocked((prev) => prev.filter((u) => u._id !== id));
      flash("ok", "User unblocked ✅");
    } catch {
      flash("err", "Could not unblock");
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm("This will delete your account forever. Continue?")) {
      return;
    }
    setBusy(true);
    try {
      await api.delete("/api/users/account", { data: { password: delPw } });
      logout();
    } catch (err) {
      flash("err", err.response?.data?.message || "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md h-full sm:h-auto sm:max-h-[92vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with profile */}
        <div className="shrink-0 bg-gradient-to-br from-primary to-accent text-white px-6 pt-5 pb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold">Settings</h3>
            <button
              onClick={onClose}
              className="rounded-full w-9 h-9 hover:bg-white/20 transition"
            >
              ✕
            </button>
          </div>
          <div className="flex items-center gap-4">
                        <div className="relative shrink-0">
              <Avatar
                name={user?.username}
                src={user?.avatar}
                glass
                size="w-20 h-20 text-3xl"
                zoom
              />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white text-primary flex items-center justify-center text-base shadow-lg"
                title="Change profile photo"
              >
                📷
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onPickPhoto}
            />
            <div className="min-w-0">
              <p className="text-lg font-semibold truncate">{user?.username}</p>
              <p className="text-sm text-white/80 truncate">{user?.email}</p>
              {user?.bio && (
                <p className="text-sm text-white/90 mt-1 truncate">
                  {user.bio}
                </p>
              )}
              <p className="text-xs text-white/70 mt-1">
                Tap the photo to change it
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Account */}
          <Section title="Account">
            <Row
              icon="👤"
              title="Edit profile"
              subtitle="Username, bio and photo"
              onClick={() => toggle("profile")}
              right={<Chevron open={open === "profile"} />}
            />
            {open === "profile" && (
              <div className="p-4 space-y-3 bg-soft/50">
                <div className="flex gap-2">
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                    className="flex-1 rounded-xl border border-primary text-primary font-medium py-2 text-sm hover:bg-primary hover:text-white transition disabled:opacity-60"
                  >
                    📷 Change photo
                  </button>
                  {user?.avatar && (
                    <button
                      onClick={removePhoto}
                      disabled={busy}
                      className="rounded-xl border border-line text-red-500 font-medium px-4 py-2 text-sm hover:bg-soft transition disabled:opacity-60"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  className={inputClass}
                  placeholder="Username"
                  value={profile.username}
                  onChange={(e) =>
                    setProfile({ ...profile, username: e.target.value })
                  }
                />
                <div>
                  <textarea
                    rows={3}
                    maxLength={120}
                    className={`${inputClass} resize-none`}
                    placeholder="About you (bio)"
                    value={profile.bio}
                    onChange={(e) =>
                      setProfile({ ...profile, bio: e.target.value })
                    }
                  />
                  <p className="text-right text-xs text-muted mt-1">
                    {profile.bio.length}/120
                  </p>
                </div>
                <button onClick={saveProfile} disabled={busy} className={btnClass}>
                  Save changes
                </button>
              </div>
            )}

            <Row
              icon="🔒"
              title="Change password"
              subtitle="Keep your account safe"
              onClick={() => toggle("password")}
              right={<Chevron open={open === "password"} />}
            />
            {open === "password" && (
              <div className="p-4 space-y-3 bg-soft/50">
                <input
                  type="password"
                  className={inputClass}
                  placeholder="Current password"
                  value={pw.current}
                  onChange={(e) => setPw({ ...pw, current: e.target.value })}
                />
                <input
                  type="password"
                  className={inputClass}
                  placeholder="New password (min 6 characters)"
                  value={pw.next}
                  onChange={(e) => setPw({ ...pw, next: e.target.value })}
                />
                <input
                  type="password"
                  className={inputClass}
                  placeholder="Confirm new password"
                  value={pw.confirm}
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                />
                <button
                  onClick={changePassword}
                  disabled={busy}
                  className={btnClass}
                >
                  Update password
                </button>
              </div>
            )}
          </Section>

          {/* Appearance */}
          <Section title="Appearance">
            <div className="p-3">
              <div className="grid grid-cols-3 gap-1 rounded-2xl bg-soft p-1">
                {modes.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => update({ mode: m.value })}
                    className={`rounded-xl py-2 text-sm font-medium transition ${
                      settings.mode === m.value
                        ? "bg-surface text-primary shadow"
                        : "text-muted hover:text-main"
                    }`}
                  >
                    <span className="mr-1">{m.icon}</span>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <Row
              icon={
                <span
                  style={{
                    background: `linear-gradient(135deg, ${currentTheme.from}, ${currentTheme.to})`,
                  }}
                  className="w-6 h-6 rounded-full"
                />
              }
              title="App theme"
              subtitle={currentTheme.label}
              onClick={() => toggle("theme")}
              right={<Chevron open={open === "theme"} />}
            />
            {open === "theme" && (
              <div className="grid grid-cols-4 gap-x-3 gap-y-4 p-4 bg-soft/50">
                {themes.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => update({ theme: t.name })}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span
                      style={{
                        background: `linear-gradient(135deg, ${t.from}, ${t.to})`,
                      }}
                      className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-lg shadow transition hover:scale-110 ring-offset-2 ring-offset-surface ${
                        settings.theme === t.name ? "ring-2 ring-primary" : ""
                      }`}
                    >
                      {settings.theme === t.name ? "✓" : ""}
                    </span>
                    <span className="text-xs text-muted">{t.label}</span>
                  </button>
                ))}
              </div>
            )}

            <Row
              icon="🖼️"
              title="Chat wallpaper"
              subtitle={
                wallpapers.find((w) => w.id === settings.wallpaper)?.label
              }
              onClick={() => toggle("wallpaper")}
              right={<Chevron open={open === "wallpaper"} />}
            />
            {open === "wallpaper" && (
              <div className="grid grid-cols-4 gap-3 p-4 bg-soft/50">
                {wallpapers.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => update({ wallpaper: w.id })}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span
                      style={{ backgroundColor: "var(--bg)", ...w.style }}
                      className={`w-14 h-14 rounded-2xl border border-line transition hover:scale-105 ring-offset-2 ring-offset-surface ${
                        settings.wallpaper === w.id ? "ring-2 ring-primary" : ""
                      }`}
                    />
                    <span className="text-xs text-muted">{w.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="p-3">
              <p className="text-sm font-medium text-main mb-2 px-1">
                Font size
              </p>
              <div className="grid grid-cols-3 gap-1 rounded-2xl bg-soft p-1">
                {sizes.map((s) => (
                  <button
                    key={s.value}
                    onClick={() => update({ fontSize: s.value })}
                    className={`rounded-xl py-2 font-medium transition ${s.cls} ${
                      settings.fontSize === s.value
                        ? "bg-surface text-primary shadow"
                        : "text-muted hover:text-main"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          {/* Chats */}
          <Section title="Chats">
            <Row
              icon="⌨️"
              title="Enter to send"
              subtitle="Press Enter to send a message"
              right={
                <Toggle
                  on={settings.enterToSend}
                  onChange={(v) => update({ enterToSend: v })}
                />
              }
            />
            <Row
              icon="🔔"
              title="Notification sound"
              subtitle="Play a sound on new messages"
              right={
                <Toggle
                  on={settings.sound}
                  onChange={(v) => update({ sound: v })}
                />
              }
            />
          </Section>

          {/* Privacy */}
          <Section title="Privacy">
            <Row
              icon="✔️"
              title="Read receipts"
              subtitle="Show blue ticks when you read"
              right={
                <Toggle
                  on={settings.readReceipts}
                  onChange={(v) => update({ readReceipts: v })}
                />
              }
            />
            <Row
              icon="🟢"
              title="Online status"
              subtitle="Let others see when you are online"
              right={
                <Toggle
                  on={settings.showOnline}
                  onChange={(v) => update({ showOnline: v })}
                />
              }
            />
            <Row
              icon="🕐"
              title="Last seen"
              subtitle="Let others see your last seen"
              right={
                <Toggle
                  on={settings.showLastSeen}
                  onChange={(v) => update({ showLastSeen: v })}
                />
              }
            />
            <Row
              icon="🚫"
              title="Blocked users"
              subtitle={`${blocked.length} blocked`}
              onClick={() => toggle("blocked")}
              right={<Chevron open={open === "blocked"} />}
            />
            {open === "blocked" && (
              <div className="bg-soft/50 divide-y divide-line">
                {blocked.length === 0 ? (
                  <p className="p-4 text-sm text-muted text-center">
                    You have not blocked anyone.
                  </p>
                ) : (
                  blocked.map((b) => (
                    <div
                      key={b._id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={b.username}
                          src={b.avatar}
                          size="w-9 h-9"
                        />
                        <p className="font-medium text-main truncate">
                          {b.username}
                        </p>
                      </div>
                      <button
                        onClick={() => unblock(b._id)}
                        className="rounded-lg border border-primary text-primary text-sm px-3 py-1 hover:bg-primary hover:text-white transition"
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </Section>

          {/* Danger zone */}
          <Section title="Danger zone">
            <Row
              icon="🗑️"
              title="Delete account"
              subtitle="This cannot be undone"
              onClick={() => toggle("delete")}
              right={<Chevron open={open === "delete"} />}
            />
            {open === "delete" && (
              <div className="p-4 space-y-3 bg-red-500/5">
                <input
                  type="password"
                  className={inputClass}
                  placeholder="Enter your password to confirm"
                  value={delPw}
                  onChange={(e) => setDelPw(e.target.value)}
                />
                <button
                  onClick={deleteAccount}
                  disabled={busy || !delPw}
                  className="rounded-xl bg-red-500 text-white font-semibold px-5 py-2.5 text-sm hover:bg-red-600 transition disabled:opacity-50"
                >
                  Delete my account forever
                </button>
              </div>
            )}
          </Section>

          <button
            onClick={logout}
            className="w-full rounded-xl bg-surface border border-line text-red-500 font-semibold py-3 hover:bg-soft transition"
          >
            Log out
          </button>
        </div>

        {/* Notice */}
        {notice && (
          <div
            className={`shrink-0 mx-4 mb-4 rounded-xl px-4 py-3 text-sm font-medium text-white ${
              notice.type === "ok" ? "bg-green-500" : "bg-red-500"
            }`}
          >
            {notice.text}
          </div>
        )}
      </div>
    </div>
  );
}