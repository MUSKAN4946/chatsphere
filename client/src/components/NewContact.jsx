import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";

export default function NewContact({ onClose, onOpen, onToast }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const link = window.location.origin;
  const inviteText = `Join me on ChatSphere! Sign up and chat with me: ${link}`;

  useEffect(() => {
    const q = query.replace(/^@/, "").trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get("/api/users", { params: { search: q } });
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const copyInvite = () =>
    navigator.clipboard
      ?.writeText(inviteText)
      .then(() => onToast("Invite message copied 📋"))
      .catch(() => onToast("Could not copy"));

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "ChatSphere",
          text: "Join me on ChatSphere!",
          url: link,
        });
      } catch {
        /* cancelled */
      }
    } else {
      copyInvite();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md h-full sm:h-auto sm:max-h-[88vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-6 py-5">
          <div>
            <h3 className="text-xl font-bold">New contact</h3>
            <p className="text-xs text-white/80">Find a friend by @username</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="@username"
            className="w-full rounded-2xl bg-soft px-5 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
          />

          {query.trim() && (
            <div className="rounded-2xl border border-line bg-surface overflow-hidden divide-y divide-line">
              {loading ? (
                <p className="p-4 text-sm text-muted text-center">Searching...</p>
              ) : results.length === 0 ? (
                <p className="p-4 text-sm text-muted text-center">
                  No one found with that username. Invite them below 👇
                </p>
              ) : (
                results.map((u) => (
                  <div key={u._id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={u.username} src={u.avatar} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-main truncate">
                        @{u.username}
                      </p>
                      <p className="text-xs text-muted truncate">
                        {u.bio || "Hey there! I am using ChatSphere"}
                      </p>
                    </div>
                    <button
                      onClick={() => onOpen(u)}
                      className="rounded-full bg-primary text-white text-sm font-semibold px-4 py-1.5 hover:opacity-90 transition"
                    >
                      Message
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="font-semibold text-main">Invite a friend</p>
            <p className="text-sm text-muted mt-1">
              Friend not on ChatSphere yet? Send them the link. They sign up and
              you can find them here.
            </p>
            <div className="mt-3 rounded-xl bg-soft px-3 py-2 text-xs text-muted break-all">
              {link}
            </div>
            <div className="mt-3 flex gap-2">
              <button
                onClick={copyInvite}
                className="flex-1 rounded-xl bg-soft text-main font-medium py-2.5 text-sm hover:opacity-80 transition"
              >
                📋 Copy invite
              </button>
              <button
                onClick={shareInvite}
                className="flex-1 rounded-xl bg-primary text-white font-semibold py-2.5 text-sm hover:opacity-90 transition"
              >
                Share
              </button>
            </div>
            <p className="text-[11px] text-muted mt-3">
              Right now the link is localhost (only works on your laptop). After
              deploy it becomes your real website link.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}