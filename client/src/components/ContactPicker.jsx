import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";

export default function ContactPicker({ onClose, onPick }) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get("/api/users", {
          params: { search: query.replace(/^@/, "").trim() },
        });
        setUsers(data);
      } catch {
        setUsers([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  return (
    <div
      className="fixed inset-0 z-[78] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface text-main shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          <h3 className="text-lg font-bold">👤 Send contact</h3>
          <button
            onClick={onClose}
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
            placeholder="Search name or @username"
            className="w-full rounded-full bg-soft px-5 py-2.5 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <div className="flex-1 overflow-y-auto pb-2">
          {loading ? (
            <p className="text-center text-sm text-muted py-8">Loading...</p>
          ) : users.length === 0 ? (
            <p className="text-center text-sm text-muted py-8">No users found.</p>
          ) : (
            users.map((u) => (
              <button
                key={u._id}
                onClick={() => onPick({ id: u._id, username: u.username })}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-soft transition"
              >
                <Avatar name={u.username} src={u.avatar} size="w-11 h-11" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{u.username}</p>
                  <p className="text-xs text-muted truncate">
                    {u.bio || "Hey there! I am using ChatSphere"}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}