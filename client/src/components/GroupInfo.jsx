import { useEffect, useRef, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import { squarePhoto } from "../groupUtils";

export default function GroupInfo({
  group,
  me,
  onClose,
  onToast,
  onChanged,
  onLeft,
}) {
  const isAdmin = group.admins.includes(me.id);
  const isCreator = String(group.createdBy) === me.id;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  const [adding, setAdding] = useState(false);
  const [users, setUsers] = useState([]);
  const [pick, setPick] = useState(new Set());
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => setName(group.name), [group.name]);

  // sabhi API calls yahin se
  const run = async (fn, okMsg) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      if (okMsg) onToast(okMsg);
      await onChanged();
      return true;
    } catch (err) {
      onToast(err.response?.data?.message || "Something went wrong");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (!name.trim()) return;
    const ok = await run(
      () => api.put(`/api/groups/${group._id}`, { name: name.trim() }),
      "Group name updated ✅"
    );
    if (ok) setEditing(false);
  };

  const changePhoto = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const avatar = await squarePhoto(file);
      run(
        () => api.put(`/api/groups/${group._id}`, { avatar }),
        "Group photo updated ✅"
      );
    } catch {
      onToast("Could not read this photo");
    }
  };

  const openAdd = async () => {
    setAdding(true);
    try {
      const { data } = await api.get("/api/users");
      const have = new Set(group.members.map((m) => m._id));
      setUsers(data.filter((u) => !have.has(u._id)));
    } catch {
      setUsers([]);
    }
  };

  const addMembers = async () => {
    const ok = await run(
      () => api.post(`/api/groups/${group._id}/members`, { ids: [...pick] }),
      "Members added ✅"
    );
    if (ok) {
      setAdding(false);
      setPick(new Set());
    }
  };

  const remove = (m) => {
    if (!window.confirm(`Remove ${m.username} from the group?`)) return;
    run(
      () => api.delete(`/api/groups/${group._id}/members/${m._id}`),
      `${m.username} removed`
    );
  };

  const toggleAdmin = (m, make) =>
    run(
      () => api.put(`/api/groups/${group._id}/admins/${m._id}`, { admin: make }),
      make ? `${m.username} is now an admin` : `${m.username} is no longer an admin`
    );

  const leave = async () => {
    if (!window.confirm("Leave this group?")) return;
    setBusy(true);
    try {
      await api.post(`/api/groups/${group._id}/leave`);
      onLeft();
    } catch (err) {
      onToast(err.response?.data?.message || "Could not leave");
      setBusy(false);
    }
  };

  // admin pehle, phir naam ke hisaab se
  const members = [...group.members].sort((a, b) => {
    const aa = group.admins.includes(a._id);
    const bb = group.admins.includes(b._id);
    if (aa !== bb) return aa ? -1 : 1;
    return a.username.localeCompare(b.username);
  });

  const addList = users.filter((u) =>
    u.username.toLowerCase().includes(query.trim().toLowerCase())
  );

  const small =
    "rounded-full border px-3 py-1 text-xs font-medium transition disabled:opacity-50";

  /* ---------- member add karne wali screen ---------- */
  if (adding) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
        onClick={() => setAdding(false)}
      >
        <div
          className="w-full sm:max-w-sm h-full sm:h-auto sm:max-h-[90vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
            <h3 className="text-lg font-bold">Add members</h3>
            <button
              onClick={() => setAdding(false)}
              className="rounded-full w-9 h-9 hover:bg-white/20 transition"
            >
              ✕
            </button>
          </div>

          <div className="shrink-0 p-3">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name"
              className="w-full rounded-full bg-soft px-5 py-2.5 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {addList.length === 0 ? (
              <p className="text-center text-sm text-muted py-8">
                Everyone is already in this group.
              </p>
            ) : (
              addList.map((u) => (
                <button
                  key={u._id}
                  onClick={() =>
                    setPick((prev) => {
                      const n = new Set(prev);
                      if (n.has(u._id)) n.delete(u._id);
                      else n.add(u._id);
                      return n;
                    })
                  }
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-soft transition"
                >
                  <Avatar name={u.username} src={u.avatar} size="w-11 h-11" />
                  <span className="flex-1 min-w-0 font-medium truncate">
                    {u.username}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-md border-2 flex items-center justify-center text-sm ${
                      pick.has(u._id)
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
              onClick={addMembers}
              disabled={!pick.size || busy}
              className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
            >
              {pick.size ? `Add ${pick.size}` : "Select people"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- group info ---------- */
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm h-full sm:h-auto sm:max-h-[92vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 bg-gradient-to-br from-primary to-accent text-white px-6 pt-5 pb-7">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold">Group info</h3>
            <button
              onClick={onClose}
              className="rounded-full w-9 h-9 hover:bg-white/20 transition"
            >
              ✕
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              changePhoto(f);
            }}
          />

          <div className="flex flex-col items-center text-center">
            <div className="relative">
              {group.avatar ? (
                <Avatar
                  name={group.name}
                  src={group.avatar}
                  glass
                  size="w-28 h-28 text-5xl"
                  zoom
                />
              ) : (
                <span className="w-28 h-28 rounded-full bg-white/25 flex items-center justify-center text-5xl">
                  👥
                </span>
              )}
              {isAdmin && (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-white text-primary flex items-center justify-center shadow-lg"
                  title="Change group photo"
                >
                  📷
                </button>
              )}
            </div>

            {editing ? (
              <div className="mt-3 flex items-center gap-2 w-full max-w-xs">
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 40))}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  className="flex-1 min-w-0 rounded-xl bg-white/20 px-3 py-2 text-center text-lg font-bold text-white outline-none"
                />
                <button
                  onClick={saveName}
                  disabled={busy}
                  className="rounded-full bg-white text-primary w-9 h-9 font-bold"
                >
                  ✓
                </button>
              </div>
            ) : (
              <p className="mt-3 text-2xl font-bold flex items-center gap-2">
                {group.name}
                {isAdmin && (
                  <button
                    onClick={() => setEditing(true)}
                    className="text-base opacity-80 hover:opacity-100"
                    title="Rename"
                  >
                    ✏️
                  </button>
                )}
              </p>
            )}
            <p className="text-sm text-white/80">
              Group · {group.members.length} members
            </p>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {isAdmin && (
            <button
              onClick={openAdd}
              className="w-full flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left hover:bg-soft transition"
            >
              <span className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center text-lg">
                ➕
              </span>
              <span className="font-medium text-main">Add members</span>
            </button>
          )}

          <div className="rounded-2xl border border-line bg-surface overflow-hidden divide-y divide-line">
            <p className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
              {group.members.length} members
            </p>
            {members.map((m) => {
              const mAdmin = group.admins.includes(m._id);
              const mCreator = String(group.createdBy) === m._id;
              const isMe = m._id === me.id;
              const canRemove =
                isAdmin && !isMe && !mCreator && (!mAdmin || isCreator);

              return (
                <div key={m._id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar name={m.username} src={m.avatar} size="w-11 h-11" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-main truncate">
                      {m.username}
                      {isMe ? " (You)" : ""}
                    </p>
                    {mAdmin && (
                      <p className="text-[11px] font-semibold text-primary">
                        {mCreator ? "Creator · Admin" : "Group admin"}
                      </p>
                    )}
                  </div>

                  {isAdmin && !isMe && (
                    <div className="flex flex-col gap-1 items-end shrink-0">
                      {!mAdmin ? (
                        <button
                          onClick={() => toggleAdmin(m, true)}
                          disabled={busy}
                          className={`${small} border-primary text-primary hover:bg-primary hover:text-white`}
                        >
                          Make admin
                        </button>
                      ) : (
                        !mCreator && (
                          <button
                            onClick={() => toggleAdmin(m, false)}
                            disabled={busy}
                            className={`${small} border-line text-muted hover:bg-soft`}
                          >
                            Dismiss admin
                          </button>
                        )
                      )}
                      {canRemove && (
                        <button
                          onClick={() => remove(m)}
                          disabled={busy}
                          className={`${small} border-red-300 text-red-500 hover:bg-red-500 hover:text-white`}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            onClick={leave}
            disabled={busy}
            className="w-full flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left text-red-500 hover:bg-soft transition disabled:opacity-50"
          >
            <span className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-lg">
              🚪
            </span>
            <span className="font-medium">Leave group</span>
          </button>
        </div>
      </div>
    </div>
  );
}