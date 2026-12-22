import { useEffect, useRef, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import { squarePhoto } from "../groupUtils";

export default function GroupCreator({ onClose, onCreated, onToast }) {
  const [step, setStep] = useState(1);
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(new Set());
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    api
      .get("/api/users")
      .then(({ data }) => setUsers(data))
      .catch(() => {});
  }, []);

  const list = users.filter((u) =>
    u.username.toLowerCase().includes(query.trim().toLowerCase())
  );
  const chosen = users.filter((u) => sel.has(u._id));

  const toggle = (id) =>
    setSel((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else if (n.size < 49) n.add(id);
      else onToast("A group can have up to 50 members");
      return n;
    });

  const pickPhoto = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      setAvatar(await squarePhoto(file));
    } catch {
      onToast("Could not read this photo");
    }
  };

  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post("/api/groups", {
        name: name.trim(),
        memberIds: [...sel],
        avatar,
      });
      onCreated(data);
    } catch (err) {
      onToast(err.response?.data?.message || "Could not create group");
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[78] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface text-main shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          <div>
            <h3 className="text-lg font-bold">👥 New group</h3>
            <p className="text-xs text-white/80">
              {step === 1 ? "Add members" : "Group name and photo"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>

        {step === 1 ? (
          <>
            <div className="shrink-0 p-3">
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name"
                className="w-full rounded-full bg-soft px-5 py-2.5 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            {chosen.length > 0 && (
              <div className="shrink-0 flex gap-3 overflow-x-auto px-4 pb-2">
                {chosen.map((u) => (
                  <button
                    key={u._id}
                    onClick={() => toggle(u._id)}
                    className="relative shrink-0 flex flex-col items-center w-14"
                    title="Remove"
                  >
                    <Avatar name={u.username} src={u.avatar} size="w-12 h-12" />
                    <span className="absolute top-0 right-0 w-5 h-5 rounded-full bg-muted text-white text-[10px] flex items-center justify-center">
                      ✕
                    </span>
                    <span className="text-[11px] text-muted truncate w-full text-center mt-1">
                      {u.username}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto">
              {list.length === 0 ? (
                <p className="text-center text-sm text-muted py-8">
                  No users found.
                </p>
              ) : (
                list.map((u) => (
                  <button
                    key={u._id}
                    onClick={() => toggle(u._id)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-soft transition"
                  >
                    <Avatar name={u.username} src={u.avatar} size="w-11 h-11" />
                    <span className="flex-1 min-w-0 font-medium truncate">
                      {u.username}
                    </span>
                    <span
                      className={`w-6 h-6 rounded-md border-2 flex items-center justify-center text-sm ${
                        sel.has(u._id)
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

            <div className="shrink-0 p-4 border-t border-line">
              <button
                onClick={() => setStep(2)}
                disabled={!sel.size}
                className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
              >
                {sel.size ? `Next (${sel.size} selected)` : "Select members"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  pickPhoto(f);
                }}
              />

              <button
                onClick={() => fileRef.current?.click()}
                className="mx-auto block relative"
                title="Group photo"
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt=""
                    className="w-28 h-28 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-28 h-28 rounded-full bg-soft flex items-center justify-center text-4xl">
                    👥
                  </span>
                )}
                <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center shadow">
                  📷
                </span>
              </button>

              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 40))}
                placeholder="Group name"
                className="w-full rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
              />

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">
                  Members: {sel.size + 1}
                </p>
                <div className="flex flex-wrap gap-2">
                  {chosen.map((u) => (
                    <span
                      key={u._id}
                      className="inline-flex items-center gap-2 rounded-full bg-soft pl-1 pr-3 py-1 text-sm"
                    >
                      <Avatar name={u.username} src={u.avatar} size="w-6 h-6 text-xs" />
                      {u.username}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 p-4 border-t border-line flex gap-2">
              <button
                onClick={() => setStep(1)}
                disabled={busy}
                className="rounded-xl bg-soft text-main font-medium px-5 py-3 hover:opacity-80 transition"
              >
                Back
              </button>
              <button
                onClick={create}
                disabled={!name.trim() || busy}
                className="flex-1 rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
              >
                {busy ? "Creating..." : "Create group"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}