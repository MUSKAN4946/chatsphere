import { useEffect, useRef, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useSettings, wallpapers } from "../context/SettingsContext";
import Settings from "../components/Settings";
import Avatar from "../components/Avatar";

const fmtTime = (d) =>
  new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const fmtList = (d) => {
  const date = new Date(d);
  if (date.toDateString() === new Date().toDateString()) return fmtTime(d);
  return date.toLocaleDateString([], { day: "2-digit", month: "short" });
};

const lastOf = (m) => ({
  text: m.text,
  sender: m.sender,
  createdAt: m.createdAt,
});

function WithDot({ online, children }) {
  return (
    <div className="relative shrink-0">
      {children}
      {online && (
        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-green-500 border-2 border-surface" />
      )}
    </div>
  );
}

export default function Chat() {
  const { user } = useAuth();
  const { socket, online } = useSocket();
  const { settings } = useSettings();

  const [users, setUsers] = useState([]);
  const [convs, setConvs] = useState({});
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const selectedRef = useRef(null);
  const bottomRef = useRef(null);

  const wallpaper =
    wallpapers.find((w) => w.id === settings.wallpaper) || wallpapers[0];

  // ---------- load people ----------
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get("/api/users", { params: { search } });
        setUsers(data);
      } catch {
        setUsers([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, refresh]);

  // ---------- load last messages + unread counts ----------
  useEffect(() => {
    api
      .get("/api/messages/conversations")
      .then(({ data }) => {
        const map = {};
        data.forEach((c) => (map[c.userId] = c));
        setConvs(map);
      })
      .catch(() => {});
  }, []);

  // ---------- live incoming messages ----------
  useEffect(() => {
    if (!socket) return;

    const onNew = (msg) => {
      const partner = msg.sender;
      const current = selectedRef.current;

      if (current && current._id === partner) {
        setMessages((prev) => [...prev, msg]);
        api.put(`/api/messages/read/${partner}`).catch(() => {});
        setConvs((prev) => ({
          ...prev,
          [partner]: { userId: partner, last: lastOf(msg), unread: 0 },
        }));
      } else {
        setConvs((prev) => ({
          ...prev,
          [partner]: {
            userId: partner,
            last: lastOf(msg),
            unread: (prev[partner]?.unread || 0) + 1,
          },
        }));
      }
    };

    socket.on("message:new", onNew);
    return () => socket.off("message:new", onNew);
  }, [socket]);

  // ---------- auto scroll ----------
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, selected]);

  // ---------- actions ----------
  const openChat = async (u) => {
    selectedRef.current = u;
    setSelected(u);
    setMessages([]);
    setError("");
    setText("");
    try {
      const { data } = await api.get(`/api/messages/${u._id}`);
      setMessages(data);
      await api.put(`/api/messages/read/${u._id}`);
      setConvs((prev) =>
        prev[u._id] ? { ...prev, [u._id]: { ...prev[u._id], unread: 0 } } : prev
      );
    } catch {
      setError("Could not load messages");
    }
  };

  const closeChat = () => {
    selectedRef.current = null;
    setSelected(null);
  };

  const send = () => {
    const body = text.trim();
    if (!body || !socket || !selected) return;
    const to = selected._id;
    setText("");

    socket.emit("message:send", { to, text: body }, (res) => {
      if (res?.error) {
        setError(res.error);
        return;
      }
      setError("");
      if (selectedRef.current?._id === to) {
        setMessages((prev) => [...prev, res.message]);
      }
      setConvs((prev) => ({
        ...prev,
        [to]: { userId: to, last: lastOf(res.message), unread: 0 },
      }));
    });
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && settings.enterToSend) {
      e.preventDefault();
      send();
    }
  };

  const blockUser = async () => {
    if (!window.confirm(`Block ${selected.username}?`)) return;
    try {
      await api.post(`/api/users/block/${selected._id}`);
      setUsers((prev) => prev.filter((u) => u._id !== selected._id));
      closeChat();
    } catch {
      /* ignore */
    }
  };

  // chatted people first (latest on top), then the rest A-Z
  const list = [...users].sort((a, b) => {
    const ta = convs[a._id]?.last?.createdAt;
    const tb = convs[b._id]?.last?.createdAt;
    if (ta && tb) return new Date(tb) - new Date(ta);
    if (ta) return -1;
    if (tb) return 1;
    return a.username.localeCompare(b.username);
  });

  return (
    <div className="h-screen flex bg-app overflow-hidden">
      {/* ---------- Sidebar ---------- */}
      <aside
        className={`${
          selected ? "hidden md:flex" : "flex"
        } w-full md:w-96 flex-col bg-surface border-r border-line`}
      >
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-primary to-accent text-white">
          <div className="flex items-center gap-3">
            <Avatar
              name={user?.username}
              src={user?.avatar}
              glass
              size="w-10 h-10"
            />
            <div>
              <p className="font-semibold leading-tight">{user?.username}</p>
              <p className="text-xs text-white/80">
                {socket?.connected ? "Connected" : "ChatSphere"}
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="rounded-full p-2 hover:bg-white/20 transition"
            title="Settings"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-6 h-6"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
          </button>
        </div>

        <div className="p-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people by username"
            className="w-full rounded-xl bg-soft px-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <div className="flex-1 overflow-y-auto">
          {list.length === 0 ? (
            <p className="text-center text-sm text-muted mt-10 px-6">
              {search
                ? "No user found with that username."
                : "No other users yet. Ask a friend to sign up!"}
            </p>
          ) : (
            list.map((u) => {
              const c = convs[u._id];
              const preview = c
                ? `${c.last.sender === user.id ? "You: " : ""}${c.last.text}`
                : u.bio || "Tap to start chatting";
              return (
                <button
                  key={u._id}
                  onClick={() => openChat(u)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition ${
                    selected?._id === u._id ? "bg-soft" : ""
                  }`}
                >
                  <WithDot online={online.has(u._id)}>
                    <Avatar name={u.username} src={u.avatar} />
                  </WithDot>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium text-main truncate">
                        {u.username}
                      </p>
                      {c && (
                        <span
                          className={`text-xs shrink-0 ${
                            c.unread > 0
                              ? "text-primary font-semibold"
                              : "text-muted"
                          }`}
                        >
                          {fmtList(c.last.createdAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm truncate ${
                          c?.unread > 0 ? "text-main font-medium" : "text-muted"
                        }`}
                      >
                        {preview}
                      </p>
                      {c?.unread > 0 && (
                        <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-xs font-semibold flex items-center justify-center">
                          {c.unread > 99 ? "99+" : c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ---------- Chat panel ---------- */}
      <main
        className={`${
          selected ? "flex" : "hidden md:flex"
        } flex-1 flex-col bg-app min-w-0`}
      >
        {selected ? (
          <>
            {/* header */}
            <div className="flex items-center gap-3 px-4 py-3 bg-surface border-b border-line">
              <button
                onClick={closeChat}
                className="md:hidden rounded-full p-2 hover:bg-soft"
                title="Back"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-6 h-6 text-main"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <WithDot online={online.has(selected._id)}>
                <Avatar
                  name={selected.username}
                  src={selected.avatar}
                  size="w-10 h-10"
                />
              </WithDot>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-main truncate">
                  {selected.username}
                </p>
                <p
                  className={`text-xs truncate ${
                    online.has(selected._id) ? "text-green-500" : "text-muted"
                  }`}
                >
                  {online.has(selected._id) ? "online" : "offline"}
                </p>
              </div>
              <button
                onClick={blockUser}
                className="rounded-lg border border-line px-3 py-1.5 text-sm text-red-500 hover:bg-soft transition"
                title="Block user"
              >
                🚫 Block
              </button>
            </div>

            {/* messages */}
            <div
              style={{ backgroundColor: "var(--bg)", ...wallpaper.style }}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-2"
            >
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center rounded-2xl bg-surface/80 backdrop-blur px-6 py-4 border border-line">
                    <p className="text-lg font-medium text-main">
                      Say hi to {selected.username} 👋
                    </p>
                    <p className="text-sm mt-1 text-muted">
                      Your messages will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.sender === user.id;
                  return (
                    <div
                      key={m._id}
                      className={`flex ${mine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[80%] md:max-w-[65%] rounded-2xl px-4 py-2 shadow-sm ${
                          mine
                            ? "bg-primary text-white rounded-br-md"
                            : "bg-surface text-main border border-line rounded-bl-md"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {m.text}
                        </p>
                        <p
                          className={`text-[10px] mt-1 text-right ${
                            mine ? "text-white/70" : "text-muted"
                          }`}
                        >
                          {fmtTime(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* error */}
            {error && (
              <div className="px-4 py-2 bg-red-500 text-white text-sm">
                {error}
              </div>
            )}

            {/* input */}
            <div className="flex items-end gap-3 p-3 bg-surface border-t border-line">
              <textarea
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={
                  settings.enterToSend
                    ? "Type a message (Enter to send)"
                    : "Type a message"
                }
                className="flex-1 max-h-32 resize-none rounded-2xl bg-soft px-5 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                onClick={send}
                disabled={!text.trim()}
                className="rounded-full bg-primary text-white px-6 py-3 text-sm font-semibold hover:opacity-90 transition disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </>
        ) : (
          <div
            style={{ backgroundColor: "var(--bg)", ...wallpaper.style }}
            className="flex-1 flex items-center justify-center p-6"
          >
            <div className="text-center rounded-3xl bg-surface/80 backdrop-blur px-10 py-8 border border-line">
              <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg mb-5">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-10 h-10"
                >
                  <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.7-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-main">ChatSphere</h2>
              <p className="text-muted mt-1">
                Select a person to start chatting
              </p>
            </div>
          </div>
        )}
      </main>

      {showSettings && (
        <Settings
          onClose={() => {
            setShowSettings(false);
            setRefresh((r) => r + 1);
          }}
        />
      )}
    </div>
  );
}