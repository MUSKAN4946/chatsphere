import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import Icon from "./Icon";

function Radio({ on }) {
  return (
    <span
      className={`w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center ${
        on ? "border-primary" : "border-line"
      }`}
    >
      {on && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
    </span>
  );
}

export default function StatusPrivacy({ onBack, onToast, onSaved }) {
  const [users, setUsers] = useState([]);
  const [mode, setMode] = useState("all");
  const [except, setExcept] = useState(new Set());
  const [only, setOnly] = useState(new Set());
  const [view, setView] = useState("main"); // main | except | only
  const [draft, setDraft] = useState(new Set());
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/api/users"), api.get("/api/status/settings")])
      .then(([u, s]) => {
        setUsers(u.data);
        setMode(s.data.mode);
        setExcept(new Set(s.data.hiddenFrom.map((x) => x._id)));
        setOnly(new Set(s.data.onlyWith.map((x) => x._id)));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const save = async (next) => {
    setSaving(true);
    try {
      await api.put("/api/status/settings/privacy", {
        mode: next.mode,
        hiddenFrom: [...next.except],
        onlyWith: [...next.only],
      });
      setMode(next.mode);
      setExcept(next.except);
      setOnly(next.only);
      onSaved();
      return true;
    } catch (err) {
      onToast(err.response?.data?.message || "Could not save");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const chooseAll = async () => {
    if (await save({ mode: "all", except, only })) {
      onToast("Status privacy: Everyone 🔒");
    }
  };

  const openPicker = (which) => {
    setDraft(new Set(which === "except" ? except : only));
    setQuery("");
    setView(which);
  };

  const toggle = (id) =>
    setDraft((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const done = async () => {
    const ok =
      view === "except"
        ? await save({
            mode: draft.size ? "except" : "all",
            except: draft,
            only,
          })
        : await save({ mode: "only", except, only: draft });
    if (ok) {
      onToast("Status privacy saved 🔒");
      setView("main");
    }
  };

  /* ---------- people picker ---------- */
  if (view !== "main") {
    const list = users.filter((u) =>
      u.username.toLowerCase().includes(query.trim().toLowerCase())
    );
    const needOne = view === "only" && draft.size === 0;

    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center gap-3 px-4 pt-5 pb-3">
          <button
            onClick={() => setView("main")}
            className="w-10 h-10 rounded-full text-main flex items-center justify-center hover:bg-soft transition"
            title="Back"
          >
            <Icon name="back" className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-main leading-tight">
              {view === "except" ? "Everyone except..." : "Only share with..."}
            </h2>
            <p className="text-xs text-muted">{draft.size} selected</p>
          </div>
        </div>

        <div className="px-4 pb-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name"
            className="w-full rounded-full bg-soft px-5 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <div className="flex-1 overflow-y-auto">
          {list.length === 0 ? (
            <p className="text-center text-sm text-muted mt-8">No users found.</p>
          ) : (
            list.map((u) => (
              <button
                key={u._id}
                onClick={() => toggle(u._id)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition"
              >
                <Avatar name={u.username} src={u.avatar} size="w-11 h-11" />
                <span className="flex-1 font-medium text-main truncate">
                  {u.username}
                </span>
                <span
                  className={`w-6 h-6 rounded-md border-2 flex items-center justify-center text-sm ${
                    draft.has(u._id)
                      ? "bg-primary border-primary text-white"
                      : "border-line text-transparent"
                  }`}
                >
                  ✓
                </span>
              </button>
            ))
          )}
        </div>

        <div className="p-4 border-t border-line">
          <button
            onClick={done}
            disabled={saving || needOne}
            className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
          >
            {needOne ? "Select at least one person" : saving ? "Saving..." : "Done"}
          </button>
        </div>
      </div>
    );
  }

  /* ---------- main ---------- */
  const options = [
    {
      key: "all",
      title: "Everyone",
      sub: "Share with all ChatSphere users",
      onClick: chooseAll,
    },
    {
      key: "except",
      title: "Everyone except...",
      sub:
        mode === "except" && except.size
          ? `${except.size} ${except.size > 1 ? "people" : "person"} excluded`
          : "Share with everyone except people you select",
      onClick: () => openPicker("except"),
    },
    {
      key: "only",
      title: "Only share with...",
      sub:
        mode === "only"
          ? `${only.size} ${only.size > 1 ? "people" : "person"} included`
          : "Share only with people you select",
      onClick: () => openPicker("only"),
    },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-3 px-4 pt-5 pb-3">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-full text-main flex items-center justify-center hover:bg-soft transition"
          title="Back"
        >
          <Icon name="back" className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-main">Status privacy</h2>
      </div>

      <p className="px-6 pt-2 pb-3 text-sm font-semibold text-muted">
        Who can see my statuses on ChatSphere
      </p>

      {loading ? (
        <p className="text-center text-sm text-muted mt-8">Loading...</p>
      ) : (
        <div>
          {options.map((o) => (
            <button
              key={o.key}
              onClick={o.onClick}
              className="w-full flex items-start gap-4 px-6 py-4 text-left hover:bg-soft transition"
            >
              <span className="mt-1">
                <Radio on={mode === o.key} />
              </span>
              <span>
                <span className="block font-medium text-main">{o.title}</span>
                <span className="block text-sm text-muted">{o.sub}</span>
              </span>
            </button>
          ))}
          <p className="px-6 pt-4 text-xs text-muted">
            Changes apply to your current and new statuses. People you block
            never see your status.
          </p>
        </div>
      )}
    </div>
  );
}