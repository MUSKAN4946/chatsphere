import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";

const fmt = (d) =>
  new Date(d).toLocaleString([], {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

// partner di ho toh sirf us chat ke starred, nahi di toh saari chats ke
export default function StarredMessages({ partner, onClose, onOpen }) {
  const [items, setItems] = useState(null);

  useEffect(() => {
    api
      .get("/api/messages/starred")
      .then(({ data }) =>
        setItems(partner ? data.filter((m) => m.partner._id === partner._id) : data)
      )
      .catch(() => setItems([]));
  }, [partner?._id]);

  const unstar = async (e, id) => {
    e.stopPropagation();
    try {
      await api.put(`/api/messages/${id}/star`);
      setItems((prev) => prev.filter((m) => m._id !== id));
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md h-full sm:h-auto sm:max-h-[85vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center gap-3 bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          {partner && (
            <Avatar
              name={partner.username}
              src={partner.avatar}
              glass
              size="w-10 h-10"
            />
          )}
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold leading-tight">
              ⭐ Starred messages
            </h3>
            <p className="text-xs text-white/80 truncate">
              {partner ? `with ${partner.username}` : "From all your chats"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {items === null ? (
            <p className="text-center text-muted py-10">Loading...</p>
          ) : items.length === 0 ? (
            <div className="text-center py-12 px-6">
              <p className="text-4xl mb-2">⭐</p>
              <p className="font-medium text-main">No starred messages</p>
              <p className="text-sm text-muted mt-1">
                Tap ⌄ on a message and choose Star to save it here.
              </p>
            </div>
          ) : (
            items.map((m) => (
              <div
                key={m._id}
                onClick={() => onOpen(m._id, m.partner)}
                className="cursor-pointer rounded-2xl bg-surface border border-line p-3 hover:bg-soft transition"
              >
                <div className="flex items-center gap-2 mb-1">
                  {!partner && (
                    <Avatar
                      name={m.partner.username}
                      src={m.partner.avatar}
                      size="w-7 h-7 text-xs"
                    />
                  )}
                  <p className="text-sm font-semibold text-primary truncate flex-1">
                    {partner
                      ? m.fromMe
                        ? "You"
                        : partner.username
                      : m.fromMe
                      ? `You → ${m.partner.username}`
                      : m.partner.username}
                  </p>
                  <span className="text-xs text-muted shrink-0">
                    {fmt(m.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-main whitespace-pre-wrap break-words">
                  {m.text}
                </p>
                <button
                  onClick={(e) => unstar(e, m._id)}
                  className="mt-2 text-xs text-primary font-medium hover:underline"
                >
                  Unstar
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}