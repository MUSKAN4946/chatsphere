import { useEffect, useRef, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import { attLabel } from "./MessageBody";

const fire = (type, id, extra = {}) =>
  window.dispatchEvent(
    new CustomEvent("msg:action", { detail: { type, id, ...extra } })
  );

const previewOf = (m) =>
  m.attachment?.once ? attLabel(m.attachment) : m.text || attLabel(m.attachment);

function Sheet({ title, onClose, children, footer }) {
  return (
    <div
      className="fixed inset-0 z-[78] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface text-main shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          <h3 className="text-lg font-bold">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
        {footer && <div className="shrink-0 p-4 border-t border-line">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- pin kitne din ---------- */
function PinDialog({ onClose, onPin }) {
  const [days, setDays] = useState(7);
  const opts = [
    [1, "24 hours"],
    [7, "7 days"],
    [30, "30 days"],
  ];

  return (
    <Sheet
      title="📌 Pin message"
      onClose={onClose}
      footer={
        <button
          onClick={() => onPin(days)}
          className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition"
        >
          Pin
        </button>
      }
    >
      <p className="px-5 pt-4 pb-2 text-sm text-muted">
        Choose how long the message stays pinned.
      </p>
      {opts.map(([d, label]) => (
        <button
          key={d}
          onClick={() => setDays(d)}
          className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-soft transition"
        >
          <span
            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
              days === d ? "border-primary" : "border-line"
            }`}
          >
            {days === d && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
          </span>
          <span className="font-medium">{label}</span>
        </button>
      ))}
    </Sheet>
  );
}

/* ---------- forward ---------- */
function ForwardDialog({ items, me, onClose, onDone, onToast }) {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/api/users")
      .then(({ data }) => setUsers(data))
      .catch(() => {});
  }, []);

  const all = [
    { _id: me.id, username: `${me.username} (You)`, avatar: me.avatar },
    ...users,
  ].filter((u) =>
    u.username.toLowerCase().includes(query.trim().toLowerCase())
  );

  const toggle = (id) =>
    setSel((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else if (n.size < 10) n.add(id);
      else onToast("You can forward to 10 chats at a time");
      return n;
    });

  const send = async () => {
    if (!sel.size || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post("/api/messages/forward", {
        ids: items.map((m) => m._id),
        to: [...sel],
      });
      onDone(data.messages, sel.size);
    } catch (err) {
      onToast(err.response?.data?.message || "Could not forward");
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={`↪ Forward ${items.length > 1 ? `${items.length} messages` : "message"}`}
      onClose={onClose}
      footer={
        <button
          onClick={send}
          disabled={!sel.size || busy}
          className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
        >
          {busy ? "Sending..." : sel.size ? `Send to ${sel.size}` : "Choose chats"}
        </button>
      }
    >
      <div className="p-3">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name"
          className="w-full rounded-full bg-soft px-5 py-2.5 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      {all.map((u) => (
        <button
          key={u._id}
          onClick={() => toggle(u._id)}
          className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-soft transition"
        >
          <Avatar name={u.username} src={u.avatar} size="w-11 h-11" />
          <span className="flex-1 min-w-0 font-medium truncate">{u.username}</span>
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
      ))}
    </Sheet>
  );
}

/* ---------- delete ---------- */
function DeleteDialog({ count, canAll, onClose, onDelete }) {
  return (
    <div
      className="fixed inset-0 z-[78] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs rounded-3xl bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-main mb-1">
          Delete {count} {count > 1 ? "messages" : "message"}?
        </h3>
        <p className="text-sm text-muted mb-4">Choose how you want to delete.</p>
        <div className="space-y-2">
          <button
            onClick={() => onDelete("me")}
            className="w-full rounded-xl bg-soft text-main font-medium py-3 hover:opacity-80 transition"
          >
            Delete for me
          </button>
          {canAll && (
            <button
              onClick={() => onDelete("everyone")}
              className="w-full rounded-xl bg-red-500 text-white font-medium py-3 hover:bg-red-600 transition"
            >
              Delete for everyone
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full rounded-xl text-primary font-medium py-3 hover:bg-soft transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- main ---------- */
export default function MessageLayer({
  messages,
  setMessages,
  user,
  selected,
  selectMode,
  setSelectMode,
  picked,
  setPicked,
  onToast,
  onJump,
  onChanged,
}) {
  const mref = useRef(messages);
  mref.current = messages;

  const [pinTarget, setPinTarget] = useState(null);
  const [fwd, setFwd] = useState(null);
  const [delOpen, setDelOpen] = useState(false);

  const isSelf = !!selected?.isSelf;

  const replace = (msg) =>
    setMessages((prev) => prev.map((x) => (x._id === msg._id ? msg : x)));

  const exitSelect = () => {
    setSelectMode(false);
    setPicked(new Set());
  };

  // chat badalne par sab band
  useEffect(() => {
    setSelectMode(false);
    setPicked(new Set());
    setPinTarget(null);
    setFwd(null);
    setDelOpen(false);
  }, [selected?._id]);

  // Esc se select band
  useEffect(() => {
    if (!selectMode) return;
    const k = (e) => e.key === "Escape" && exitSelect();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [selectMode]);

  const saveAs = (m) => {
    const url = m.attachment?.url;
    if (!url) return;
    const a = document.createElement("a");
    a.href = url.replace("/upload/", "/upload/fl_attachment/");
    a.download = m.attachment.name || "file";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    onToast("Downloading ⬇️");
  };

  const share = async (m) => {
    const url = m.attachment?.url;
    const data = { title: "ChatSphere", text: m.text || attLabel(m.attachment) };
    if (url) data.url = url;

    if (navigator.share) {
      try {
        await navigator.share(data);
      } catch {
        /* cancelled */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url || m.text || "");
      onToast("Copied to clipboard 📋");
    } catch {
      onToast("Could not share");
    }
  };

  // menu aur reaction pills se aane wale actions
  useEffect(() => {
    const h = async (e) => {
      const { type, id, emoji } = e.detail || {};
      const m = mref.current.find((x) => x._id === id);
      if (!m) return;

      try {
        if (type === "react") {
          const { data } = await api.put(`/api/messages/${id}/react`, { emoji });
          replace(data);
        } else if (type === "pin") {
          setPinTarget(m);
        } else if (type === "unpin") {
          const { data } = await api.delete(`/api/messages/${id}/pin`);
          replace(data);
          onToast("Message unpinned");
        } else if (type === "forward") {
          setFwd([m]);
        } else if (type === "select") {
          setSelectMode(true);
          setPicked(new Set([id]));
        } else if (type === "save") {
          saveAs(m);
        } else if (type === "share") {
          share(m);
        }
      } catch (err) {
        onToast(err.response?.data?.message || "Something went wrong");
      }
    };
    window.addEventListener("msg:action", h);
    return () => window.removeEventListener("msg:action", h);
  }, []);

  const doPin = async (days) => {
    const m = pinTarget;
    setPinTarget(null);
    try {
      const { data } = await api.put(`/api/messages/${m._id}/pin`, { days });
      replace(data);
      onToast("Message pinned 📌");
    } catch (err) {
      onToast(err.response?.data?.message || "Could not pin");
    }
  };

  /* ---------- select bar ke kaam ---------- */
  const chosen = () =>
    mref.current.filter((m) => picked.has(m._id) && !m.pending);

  const bulkStar = async () => {
    const list = chosen();
    if (!list.length) return;
    const allStarred = list.every((m) => m.starred);
    try {
      await Promise.all(
        list
          .filter((m) => (allStarred ? m.starred : !m.starred))
          .map((m) => api.put(`/api/messages/${m._id}/star`))
      );
      setMessages((prev) =>
        prev.map((x) => (picked.has(x._id) ? { ...x, starred: !allStarred } : x))
      );
      onToast(allStarred ? "Unstarred" : "Starred ⭐");
      exitSelect();
    } catch {
      onToast("Something went wrong");
    }
  };

  const bulkCopy = async () => {
    const text = chosen()
      .filter((m) => m.text)
      .map((m) => m.text)
      .join("\n");
    if (!text) return onToast("Nothing to copy");
    try {
      await navigator.clipboard.writeText(text);
      onToast("Copied 📋");
      exitSelect();
    } catch {
      onToast("Could not copy");
    }
  };

  const bulkForward = () => {
    const list = chosen().filter(
      (m) => !m.attachment?.once && !m.deletedForEveryone
    );
    if (!list.length) return onToast("These messages cannot be forwarded");
    setFwd(list);
  };

  const doDelete = async (scope) => {
    const list = chosen();
    setDelOpen(false);
    try {
      await Promise.all(
        list.map((m) =>
          api.delete(`/api/messages/${m._id}`, { params: { scope } })
        )
      );
      setMessages((prev) =>
        scope === "me"
          ? prev.filter((x) => !picked.has(x._id))
          : prev.map((x) =>
              picked.has(x._id)
                ? { ...x, deletedForEveryone: true, text: "", starred: false }
                : x
            )
      );
      onChanged();
      onToast("Messages deleted");
      exitSelect();
    } catch (err) {
      onToast(err.response?.data?.message || "Could not delete");
    }
  };

  const onForwardDone = (created, count) => {
    setMessages((prev) => {
      const have = new Set(prev.map((x) => x._id));
      const mine = created.filter(
        (x) => x.receiver === selected?._id && !have.has(x._id)
      );
      return mine.length ? [...prev, ...mine] : prev;
    });
    setFwd(null);
    exitSelect();
    onChanged();
    onToast(`Forwarded to ${count} ${count > 1 ? "chats" : "chat"} ↪️`);
  };

  /* ---------- pinned bar ---------- */
  const now = Date.now();
  const pins = messages
    .filter(
      (m) =>
        !m.pending &&
        !m.deletedForEveryone &&
        m.pinnedUntil &&
        new Date(m.pinnedUntil).getTime() > now
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const top = pins[0];

  const allMine =
    !isSelf && chosen().length > 0 && chosen().every((m) => m.sender === user.id);

  const barBtn =
    "w-10 h-10 rounded-full text-lg hover:bg-soft transition disabled:opacity-40";

  return (
    <>
      {/* select bar */}
      {selectMode && (
        <div className="flex items-center gap-1 px-3 py-2 bg-surface border-b border-line">
          <button onClick={exitSelect} className={barBtn} title="Cancel">
            ✕
          </button>
          <p className="flex-1 font-semibold text-main">
            {picked.size} selected
          </p>
          <button onClick={bulkStar} disabled={!picked.size} className={barBtn} title="Star">
            ⭐
          </button>
          <button onClick={bulkCopy} disabled={!picked.size} className={barBtn} title="Copy">
            📋
          </button>
          <button onClick={bulkForward} disabled={!picked.size} className={barBtn} title="Forward">
            ↪️
          </button>
          <button
            onClick={() => setDelOpen(true)}
            disabled={!picked.size}
            className={barBtn}
            title="Delete"
          >
            🗑️
          </button>
        </div>
      )}

      {/* pinned bar */}
      {top && !selectMode && (
        <div
          onClick={() => onJump(top._id)}
          className="flex items-center gap-3 px-4 py-2 bg-surface border-b border-line cursor-pointer hover:bg-soft transition"
        >
          <span className="text-lg">📌</span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-primary">
              Pinned message{pins.length > 1 ? ` · ${pins.length}` : ""}
            </p>
            <p className="text-sm text-main truncate">{previewOf(top)}</p>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              fire("unpin", top._id);
            }}
            className="w-8 h-8 rounded-full text-muted hover:bg-line/60 transition"
            title="Unpin"
          >
            ✕
          </button>
        </div>
      )}

      {pinTarget && <PinDialog onClose={() => setPinTarget(null)} onPin={doPin} />}

      {fwd && (
        <ForwardDialog
          items={fwd}
          me={user}
          onClose={() => setFwd(null)}
          onDone={onForwardDone}
          onToast={onToast}
        />
      )}

      {delOpen && (
        <DeleteDialog
          count={picked.size}
          canAll={allMine}
          onClose={() => setDelOpen(false)}
          onDelete={doDelete}
        />
      )}
    </>
  );
}