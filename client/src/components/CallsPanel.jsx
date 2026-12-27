import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import Icon from "./Icon";
import { useSocket } from "../context/SocketContext";
import { useCall } from "../context/CallContext";

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

const timeOf = (d) =>
  new Date(d)
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    .toLowerCase();

const listTime = (d) =>
  sameDay(d, Date.now())
    ? timeOf(d)
    : new Date(d).toLocaleDateString("en-GB");

const dayLabel = (d) => {
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (sameDay(d, Date.now())) return "Today";
  if (sameDay(d, y)) return "Yesterday";
  return new Date(d).toLocaleDateString("en-GB");
};

const dur = (s) => {
  if (!s) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}h ${m}m ${r}s` : m ? `${m}m ${r}s` : `${r}s`;
};

// ek call ka naam
const label = (c) =>
  c.dir === "out"
    ? c.status === "busy"
      ? "Busy"
      : "Outgoing"
    : c.status === "answered"
    ? "Incoming"
    : c.status === "declined"
    ? "Declined"
    : "Missed";

const isMissed = (c) => c.dir === "in" && c.status !== "answered";

const arrow = (c) =>
  c.dir === "out" ? "↗" : c.status === "answered" ? "↙" : "↙";

export default function CallsPanel() {
  const { socket } = useSocket();
  const { startCall } = useCall();

  const [data, setData] = useState({ peers: {}, calls: [] });
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const [info, setInfo] = useState(null); // peerId

  const load = () =>
    api
      .get("/api/calls")
      .then(({ data }) => setData(data))
      .catch(() => {})
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  // call khatam hote hi list taaza (server ko save karne ka samay do)
  useEffect(() => {
    if (!socket) return;
    let t;
    const h = () => {
      clearTimeout(t);
      t = setTimeout(load, 900);
    };
    socket.on("call:ended", h);
    return () => {
      clearTimeout(t);
      socket.off("call:ended", h);
    };
  }, [socket]);

  // ek ke baad ek wali same calls ek row mein "(2)"
  const rows = [];
  data.calls.forEach((c) => {
    const prev = rows[rows.length - 1];
    if (
      prev &&
      prev.peerId === c.peerId &&
      prev.dir === c.dir &&
      label(prev) === label(c) &&
      sameDay(prev.createdAt, c.createdAt)
    ) {
      prev.count += 1;
    } else {
      rows.push({ ...c, count: 1 });
    }
  });

  const clearLog = async () => {
    setMenu(false);
    if (!window.confirm("Clear your entire call log?")) return;
    try {
      await api.delete("/api/calls");
      setData({ peers: {}, calls: [] });
    } catch {
      /* ignore */
    }
  };

  const callBack = (peer, video) => startCall(peer, video);

  const openChat = (peer) => {
    setInfo(null);
    window.dispatchEvent(
      new CustomEvent("chat:open-user", {
        detail: { id: peer._id, username: peer.username },
      })
    );
  };

  /* ---------- Call info (ek insaan ki saari calls) ---------- */
  const infoPeer = info ? data.peers[info] : null;
  const infoCalls = info ? data.calls.filter((c) => c.peerId === info) : [];
  const groups = [];
  infoCalls.forEach((c) => {
    const key = dayLabel(c.createdAt);
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.items.push(c);
    else groups.push({ key, items: [c] });
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* header */}
      <div className="shrink-0 flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-2xl font-bold text-main">Calls</h2>
        <div className="relative">
          <button
            onClick={() => setMenu(!menu)}
            className="w-10 h-10 rounded-full text-xl text-main hover:bg-soft transition"
            title="Menu"
          >
            ⋮
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-full mt-1 z-20 w-48 rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm">
                <button
                  onClick={clearLog}
                  className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition"
                >
                  🗑️ Clear call log
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <p className="shrink-0 px-5 pb-2 text-sm font-semibold text-main">Recent</p>

      {/* list */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <p className="text-center text-sm text-muted mt-10">Loading...</p>
        ) : rows.length === 0 ? (
          <div className="text-center px-8 mt-16">
            <div className="mx-auto w-20 h-20 rounded-full bg-soft flex items-center justify-center text-3xl">
              📞
            </div>
            <p className="mt-4 font-semibold text-main">No calls yet</p>
            <p className="mt-1 text-sm text-muted">
              Open a chat and tap the phone or video icon to call a friend.
            </p>
          </div>
        ) : (
          rows.map((c) => {
            const peer = data.peers[c.peerId];
            if (!peer) return null;
            const missed = isMissed(c);
            return (
              <div
                key={c._id}
                onClick={() => setInfo(c.peerId)}
                className="flex items-center gap-3 px-5 py-3 hover:bg-soft cursor-pointer transition"
              >
                <Avatar name={peer.username} src={peer.avatar} size="w-12 h-12" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`font-medium truncate ${
                        missed ? "text-red-500" : "text-main"
                      }`}
                    >
                      {peer.username}
                      {c.count > 1 ? ` (${c.count})` : ""}
                    </p>
                    <span className="text-xs text-muted shrink-0">
                      {listTime(c.createdAt)}
                    </span>
                  </div>
                  <p
                    className={`text-sm flex items-center gap-1.5 ${
                      missed ? "text-red-500" : "text-muted"
                    }`}
                  >
                    <span>{arrow(c)}</span>
                    <span>{c.video ? "🎥" : "📞"}</span>
                    <span>{label(c)}</span>
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    callBack(peer, c.video);
                  }}
                  className="shrink-0 w-10 h-10 rounded-full text-primary hover:bg-line/60 flex items-center justify-center transition"
                  title={c.video ? "Video call" : "Voice call"}
                >
                  <Icon name={c.video ? "video" : "phone"} className="w-5 h-5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* ---------- Call info ---------- */}
      {infoPeer && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setInfo(null)}
        >
          <div
            className="w-full sm:max-w-md h-full sm:h-auto sm:max-h-[90vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center gap-3 px-4 py-4 border-b border-line bg-surface">
              <button
                onClick={() => setInfo(null)}
                className="w-10 h-10 rounded-full text-xl text-main hover:bg-soft transition"
                title="Back"
              >
                ←
              </button>
              <h3 className="text-lg font-bold text-main">Call info</h3>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="flex flex-col items-center px-6 py-6 bg-surface border-b border-line">
                <Avatar
                  name={infoPeer.username}
                  src={infoPeer.avatar}
                  size="w-24 h-24 text-4xl"
                />
                <p className="mt-3 text-xl font-bold text-main">
                  {infoPeer.username}
                </p>

                <div className="mt-5 flex items-start gap-6">
                  {[
                    ["💬", "Message", () => openChat(infoPeer)],
                    ["📞", "Voice", () => callBack(infoPeer, false)],
                    ["🎥", "Video", () => callBack(infoPeer, true)],
                  ].map(([icon, name, fn]) => (
                    <div key={name} className="flex flex-col items-center gap-1.5">
                      <button
                        onClick={fn}
                        className="w-14 h-14 rounded-full bg-soft hover:bg-line/70 flex items-center justify-center text-xl transition"
                      >
                        {icon}
                      </button>
                      <span className="text-xs text-muted">{name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {groups.map((g) => (
                <div key={g.key} className="px-5 py-4">
                  <p className="text-sm font-semibold text-muted mb-2">{g.key}</p>
                  {g.items.map((c) => {
                    const missed = isMissed(c);
                    return (
                      <div
                        key={c._id}
                        className="flex items-center gap-3 py-2.5"
                      >
                        <span
                          className={`w-9 text-center text-lg ${
                            missed ? "text-red-500" : "text-muted"
                          }`}
                        >
                          {c.video ? "🎥" : "📞"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-medium ${
                              missed ? "text-red-500" : "text-main"
                            }`}
                          >
                            {label(c)} {c.video ? "video" : "voice"} call
                          </p>
                          <p className="text-xs text-muted">
                            {timeOf(c.createdAt)}
                          </p>
                        </div>
                        <span className="text-sm text-muted">
                          {dur(c.duration)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}