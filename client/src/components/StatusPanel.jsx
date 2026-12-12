import { useEffect, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import Icon from "./Icon";
import StatusCreator from "./StatusCreator";
import StatusViewer from "./StatusViewer";
import StatusPrivacy from "./StatusPrivacy";
import { useSocket } from "../context/SocketContext";

const fmt = (d) => {
  const date = new Date(d);
  const now = new Date();
  const t = date
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    .toLowerCase();
  return date.toDateString() === now.toDateString()
    ? `Today, ${t}`
    : `Yesterday, ${t}`;
};

function Ring({ unseen, children }) {
  return (
    <div
      className={`shrink-0 rounded-full p-[3px] ${
        unseen ? "bg-gradient-to-br from-primary to-accent" : "bg-line"
      }`}
    >
      <div className="rounded-full bg-surface p-[2px]">{children}</div>
    </div>
  );
}

function Row({ person, subtitle, unseen, onClick, action }) {
  return (
    <div className="flex items-center hover:bg-soft transition">
      <button
        onClick={onClick}
        className="flex-1 min-w-0 flex items-center gap-3 px-4 py-2.5 text-left"
      >
        <Ring unseen={unseen}>
          <Avatar name={person.username} src={person.avatar} size="w-12 h-12" />
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-main truncate">{person.username}</p>
          <p className="text-sm text-muted truncate">{subtitle}</p>
        </div>
      </button>
      {action}
    </div>
  );
}

// onSoon = Chat.jsx ka toast function
export default function StatusPanel({ user, onSoon: toast }) {
  const [feed, setFeed] = useState([]);
  const [mine, setMine] = useState([]);
  const [settings, setSettings] = useState({
    mode: "all",
    hiddenFrom: [],
    onlyWith: [],
  });
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createMode, setCreateMode] = useState("text");
  const [viewer, setViewer] = useState(null);
  const [menu, setMenu] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [showHidden, setShowHidden] = useState(false);

    const { socket } = useSocket();

  // dekhne wale ne reaction diya / hataya (apni taraf)
  const setReaction = (id, emoji) =>
    setFeed((prev) =>
      prev.map((g) => ({
        ...g,
        statuses: g.statuses.map((s) =>
          s._id === id ? { ...s, myReaction: emoji, viewed: true } : s
        ),
      }))
    );

  // mere status par naya viewer / reaction (live)
  useEffect(() => {
    if (!socket) return;

    const upsertViewer = (statusId, who, patch) =>
      setMine((prev) =>
        prev.map((s) => {
          if (s._id !== statusId) return s;
          const viewers = [...(s.viewers || [])];
          const i = viewers.findIndex((v) => v.user._id === who._id);
          if (i >= 0) viewers[i] = { ...viewers[i], ...patch };
          else viewers.push({ user: who, at: patch.at, reaction: "", reactedAt: null, ...patch });
          return { ...s, viewers };
        })
      );

    const onViewed = ({ statusId, user: who, at }) =>
      upsertViewer(statusId, who, { at });

    const onReaction = ({ statusId, user: who, emoji, at }) =>
      upsertViewer(statusId, who, {
        at,
        reaction: emoji,
        reactedAt: emoji ? at : null,
      });

    socket.on("status:viewed", onViewed);
    socket.on("status:reaction", onReaction);
    return () => {
      socket.off("status:viewed", onViewed);
      socket.off("status:reaction", onReaction);
    };
  }, [socket]);

  const load = async () => {
    try {
      const [f, m, s] = await Promise.all([
        api.get("/api/status/feed"),
        api.get("/api/status/mine"),
        api.get("/api/status/settings"),
      ]);
      setFeed(f.data);
      setMine(m.data);
      setSettings(s.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // right side "Share statuses" ke buttons yahi event bhejte hain
  useEffect(() => {
    const open = (e) => {
      setCreateMode(e.detail?.mode || "text");
      setCreating(true);
    };
    window.addEventListener("status:create", open);
    return () => window.removeEventListener("status:create", open);
  }, []);

  const startCreate = (mode = "text") => {
    setCreateMode(mode);
    setCreating(true);
  };

  const privacyLabel =
    settings.mode === "only"
      ? `${settings.onlyWith.length} included`
      : settings.mode === "except" && settings.hiddenFrom.length
      ? `${settings.hiddenFrom.length} excluded`
      : "Everyone";

  const visible = feed.filter((g) => !g.hidden);
  const recent = visible.filter((g) => !g.allViewed);
  const viewed = visible.filter((g) => g.allViewed);
  const hiddenList = feed.filter((g) => g.hidden);

  const myGroup = {
    user: { _id: user.id, username: user.username, avatar: user.avatar },
    statuses: mine,
    mine: true,
  };

  const markViewed = (id) =>
    setFeed((prev) =>
      prev.map((g) => {
        const statuses = g.statuses.map((s) =>
          s._id === id ? { ...s, viewed: true } : s
        );
        return { ...g, statuses, allViewed: statuses.every((s) => s.viewed) };
      })
    );

  const deleteMine = async (id) => {
    try {
      await api.delete(`/api/status/${id}`);
      setMine((prev) => prev.filter((s) => s._id !== id));
      toast("Status deleted");
    } catch {
      toast("Could not delete status");
    }
  };

  const setMuted = async (userId, muted) => {
    setFeed((prev) =>
      prev.map((g) => (g.user._id === userId ? { ...g, hidden: muted } : g))
    );
    try {
      await api.put(`/api/status/mute/${userId}`, { muted });
      toast(muted ? "Status hidden 🙈" : "Status unhidden");
    } catch {
      toast("Something went wrong");
      load();
    }
  };

  const openGroup = (list, index) => setViewer({ list, index });
  const openMine = () => openGroup([myGroup], 0);
  const openFeed = (g) => {
    const list = [...recent, ...viewed];
    openGroup(list, list.findIndex((x) => x.user._id === g.user._id));
  };
  const openHidden = (g) => openGroup([g], 0);

  const liveList = viewer
    ? viewer.list.map((g) =>
        g.mine ? { ...myGroup } : feed.find((x) => x.user._id === g.user._id) || g
      )
    : [];

  // Status privacy poora left panel le leta hai (WhatsApp jaisa)
  if (privacy) {
    return (
      <StatusPrivacy
        onBack={() => setPrivacy(false)}
        onToast={toast}
        onSaved={load}
      />
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-2xl font-bold text-main">Status</h2>
        <div className="relative flex items-center gap-1">
          <button
            onClick={() => setMenu(!menu)}
            className="w-10 h-10 rounded-full text-main flex items-center justify-center hover:bg-soft transition"
            title="Menu"
          >
            <Icon name="dots" className="w-5 h-5" />
          </button>
          <button
            onClick={() => startCreate("text")}
            className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center shadow hover:opacity-90 transition"
            title="Add status"
          >
            <Icon name="plus" className="w-5 h-5" />
          </button>

          {menu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenu(false)}
              />
              <div className="absolute right-0 top-full mt-1 z-20 w-52 rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm">
                <button
                  onClick={() => {
                    setMenu(false);
                    setPrivacy(true);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition"
                >
                  <span className="w-5 text-center">🔒</span>
                  Status privacy
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-4">
        {/* my status */}
        <button
          onClick={() => (mine.length ? openMine() : startCreate("text"))}
          className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-soft transition"
        >
          <div className="relative shrink-0">
            {mine.length ? (
              <Ring unseen>
                <Avatar
                  name={user?.username}
                  src={user?.avatar}
                  size="w-12 h-12"
                />
              </Ring>
            ) : (
              <div className="p-[5px]">
                <Avatar
                  name={user?.username}
                  src={user?.avatar}
                  size="w-12 h-12"
                />
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-primary text-white border-2 border-surface flex items-center justify-center">
              <Icon name="plus" className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-main">My status</p>
            <p className="text-sm text-muted">
              {mine.length
                ? `${mine.length} update${mine.length > 1 ? "s" : ""} · ${fmt(
                    mine[mine.length - 1].createdAt
                  )}`
                : "Click to add status update"}
            </p>
          </div>
        </button>

        {loading ? (
          <p className="text-center text-sm text-muted mt-10">Loading...</p>
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <p className="px-5 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                  Recent
                </p>
                {recent.map((g) => (
                  <Row
                    key={g.user._id}
                    person={g.user}
                    unseen
                    subtitle={fmt(g.latestAt)}
                    onClick={() => openFeed(g)}
                  />
                ))}
              </>
            )}

            {viewed.length > 0 && (
              <>
                <p className="px-5 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                  Viewed
                </p>
                {viewed.map((g) => (
                  <Row
                    key={g.user._id}
                    person={g.user}
                    unseen={false}
                    subtitle={fmt(g.latestAt)}
                    onClick={() => openFeed(g)}
                  />
                ))}
              </>
            )}

            {visible.length === 0 && hiddenList.length === 0 && (
              <div className="text-center px-8 mt-10">
                <div className="mx-auto w-20 h-20 rounded-full bg-soft flex items-center justify-center text-primary mb-4">
                  <Icon name="status" className="w-10 h-10" />
                </div>
                <p className="font-semibold text-main">No updates yet</p>
                <p className="text-sm text-muted mt-1">
                  When friends share a status, it appears here for 24 hours.
                </p>
              </div>
            )}

            {hiddenList.length > 0 && (
              <>
                <div className="flex items-center justify-between px-5 pt-4 pb-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Hidden ({hiddenList.length})
                  </p>
                  <button
                    onClick={() => setShowHidden(!showHidden)}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    {showHidden ? "Hide" : "Show"}
                  </button>
                </div>
                {showHidden &&
                  hiddenList.map((g) => (
                    <Row
                      key={g.user._id}
                      person={g.user}
                      unseen={false}
                      subtitle={fmt(g.latestAt)}
                      onClick={() => openHidden(g)}
                      action={
                        <button
                          onClick={() => setMuted(g.user._id, false)}
                          className="mr-4 rounded-full border border-primary text-primary text-xs font-medium px-3 py-1 hover:bg-primary hover:text-white transition"
                        >
                          Unhide
                        </button>
                      }
                    />
                  ))}
              </>
            )}
          </>
        )}
      </div>

      {creating && (
        <StatusCreator
          initialMode={createMode}
          privacyLabel={privacyLabel}
          onClose={() => setCreating(false)}
          onPosted={load}
          onToast={toast}
        />
      )}

      {viewer && (
        <StatusViewer
          groups={liveList}
          startGroup={viewer.index}
          onClose={() => {
            setViewer(null);
            load();
          }}
          onViewed={markViewed}
          onDelete={deleteMine}
          onHide={(userId) => setMuted(userId, true)}
          onReacted={setReaction}
          onToast={toast}
        />
      )}
    </div>
  );
}