import { useEffect, useRef, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useSettings, wallpapers } from "../context/SettingsContext";
import { chatWallpapers } from "../chatThemes";
import { playMessageSound } from "../sound";
import Settings from "../components/Settings";
import StarredMessages from "../components/StarredMessages";
import ContactInfo from "../components/ContactInfo";
import MessageInfo from "../components/MessageInfo";
import ChatThemePanel from "../components/ChatThemePanel";
import StatusPanel from "../components/StatusPanel";
import CallsPanel from "../components/CallsPanel";
import ChatRow, { WithDot } from "../components/ChatRow";
import LockScreen, {
  AppLockDialog,
  hasPin,
  removePin,
} from "../components/AppLock";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { outbox } from "../outbox";
import GroupCreator from "../components/GroupCreator";
import GroupInfo from "../components/GroupInfo";
import { nameColor } from "../groupUtils";
import InstallApp from "../components/InstallApp";
import { useCall } from "../context/CallContext";
import Composer from "../components/Composer";
import { attLabel } from "../components/MessageBody";
import RichBody from "../components/RichBody";
import MessageMenu from "../components/MessageMenu";
import MessageLayer from "../components/MessageLayer";
import MainEmpty from "../components/MainEmpty";
import NewContact from "../components/NewContact";

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const IDLE_LOCK_MS = 2 * 60 * 1000;
const MAX_PINNED = 3;

const csDefaults = {
  muted: false,
  pinned: false,
  archived: false,
  favourite: false,
  listed: false,
  wallpaper: "",
  bubble: "",
};

const fmtTime = (d) =>
  new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const dayLabel = (d) => {
  const date = new Date(d);
  const now = new Date();
  const y = new Date();
  y.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === y.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const fmtSeen = (d) => {
  if (!d) return "offline";
  const date = new Date(d);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const t = fmtTime(d);
  if (date.toDateString() === now.toDateString()) return `last seen today at ${t}`;
  if (date.toDateString() === yesterday.toDateString()) {
    return `last seen yesterday at ${t}`;
  }
  const day = date.toLocaleDateString([], { day: "2-digit", month: "short" });
  return `last seen ${day} at ${t}`;
};

const lastOf = (m) => ({
  text: m.text || attLabel(m.attachment),
  sender: m.sender,
  createdAt: m.createdAt,
});

const resizeToDataUrl = (file, max = 1280, quality = 0.75) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas
          .getContext("2d")
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

function Ticks({ m }) {
  if (m.pending) return <span className="text-white/70">🕐</span>;
  if (m.seen) {
    return <span className="font-bold tracking-tighter text-sky-300">✓✓</span>;
  }
  if (m.delivered) {
    return <span className="font-bold tracking-tighter text-white/70">✓✓</span>;
  }
  return <span className="font-bold text-white/70">✓</span>;
}

function MenuItem({ icon, label, onClick, danger, soon }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition ${
        danger ? "text-red-500" : ""
      }`}
    >
      <span className="w-5 text-center">{icon}</span>
      <span className="flex-1">{label}</span>
      {soon && (
        <span className="text-[10px] rounded-full bg-soft px-2 py-0.5 text-muted">
          Soon
        </span>
      )}
    </button>
  );
}

function NavItem({ icon, label, active, badge, onClick }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition ${
        active
          ? "bg-primary/15 text-primary"
          : "text-muted hover:bg-soft hover:text-main"
      }`}
    >
      <Icon name={icon} className="w-6 h-6" />
      {badge > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-white text-[10px] font-semibold flex items-center justify-center">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

function MobileNavItem({ icon, label, active, badge, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`relative flex-1 flex flex-col items-center gap-0.5 py-2 transition ${
        active ? "text-primary" : "text-muted"
      }`}
    >
      <Icon name={icon} className="w-6 h-6" />
      <span className="text-[11px] font-medium">{label}</span>
      {badge > 0 && (
        <span className="absolute top-1 left-1/2 ml-2 min-w-4 h-4 px-1 rounded-full bg-primary text-white text-[10px] font-semibold flex items-center justify-center">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
        active
          ? "bg-primary/15 text-primary border-primary/30"
          : "bg-surface text-muted border-line hover:bg-soft"
      }`}
    >
      {children}
    </button>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="px-4 pb-3">
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">
          <Icon name="search" className="w-5 h-5" />
        </span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-full bg-soft pl-12 pr-4 py-3 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>
    </div>
  );
}

function PersonRow({ person, subtitle, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition"
    >
      <Avatar name={person.username} src={person.avatar} />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-main truncate">
          {person.isSelf ? `${person.username} (You)` : person.username}
        </p>
        <p className="text-sm text-muted truncate">{subtitle}</p>
      </div>
    </button>
  );
}

export default function Chat() {
  const { user, logout } = useAuth();
  const { socket, online, lastSeen: liveSeen } = useSocket();
  const { settings } = useSettings();
  const { startCall } = useCall();

  const [users, setUsers] = useState([]);
  const [convs, setConvs] = useState({});
  const [cs, setCs] = useState({});
  const [seenApi, setSeenApi] = useState({});
  const [typing, setTyping] = useState({});
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("chats");
  const [filter, setFilter] = useState("all");
  const [listMenu, setListMenu] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState(new Set());
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const [chatMenu, setChatMenu] = useState(false);
  const [highlightId, setHighlightId] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [msgQuery, setMsgQuery] = useState("");
  const [matchIdx, setMatchIdx] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);
  const [customWps, setCustomWps] = useState({});
  const [locked, setLocked] = useState(() => hasPin());
  const [showAppLock, setShowAppLock] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [showAllStarred, setShowAllStarred] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const selectedRef = useRef(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const settingsRef = useRef(settings);
  const csRef = useRef(cs);
  const lastActive = useRef(Date.now());
  const typingTimers = useRef({});
  const myTypingTimer = useRef(null);
  const toastTimer = useRef(null);
  settingsRef.current = settings;
  csRef.current = cs;

  const selfPerson = {
    _id: user.id,
    username: user.username,
    avatar: user.avatar,
    bio: user.bio,
    isSelf: true,
  };
  const isSelf = !!selected?.isSelf;

  const appWallpaper =
    wallpapers.find((w) => w.id === settings.wallpaper) || wallpapers[0];

  const csOf = (id) => ({ ...csDefaults, ...cs[id] });

  const selectedCs = selected ? csOf(selected._id) : null;
  const customWp = selected ? customWps[selected._id] : "";
  const chatWp = selectedCs
    ? chatWallpapers.find((w) => w.id === selectedCs.wallpaper)
    : null;

  let wallpaper = appWallpaper;
  if (selectedCs?.wallpaper === "custom" && customWp) {
    wallpaper = {
      style: {
        backgroundImage: `url(${customWp})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      },
    };
  } else if (chatWp) {
    wallpaper = chatWp;
  }
  const bubbleColor = selectedCs?.bubble || "";

  const seenOf = (id) => (id in liveSeen ? liveSeen[id] : seenApi[id]) || null;

  const statusOf = (id) => {
    if (id === user.id) return { text: "Message yourself", cls: "text-muted" };
    if (typing[id]) return { text: "typing...", cls: "text-green-500" };
    if (online.has(id)) return { text: "online", cls: "text-green-500" };
    return { text: fmtSeen(seenOf(id)), cls: "text-muted" };
  };

  const showToast = (msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  };

  const fetchConvs = () =>
    api
      .get("/api/messages/conversations")
      .then(({ data }) => {
        const map = {};
        data.forEach((c) => (map[c.userId] = c));
        setConvs(map);
      })
      .catch(() => {});

  const setChat = async (id, changes) => {
    setCs((prev) => ({
      ...prev,
      [id]: { ...csDefaults, ...prev[id], ...changes },
    }));
    try {
      await api.put(`/api/chats/${id}/settings`, changes);
    } catch {
      /* ignore */
    }
  };

  const changeTab = (t) => {
    setTab(t);
    setSearch("");
    setListMenu(false);
    setSelectMode(false);
    setPicked(new Set());
  };

  // ---------- load people ----------
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get("/api/users", {
          params: { search: search.replace(/^@/, "") },
        });
        setUsers(data);
      } catch {
        setUsers([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, refresh]);

  // ---------- load last messages, chat settings, last seen ----------
  useEffect(() => {
    fetchConvs();
    api
      .get("/api/chats/settings")
      .then(({ data }) => setCs(data))
      .catch(() => {});
    api
      .get("/api/presence/lastseen")
      .then(({ data }) => setSeenApi(data))
      .catch(() => {});
  }, []);

  // ---------- sync my privacy settings to the server ----------
  useEffect(() => {
    api
      .put("/api/presence/privacy", {
        showOnline: settings.showOnline,
        showLastSeen: settings.showLastSeen,
        readReceipts: settings.readReceipts,
      })
      .catch(() => {});
  }, [settings.showOnline, settings.showLastSeen, settings.readReceipts]);

  // ---------- custom wallpaper (this browser only) ----------
  useEffect(() => {
    if (!selected) return;
    const v = localStorage.getItem(`cw:${selected._id}`) || "";
    setCustomWps((prev) => ({ ...prev, [selected._id]: v }));
  }, [selected?._id]);

  // ---------- idle auto lock ----------
  useEffect(() => {
    const bump = () => (lastActive.current = Date.now());
    const events = ["mousemove", "keydown", "click", "touchstart"];
    events.forEach((e) => window.addEventListener(e, bump));
    const timer = setInterval(() => {
      if (hasPin() && Date.now() - lastActive.current > IDLE_LOCK_MS) {
        selectedRef.current = null;
        setSelected(null);
        setLocked(true);
      }
    }, 10000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, []);

  // ---------- live events ----------
  useEffect(() => {
    if (!socket) return;
    const myId = user?.id;

    const onNew = (msg) => {
      const partner = msg.group || msg.sender;
      const current = selectedRef.current;
      const chatOpen = current && current._id === partner;
      const c = csRef.current[partner];

      setTyping((prev) => ({ ...prev, [partner]: false }));

      if (chatOpen) {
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

      if (settingsRef.current.sound && !c?.muted) {
        playMessageSound(chatOpen && !document.hidden ? "soft" : "full");
      }
    };

    const onTyping = ({ from, typing: isTyping }) => {
      setTyping((prev) => ({ ...prev, [from]: isTyping }));
      clearTimeout(typingTimers.current[from]);
      if (isTyping) {
        typingTimers.current[from] = setTimeout(
          () => setTyping((prev) => ({ ...prev, [from]: false })),
          4000
        );
      }
    };

    const onDelivered = ({ to }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.sender === myId && m.receiver === to ? { ...m, delivered: true } : m
        )
      );
    };

    const onSeen = ({ by }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.sender === myId && m.receiver === by
            ? { ...m, delivered: true, seen: true }
            : m
        )
      );
    };

    const onEdited = ({ id, text: newText }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === id ? { ...m, text: newText, edited: true } : m
        )
      );
      fetchConvs();
    };

    const onDeleted = ({ id }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === id
            ? { ...m, deletedForEveryone: true, text: "", starred: false }
            : m
        )
      );
      fetchConvs();
    };

    socket.on("message:new", onNew);
    socket.on("typing", onTyping);
    socket.on("messages:delivered", onDelivered);
    socket.on("messages:seen", onSeen);
    socket.on("message:edited", onEdited);
    socket.on("message:deleted", onDeleted);

    return () => {
      socket.off("message:new", onNew);
      socket.off("typing", onTyping);
      socket.off("messages:delivered", onDelivered);
      socket.off("messages:seen", onSeen);
      socket.off("message:edited", onEdited);
      socket.off("message:deleted", onDeleted);
    };
  }, [socket, user?.id]);

  // ---------- message select mode (kai messages chunna) ----------
  const [msgSelect, setMsgSelect] = useState(false);
  const [msgPicked, setMsgPicked] = useState(new Set());
  const toggleMsgPick = (id) =>
    setMsgPicked((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });


  // ---------- poll update + contact card se chat kholna ----------
  useEffect(() => {
    if (!socket) return;

    const onUpdated = (msg) =>
      setMessages((prev) => prev.map((m) => (m._id === msg._id ? msg : m)));

    const onOpenUser = async (e) => {
      const { id, username } = e.detail || {};
      if (!id) return;
      if (id === user.id) return openChat(selfPerson);

      let u = users.find((x) => x._id === id);
      if (!u) {
        try {
          const { data } = await api.get("/api/users", {
            params: { search: username },
          });
          u = data.find((x) => x._id === id);
        } catch {
          /* ignore */
        }
      }
      if (u) openChat(u);
      else showToast("User not found");
    };

    socket.on("message:updated", onUpdated);
    window.addEventListener("chat:open-user", onOpenUser);
    return () => {
      socket.off("message:updated", onUpdated);
      window.removeEventListener("chat:open-user", onOpenUser);
    };
  }, [socket, users]);





  // ---------- offline queue: bheja gaya message asli message se badlo ----------
  useEffect(() => {
    const onQueuedSent = (e) => {
      const { tempId, message } = e.detail || {};
      if (!tempId || !message) return;
      setMessages((prev) => {
        const already = prev.some((m) => m._id === message._id);
        return already
          ? prev.filter((m) => m._id !== tempId)
          : prev.map((m) => (m._id === tempId ? message : m));
      });
      fetchConvs();
    };

    const onQueuedFailed = (e) => {
      const { tempId } = e.detail || {};
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      showToast("A queued message could not be sent");
    };

    window.addEventListener("outbox:sent", onQueuedSent);
    window.addEventListener("outbox:failed", onQueuedFailed);
    return () => {
      window.removeEventListener("outbox:sent", onQueuedSent);
      window.removeEventListener("outbox:failed", onQueuedFailed);
    };
  }, []);




  // ---------- group chats ----------
  const [groups, setGroups] = useState([]);
  const [groupCreate, setGroupCreate] = useState(false);

  const loadGroups = () =>
    api
      .get("/api/groups")
      .then(({ data }) => {
        const list = data.map((g) => ({
          ...g,
          username: g.name,
          isGroup: true,
        }));
        setGroups(list);

        // khuli hui group ki info (members etc.) taaza rakho
        const cur = selectedRef.current;
        if (cur?.isGroup) {
          const fresh = list.find((g) => g._id === cur._id);
          if (fresh) {
            selectedRef.current = fresh;
            setSelected(fresh);
          }
        }
      })
      .catch(() => {});

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (!socket) return;

    const onGroupUpdated = () => loadGroups();
    const onGroupRemoved = ({ groupId }) => {
      setGroups((prev) => prev.filter((g) => g._id !== groupId));
      if (selectedRef.current?._id === groupId) {
        closeChat();
        showToast("You are no longer in this group");
      }
      fetchConvs();
    };

    socket.on("group:updated", onGroupUpdated);
    socket.on("group:removed", onGroupRemoved);
    return () => {
      socket.off("group:updated", onGroupUpdated);
      socket.off("group:removed", onGroupRemoved);
    };
  }, [socket]);


  // ---------- group: kisne padha, ✓✓ live ----------
  useEffect(() => {
    if (!socket) return;
    let timer;

    const onReceipts = ({ groupIds }) => {
      const cur = selectedRef.current;
      if (!cur?.isGroup) return;
      if (groupIds && !groupIds.includes(cur._id)) return;

      clearTimeout(timer);
      timer = setTimeout(() => {
        api
          .get(`/api/messages/${cur._id}`)
          .then(({ data }) => {
            if (selectedRef.current?._id !== cur._id) return;
            setMessages((prev) => [...data, ...prev.filter((m) => m.pending)]);
          })
          .catch(() => {});
      }, 400);
    };

    socket.on("group:receipts", onReceipts);
    return () => {
      clearTimeout(timer);
      socket.off("group:receipts", onReceipts);
    };
  }, [socket]);




  // ---------- auto scroll ----------
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, selected]);

  // ---------- helpers ----------
  const scrollToMsg = (id) =>
    document
      .getElementById(`msg-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

  const stopTyping = (to) => {
    clearTimeout(myTypingTimer.current);
    if (socket && to && to !== user.id) {
      socket.emit("typing", { to, typing: false });
    }
  };

  const resetCompose = () => {
    setReplyTo(null);
    setEditing(null);
    setMenuFor(null);
    setChatMenu(false);
    setText("");
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setMsgQuery("");
    setMatchIdx(0);
  };

  const jumpToMessage = (id) => {
    setShowStarred(false);
    setTimeout(() => {
      scrollToMsg(id);
      setHighlightId(id);
      setTimeout(() => setHighlightId(null), 1800);
    }, 150);
  };

  const openChat = async (u, jumpId) => {
    if (selectedRef.current) stopTyping(selectedRef.current._id);
    selectedRef.current = u;
    setSelected(u);
    setMessages([]);
    setError("");
    closeSearch();
    resetCompose();
    setShowTheme(false);
    setInfoMsg(null);
    if (tab === "new") changeTab("chats");
    try {
      const { data } = await api.get(`/api/messages/${u._id}`);
      setMessages([...data, ...outbox.pendingFor(user.id, u._id)]);
      await api.put(`/api/messages/read/${u._id}`).catch(() => {});
      setConvs((prev) =>
        prev[u._id] ? { ...prev, [u._id]: { ...prev[u._id], unread: 0 } } : prev
      );
      if (jumpId) setTimeout(() => jumpToMessage(jumpId), 300);
    } catch {
      setError("Could not load messages");
    }
  };

  const closeChat = () => {
    if (selectedRef.current) stopTyping(selectedRef.current._id);
    selectedRef.current = null;
    setSelected(null);
    setShowStarred(false);
    setShowInfo(false);
    setShowTheme(false);
    setInfoMsg(null);
    closeSearch();
    resetCompose();
  };

  const openFromStarred = (id, partner) => {
    setShowAllStarred(false);
    const person =
      partner._id === user.id
        ? selfPerson
        : users.find((x) => x._id === partner._id) || partner;
    openChat(person, id);
  };

  // ---------- search in chat ----------
  const q = msgQuery.trim().toLowerCase();
  const matches =
    searchOpen && q
      ? messages
          .filter((m) => !m.deletedForEveryone && m.text.toLowerCase().includes(q))
          .map((m) => m._id)
      : [];
  const currentMatch = matches.length
    ? matches[Math.min(matchIdx, matches.length - 1)]
    : null;

  const onSearchChange = (value) => {
    setMsgQuery(value);
    const v = value.trim().toLowerCase();
    const ids = v
      ? messages
          .filter((m) => !m.deletedForEveryone && m.text.toLowerCase().includes(v))
          .map((m) => m._id)
      : [];
    setMatchIdx(ids.length ? ids.length - 1 : 0);
    if (ids.length) setTimeout(() => scrollToMsg(ids[ids.length - 1]), 60);
  };

  const goMatch = (dir) => {
    if (!matches.length) return;
    const next = (matchIdx + dir + matches.length) % matches.length;
    setMatchIdx(next);
    scrollToMsg(matches[next]);
  };

  // ---------- sending ----------
  const onType = (e) => {
    setText(e.target.value);
    if (!socket || !selected || editing || isSelf) return;
    const to = selected._id;
    socket.emit("typing", { to, typing: true });
    clearTimeout(myTypingTimer.current);
    myTypingTimer.current = setTimeout(() => stopTyping(to), 1500);
  };

  const send = async () => {
    const body = text.trim();
    if (!body || !selected) return;

    if (editing) {
      try {
        const { data } = await api.put(`/api/messages/${editing._id}/edit`, {
          text: body,
        });
        setMessages((prev) => prev.map((m) => (m._id === data._id ? data : m)));
        fetchConvs();
        setEditing(null);
        setText("");
        setError("");
      } catch (err) {
        setError(err.response?.data?.message || "Could not edit message");
      }
      return;
    }

    if (!socket) return;
    const to = selected._id;
    const replyId = replyTo?._id;
    setText("");
    setReplyTo(null);
    stopTyping(to);

    socket.emit("message:send", { to, text: body, replyTo: replyId }, (res) => {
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
    if (e.key === "Escape") return resetCompose();
    if (e.key === "Enter" && !e.shiftKey && settings.enterToSend) {
      e.preventDefault();
      send();
    }
  };

  // ---------- message menu actions ----------
  const startReply = (m) => {
    setMenuFor(null);
    setEditing(null);
    setReplyTo(m);
    inputRef.current?.focus();
  };

  const startEdit = (m) => {
    setMenuFor(null);
    setReplyTo(null);
    setEditing(m);
    setText(m.text);
    inputRef.current?.focus();
  };

  const copyMessage = (m) => {
    setMenuFor(null);
    navigator.clipboard
      ?.writeText(m.text)
      .then(() => showToast("Copied 📋"))
      .catch(() => showToast("Could not copy"));
  };

  const toggleStar = async (m) => {
    setMenuFor(null);
    try {
      const { data } = await api.put(`/api/messages/${m._id}/star`);
      setMessages((prev) =>
        prev.map((x) => (x._id === m._id ? { ...x, starred: data.starred } : x))
      );
      showToast(data.starred ? "Starred ⭐" : "Unstarred");
    } catch {
      showToast("Something went wrong");
    }
  };

  const confirmDelete = async (scope) => {
    const m = deleteTarget;
    setDeleteTarget(null);
    try {
      await api.delete(`/api/messages/${m._id}`, { params: { scope } });
      if (scope === "me") {
        setMessages((prev) => prev.filter((x) => x._id !== m._id));
      } else {
        setMessages((prev) =>
          prev.map((x) =>
            x._id === m._id
              ? { ...x, deletedForEveryone: true, text: "", starred: false }
              : x
          )
        );
      }
      fetchConvs();
      showToast("Message deleted");
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete");
    }
  };

  // ---------- chat menu actions ----------
  const blockUser = async () => {
        if (selected?.isGroup) {
      return showToast("Groups cannot be blocked. Open Group info to leave the group or remove members.");
    }
    if (!window.confirm(`Block ${selected.username}?`)) return;
    try {
      await api.post(`/api/users/block/${selected._id}`);
      setUsers((prev) => prev.filter((u) => u._id !== selected._id));
      closeChat();
    } catch {
      /* ignore */
    }
  };

  const toggleMute = () => {
    const id = selected._id;
    const next = !csOf(id).muted;
    setChat(id, { muted: next });
    showToast(next ? "Notifications muted 🔇" : "Notifications on 🔔");
  };

  const toggleFavourite = () => {
    const id = selected._id;
    const next = !csOf(id).favourite;
    setChat(id, { favourite: next, listed: true });
    showToast(next ? "Added to favourites ❤️" : "Removed from favourites");
  };

  const togglePin = () => {
    const id = selected._id;
    const next = !csOf(id).pinned;
    const pinnedCount = Object.values(cs).filter((c) => c.pinned).length;
    if (next && pinnedCount >= MAX_PINNED) {
      return showToast(`You can pin up to ${MAX_PINNED} chats`);
    }
    setChat(id, { pinned: next, listed: true });
    showToast(next ? "Chat pinned 📌" : "Chat unpinned");
  };

  const toggleArchive = () => {
    const id = selected._id;
    const next = !csOf(id).archived;
    setChat(id, {
      archived: next,
      listed: true,
      pinned: next ? false : csOf(id).pinned,
    });
    showToast(
      next ? "Chat archived. Find it in Archived 🗄️" : "Chat unarchived"
    );
    closeChat();
  };

  const clearChat = async () => {
    if (!window.confirm("Clear all messages in this chat?")) return;
    const id = selected._id;
    try {
      await api.post(`/api/chats/${id}/clear`);
      setMessages([]);
      setChat(id, { listed: true });
      fetchConvs();
      showToast("Chat cleared 🧹");
    } catch {
      showToast("Something went wrong");
    }
  };

  const deleteChat = async () => {
    if (
      !window.confirm(
        "Delete this chat? Messages and chat settings will be removed."
      )
    ) {
      return;
    }
    const id = selected._id;
    try {
      await api.delete(`/api/chats/${id}`);
      setCs((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      fetchConvs();
      closeChat();
      showToast("Chat deleted 🗑️");
    } catch {
      showToast("Something went wrong");
    }
  };

  // ---------- custom wallpaper ----------
  const uploadWallpaper = async (file) => {
    if (!file || !file.type.startsWith("image/")) {
      return showToast("Please choose an image");
    }
    const id = selected._id;
    try {
      const data = await resizeToDataUrl(file, 1280, 0.75);
      localStorage.setItem(`cw:${id}`, data);
      setCustomWps((prev) => ({ ...prev, [id]: data }));
      setChat(id, { wallpaper: "custom" });
      showToast("Wallpaper set 🖼️");
    } catch {
      showToast("Photo too big or storage full");
    }
  };

  const removeCustomWallpaper = () => {
    const id = selected._id;
    localStorage.removeItem(`cw:${id}`);
    setCustomWps((prev) => ({ ...prev, [id]: "" }));
    if (csOf(id).wallpaper === "custom") setChat(id, { wallpaper: "" });
  };

  // ---------- select chats (bulk) ----------
  const togglePick = (id) =>
    setPicked((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const exitSelect = () => {
    setSelectMode(false);
    setPicked(new Set());
  };

  const bulkPin = () => {
    const ids = [...picked];
    const already = ids.every((id) => csOf(id).pinned);
    if (!already) {
      const others = Object.entries(cs).filter(
        ([id, c]) => c.pinned && !picked.has(id)
      ).length;
      if (others + ids.length > MAX_PINNED) {
        return showToast(`You can pin up to ${MAX_PINNED} chats`);
      }
    }
    ids.forEach((id) => setChat(id, { pinned: !already, listed: true }));
    showToast(already ? "Chats unpinned" : "Chats pinned 📌");
    exitSelect();
  };

  const bulkMute = () => {
    const ids = [...picked];
    const all = ids.every((id) => csOf(id).muted);
    ids.forEach((id) => setChat(id, { muted: !all, listed: true }));
    showToast(all ? "Chats unmuted 🔔" : "Chats muted 🔇");
    exitSelect();
  };

  const bulkArchive = () => {
    [...picked].forEach((id) =>
      setChat(id, { archived: true, listed: true, pinned: false })
    );
    showToast("Chats archived 🗄️");
    exitSelect();
  };

  const bulkDelete = async () => {
    const ids = [...picked];
    if (!window.confirm(`Delete ${ids.length} chat(s)?`)) return;
    await Promise.all(
      ids.map((id) => api.delete(`/api/chats/${id}`).catch(() => {}))
    );
    setCs((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
    if (selectedRef.current && ids.includes(selectedRef.current._id)) {
      closeChat();
    }
    fetchConvs();
    showToast("Chats deleted 🗑️");
    exitSelect();
  };

  // ---------- lists ----------
  const sq = search.replace(/^@/, "").trim().toLowerCase();
  const selfMatches =
    !sq || user.username.toLowerCase().includes(sq) || "you".startsWith(sq);
    const groupPeople = groups.filter(
    (g) => !sq || g.username.toLowerCase().includes(sq)
  );
  const people = [
    ...(selfMatches ? [selfPerson] : []),
    ...groupPeople,
    ...users,
  ];

  const inChats = (u) => {
    const s = csOf(u._id);
    return !!convs[u._id] || s.pinned || s.listed || s.archived;
  };

  const sortFn = (a, b) => {
    const pa = csOf(a._id).pinned;
    const pb = csOf(b._id).pinned;
    if (pa !== pb) return pa ? -1 : 1;
    const ta = convs[a._id]?.last?.createdAt;
    const tb = convs[b._id]?.last?.createdAt;
    if (ta && tb) return new Date(tb) - new Date(ta);
    if (ta) return -1;
    if (tb) return 1;
    return a.username.localeCompare(b.username);
  };

  const unreadOf = (u) => convs[u._id]?.unread || 0;

  const chatsList = people
    .filter((u) => inChats(u) && !csOf(u._id).archived)
    .filter((u) =>
      filter === "unread"
        ? unreadOf(u) > 0
        : filter === "favourites"
        ? csOf(u._id).favourite
        : true
    )
    .sort(sortFn);

  const othersList =
    tab === "chats" && search && !selectMode
      ? people.filter((u) => !inChats(u))
      : [];

  const archivedList = people
    .filter((u) => inChats(u) && csOf(u._id).archived)
    .sort(sortFn);

  const contactGroups = Object.entries(
    [...users]
      .sort((a, b) => a.username.localeCompare(b.username))
      .reduce((acc, u) => {
        const letter = (u.username[0] || "#").toUpperCase();
        (acc[letter] ||= []).push(u);
        return acc;
      }, {})
  );

  const unreadChats = people.filter(
    (u) => !csOf(u._id).archived && unreadOf(u) > 0
  ).length;
  const unreadArchived = people.filter(
    (u) => csOf(u._id).archived && unreadOf(u) > 0
  ).length;

  const renderRow = (u) => (
    <ChatRow
      key={u._id}
      person={u}
      conv={convs[u._id]}
      setting={csOf(u._id)}
      online={online.has(u._id)}
      typing={!!typing[u._id]}
      active={selected?._id === u._id}
      meId={user.id}
      selectMode={selectMode && tab === "chats"}
      picked={picked.has(u._id)}
      onClick={() =>
        selectMode && tab === "chats" ? togglePick(u._id) : openChat(u)
      }
    />
  );

    const selectedStatus = selected
    ? selected.isGroup
      ? {
          text: (selected.members || [])
            .map((x) => (x._id === user.id ? "You" : x.username))
            .join(", "),
          cls: "text-muted",
        }
      : statusOf(selected._id)
    : null;
  const selectedName = selected
    ? isSelf
      ? `${selected.username} (You)`
      : selected.username
    : "";

  return (
    <div className="h-screen flex bg-app overflow-hidden">
      {/* ---------- Left icon rail (desktop) ---------- */}
      <nav className="hidden md:flex w-[72px] shrink-0 flex-col items-center justify-between py-4 bg-surface border-r border-line">
        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 mb-3 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white shadow">
            <Icon name="chat" className="w-5 h-5" />
          </div>
          <NavItem
            icon="chat"
            label="Chats"
            active={tab === "chats" || tab === "new"}
            badge={unreadChats}
            onClick={() => changeTab("chats")}
          />
          <NavItem
            icon="status"
            label="Status"
            active={tab === "status"}
            onClick={() => changeTab("status")}
          />
          <NavItem
            icon="phone"
            label="Calls"
            active={tab === "calls"}
            onClick={() => changeTab("calls")}
          />
          <NavItem
            icon="archive"
            label="Archived"
            active={tab === "archived"}
            badge={unreadArchived}
            onClick={() => changeTab("archived")}
          />
        </div>

        <div className="flex flex-col items-center gap-3">
          <NavItem
            icon="settings"
            label="Settings"
            active={false}
            onClick={() => setShowSettings(true)}
          />
          <button
            onClick={() => setShowSettings(true)}
            title="Profile"
            className="rounded-full ring-2 ring-transparent hover:ring-primary/40 transition"
          >
            <Avatar name={user?.username} src={user?.avatar} size="w-10 h-10" />
          </button>
        </div>
      </nav>

      {/* ---------- Left panel ---------- */}
      <aside
        className={`${
          selected ? "hidden md:flex" : "flex"
        } w-full md:w-96 flex-col bg-surface border-r border-line min-w-0`}
      >
        {/* ===== Chats ===== */}
        {tab === "chats" && (
          <div className="flex-1 min-h-0 flex flex-col">
            {selectMode ? (
              <div className="flex items-center gap-1 px-4 pt-5 pb-3">
                <button
                  onClick={exitSelect}
                  className="w-10 h-10 rounded-full text-main hover:bg-soft transition"
                  title="Cancel"
                >
                  ✕
                </button>
                <h2 className="flex-1 text-lg font-bold text-main">
                  {picked.size} selected
                </h2>
                {[
                  ["📌", "Pin", bulkPin],
                  ["🔇", "Mute", bulkMute],
                  ["🗄️", "Archive", bulkArchive],
                  ["🗑️", "Delete", bulkDelete],
                ].map(([icon, title, fn]) => (
                  <button
                    key={title}
                    onClick={fn}
                    disabled={!picked.size}
                    title={title}
                    className="w-10 h-10 rounded-full text-lg hover:bg-soft transition disabled:opacity-40"
                  >
                    {icon}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-between px-5 pt-5 pb-3">
                <h2 className="text-2xl font-bold text-main">Chats</h2>
                <div className="relative flex items-center gap-1">
                  <button
                    onClick={() => changeTab("new")}
                    className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center shadow hover:opacity-90 transition"
                    title="New chat"
                  >
                    <Icon name="plus" className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setListMenu(!listMenu)}
                    className="w-10 h-10 rounded-full text-main flex items-center justify-center hover:bg-soft transition"
                    title="Menu"
                  >
                    <Icon name="dots" className="w-5 h-5" />
                  </button>

                  {listMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setListMenu(false)}
                      />
                      <div className="absolute right-0 top-full mt-1 z-20 w-56 rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm">
                        <MenuItem
                          icon="👥"
                          label="New group"
                          soon
                          onClick={() => {
                            setListMenu(false);
                            setGroupCreate(true);
                          }}
                        />
                        <MenuItem
                          icon="⭐"
                          label="Starred messages"
                          onClick={() => {
                            setListMenu(false);
                            setShowAllStarred(true);
                          }}
                        />
                        <MenuItem
                          icon="☑️"
                          label="Select chats"
                          onClick={() => {
                            setListMenu(false);
                            setSelectMode(true);
                            setPicked(new Set());
                          }}
                        />
                        <MenuItem
                          icon="🔒"
                          label="App lock"
                          onClick={() => {
                            setListMenu(false);
                            setShowAppLock(true);
                          }}
                        />
                        <div className="my-1 border-t border-line" />
                        <MenuItem
                          icon="🚪"
                          label="Log out"
                          danger
                          onClick={logout}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search or start a new chat"
            />

            <div className="flex items-center gap-2 px-4 pb-3">
              <Chip active={filter === "all"} onClick={() => setFilter("all")}>
                All
              </Chip>
              <Chip
                active={filter === "unread"}
                onClick={() => setFilter("unread")}
              >
                Unread
              </Chip>
              <Chip
                active={filter === "favourites"}
                onClick={() => setFilter("favourites")}
              >
                Favourites
              </Chip>
            </div>

            <div className="flex-1 overflow-y-auto">
              {chatsList.map(renderRow)}

              {othersList.length > 0 && (
                <>
                  <p className="px-5 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                    People on ChatSphere
                  </p>
                  {othersList.map(renderRow)}
                </>
              )}

              {chatsList.length === 0 && othersList.length === 0 && (
                <div className="text-center px-8 mt-12">
                  {search ? (
                    <p className="text-sm text-muted">
                      No chat or person found for "{search}".
                    </p>
                  ) : filter === "unread" ? (
                    <p className="text-sm text-muted">No unread chats 🎉</p>
                  ) : filter === "favourites" ? (
                    <p className="text-sm text-muted">
                      No favourites yet. Open a chat, tap ⋮ and choose Add to
                      favourites.
                    </p>
                  ) : (
                    <>
                      <div className="mx-auto w-16 h-16 rounded-full bg-soft flex items-center justify-center text-primary mb-3">
                        <Icon name="chat" className="w-8 h-8" />
                      </div>
                      <p className="font-semibold text-main">No chats yet</p>
                      <p className="text-sm text-muted mt-1">
                        Tap + to start a chat with a friend.
                      </p>
                      <button
                        onClick={() => changeTab("new")}
                        className="mt-4 rounded-full bg-primary text-white font-semibold px-6 py-2.5 text-sm hover:opacity-90 transition"
                      >
                        Start a new chat
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== Archived ===== */}
        {tab === "archived" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-5 pt-5 pb-1">
              <h2 className="text-2xl font-bold text-main">Archived</h2>
              <p className="text-xs text-muted mt-1">
                Archived chats stay here until you unarchive them.
              </p>
            </div>
            <div className="flex-1 overflow-y-auto mt-3">
              {archivedList.length === 0 ? (
                <div className="text-center px-8 mt-12">
                  <div className="mx-auto w-16 h-16 rounded-full bg-soft flex items-center justify-center text-primary mb-3">
                    <Icon name="archive" className="w-8 h-8" />
                  </div>
                  <p className="font-semibold text-main">No archived chats</p>
                  <p className="text-sm text-muted mt-1">
                    Open a chat, tap ⋮ and choose Archive chat.
                  </p>
                </div>
              ) : (
                archivedList.map(renderRow)
              )}
            </div>
          </div>
        )}

        {/* ===== New chat ===== */}
        {tab === "new" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex items-center gap-3 px-4 pt-5 pb-3">
              <button
                onClick={() => changeTab("chats")}
                className="w-10 h-10 rounded-full text-main flex items-center justify-center hover:bg-soft transition"
                title="Back"
              >
                <Icon name="back" className="w-5 h-5" />
              </button>
              <h2 className="text-2xl font-bold text-main">New chat</h2>
            </div>

            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name or @username"
            />

            <div className="flex-1 overflow-y-auto">
              {!search && (
                <button
                  onClick={() => showToast("Group chat arrives soon 👥")}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition"
                >
                  <span className="w-12 h-12 shrink-0 rounded-full bg-primary text-white flex items-center justify-center text-xl">
                    👥
                  </span>
                  <span className="flex-1 font-medium text-main">New group</span>
                  <span className="text-[10px] rounded-full bg-soft px-2 py-0.5 text-muted">
                    Soon
                  </span>
                </button>
              )}


              {!search && (
                <>
                  <button
                    onClick={() => setContactOpen(true)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition"
                  >
                    <span className="w-12 h-12 shrink-0 rounded-full bg-primary text-white flex items-center justify-center text-xl">
                      👤
                    </span>
                    <span className="flex-1 font-medium text-main">
                      New contact
                    </span>
                  </button>
                  <button
                    onClick={() =>
                      showToast("Communities arrive after group chat 🏘️")
                    }
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition"
                  >
                    <span className="w-12 h-12 shrink-0 rounded-full bg-primary text-white flex items-center justify-center text-xl">
                      🏘️
                    </span>
                    <span className="flex-1 font-medium text-main">
                      New community
                    </span>
                    <span className="text-[10px] rounded-full bg-soft px-2 py-0.5 text-muted">
                      Soon
                    </span>
                  </button>
                </>
              )}





              {selfMatches && (
                <PersonRow
                  person={selfPerson}
                  subtitle="Message yourself"
                  onClick={() => openChat(selfPerson)}
                />
              )}

              {contactGroups.length > 0 && (
                <p className="px-5 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                  Contacts on ChatSphere
                </p>
              )}

              {contactGroups.map(([letter, list]) => (
                <div key={letter}>
                  <p className="px-5 pt-3 pb-1 text-sm font-semibold text-primary">
                    {letter}
                  </p>
                  {list.map((u) => (
                    <PersonRow
                      key={u._id}
                      person={u}
                      subtitle={u.bio || "Hey there! I am using ChatSphere"}
                      onClick={() => openChat(u)}
                    />
                  ))}
                </div>
              ))}

              {contactGroups.length === 0 && (
                <p className="text-center text-sm text-muted mt-8 px-6">
                  {search
                    ? "No user found with that username."
                    : "No other users yet. Ask a friend to sign up!"}
                </p>
              )}
            </div>
          </div>
        )}

        {tab === "status" && <StatusPanel user={user} onSoon={showToast} />}
        {tab === "calls" && <CallsPanel onSoon={showToast} />}

        {/* ===== Mobile bottom nav ===== */}
        <nav className="md:hidden flex border-t border-line bg-surface">
          <MobileNavItem
            icon="chat"
            label="Chats"
            active={tab === "chats" || tab === "new"}
            badge={unreadChats}
            onClick={() => changeTab("chats")}
          />
          <MobileNavItem
            icon="status"
            label="Status"
            active={tab === "status"}
            onClick={() => changeTab("status")}
          />
          <MobileNavItem
            icon="phone"
            label="Calls"
            active={tab === "calls"}
            onClick={() => changeTab("calls")}
          />
          <MobileNavItem
            icon="archive"
            label="Archived"
            active={tab === "archived"}
            badge={unreadArchived}
            onClick={() => changeTab("archived")}
          />
          <MobileNavItem
            icon="settings"
            label="Settings"
            active={false}
            onClick={() => setShowSettings(true)}
          />
        </nav>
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
            <div className="flex items-center gap-2 px-4 py-3 bg-surface border-b border-line">
              <button
                onClick={closeChat}
                className="md:hidden rounded-full w-10 h-10 flex items-center justify-center text-main hover:bg-soft"
                title="Back"
              >
                <Icon name="back" className="w-6 h-6" />
              </button>

              <button
                onClick={() => !isSelf && setShowInfo(true)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left"
              >
                <WithDot online={!isSelf && online.has(selected._id)}>
                  <Avatar
                    name={selected.username}
                    src={selected.avatar}
                    size="w-10 h-10"
                  />
                </WithDot>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-main truncate">
                    {selectedName}
                  </p>
                  <p className={`text-xs truncate ${selectedStatus.cls}`}>
                    {selectedStatus.text}
                  </p>
                </div>
              </button>

              {!isSelf && (
                <>
                  <button
                  onClick={() =>
                      selected.isGroup
                        ? showToast("Group calls arrive soon 👥")
                        : startCall(selected, true)
                    }
                    className="flex rounded-full w-10 h-10 items-center justify-center text-main hover:bg-soft transition"
                    title="Video call"
                  >
                    <Icon name="video" className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() =>
                      selected.isGroup
                        ? showToast("Group calls arrive soon 👥")
                        : startCall(selected)
                    }
                    className="flex rounded-full w-10 h-10 items-center justify-center text-main hover:bg-soft transition"
                    title="Audio call"
                  >
                    <Icon name="phone" className="w-5 h-5" />
                  </button>
                </>
              )}
              <button
                onClick={() => setSearchOpen(true)}
                className="rounded-full w-10 h-10 flex items-center justify-center text-main hover:bg-soft transition"
                title="Search"
              >
                <Icon name="search" className="w-5 h-5" />
              </button>

              {/* 3-dots menu */}
              <div className="relative">
                <button
                  onClick={() => setChatMenu(!chatMenu)}
                  className="rounded-full w-10 h-10 flex items-center justify-center text-main hover:bg-soft transition"
                  title="Menu"
                >
                  <Icon name="dots" className="w-5 h-5" />
                </button>

                {chatMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setChatMenu(false)}
                    />
                    <div className="absolute right-0 top-full mt-1 z-20 w-64 max-h-[75vh] overflow-y-auto rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm">
                      {!isSelf && (
                        <MenuItem
                          icon="ℹ️"
                          label="Contact info"
                          onClick={() => {
                            setChatMenu(false);
                            setShowInfo(true);
                          }}
                        />
                      )}
                      <MenuItem
                        icon="🔍"
                        label="Search"
                        onClick={() => {
                          setChatMenu(false);
                          setSearchOpen(true);
                        }}
                      />
                      {!isSelf && (
                        <MenuItem
                          icon={selectedCs.muted ? "🔔" : "🔇"}
                          label={
                            selectedCs.muted
                              ? "Unmute notifications"
                              : "Mute notifications"
                          }
                          onClick={() => {
                            setChatMenu(false);
                            toggleMute();
                          }}
                        />
                      )}
                      <MenuItem
                        icon="🎨"
                        label="Chat theme"
                        onClick={() => {
                          setChatMenu(false);
                          setShowTheme(true);
                        }}
                      />
                      <MenuItem
                        icon="⭐"
                        label="Starred messages"
                        onClick={() => {
                          setChatMenu(false);
                          setShowStarred(true);
                        }}
                      />
                      <MenuItem
                        icon={selectedCs.favourite ? "💔" : "❤️"}
                        label={
                          selectedCs.favourite
                            ? "Remove from favourites"
                            : "Add to favourites"
                        }
                        onClick={() => {
                          setChatMenu(false);
                          toggleFavourite();
                        }}
                      />
                      <MenuItem
                        icon="📌"
                        label={selectedCs.pinned ? "Unpin chat" : "Pin chat"}
                        onClick={() => {
                          setChatMenu(false);
                          togglePin();
                        }}
                      />
                      <MenuItem
                        icon="🗄️"
                        label={
                          selectedCs.archived ? "Unarchive chat" : "Archive chat"
                        }
                        onClick={() => {
                          setChatMenu(false);
                          toggleArchive();
                        }}
                      />
                      <MenuItem
                        icon="✖️"
                        label="Close chat"
                        onClick={() => {
                          setChatMenu(false);
                          closeChat();
                        }}
                      />
                      <div className="my-1 border-t border-line" />
                      {!isSelf && (
                        <MenuItem
                          icon="🚫"
                          label="Block"
                          danger
                          onClick={() => {
                            setChatMenu(false);
                            blockUser();
                          }}
                        />
                      )}
                      <MenuItem
                        icon="🧹"
                        label="Clear chat"
                        danger
                        onClick={() => {
                          setChatMenu(false);
                          clearChat();
                        }}
                      />
                      <MenuItem
                        icon="🗑️"
                        label="Delete chat"
                        danger
                        onClick={() => {
                          setChatMenu(false);
                          deleteChat();
                        }}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* search bar */}
            {searchOpen && (
              <div className="flex items-center gap-2 px-4 py-2 bg-surface border-b border-line">
                <input
                  autoFocus
                  value={msgQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search in this chat"
                  className="flex-1 min-w-0 rounded-xl bg-soft px-4 py-2 text-sm text-main placeholder-muted outline-none focus:ring-2 focus:ring-primary/40"
                />
                <span className="text-xs text-muted whitespace-nowrap">
                  {matches.length
                    ? `${Math.min(matchIdx, matches.length - 1) + 1} / ${matches.length}`
                    : msgQuery
                    ? "0 results"
                    : ""}
                </span>
                <button
                  onClick={() => goMatch(-1)}
                  className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
                  title="Previous"
                >
                  ▲
                </button>
                <button
                  onClick={() => goMatch(1)}
                  className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
                  title="Next"
                >
                  ▼
                </button>
                <button
                  onClick={closeSearch}
                  className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
                  title="Close search"
                >
                  ✕
                </button>
              </div>
            )}





            <MessageLayer
              messages={messages}
              setMessages={setMessages}
              user={user}
              selected={selected}
              selectMode={msgSelect}
              setSelectMode={setMsgSelect}
              picked={msgPicked}
              setPicked={setMsgPicked}
              onToast={showToast}
              onJump={(id) => jumpToMessage(id)}
              onChanged={() => fetchConvs()}
            />







            {/* messages */}
            <div
              style={{ backgroundColor: "var(--bg)", ...wallpaper.style }}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-2"
            >
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center rounded-2xl bg-surface/80 backdrop-blur px-6 py-4 border border-line">
                    <p className="text-lg font-medium text-main">
                      {isSelf
                        ? "Message yourself 📝"
                        : `Say hi to ${selected.username} 👋`}
                    </p>
                    <p className="text-sm mt-1 text-muted">
                      {isSelf
                        ? "Save notes, links and reminders here."
                        : "Your messages will appear here."}
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((m, i) => {
                  const mine = m.sender === user.id;
                  const prev = messages[i - 1];
                  const newDay =
                    !prev ||
                    new Date(prev.createdAt).toDateString() !==
                      new Date(m.createdAt).toDateString();
                  const deleted = m.deletedForEveryone;
                  const up = messages.length > 4 && i >= messages.length - 2;
                    const canEdit =
                    !m.attachment &&
                    mine &&
                    !deleted &&
                    Date.now() - new Date(m.createdAt).getTime() <
                      EDIT_WINDOW_MS;
                  const isMatch = matches.includes(m._id);
                  const isCurrent = currentMatch === m._id;



                                    if (m.system) {
                    return (
                      <div
                        key={m._id}
                        id={`msg-${m._id}`}
                        className="flex justify-center my-2"
                      >
                        <span className="max-w-[85%] text-center rounded-full bg-surface/90 border border-line px-3 py-1 text-xs text-muted shadow-sm">
                          {m.text}
                        </span>
                      </div>
                    );
                  }








                  return (
                    <div
                      key={m._id}
                      id={`msg-${m._id}`}
                      onClick={() => msgSelect && toggleMsgPick(m._id)}
                      className={`rounded-xl transition-colors duration-500 ${
                      highlightId === m._id || isCurrent || msgPicked.has(m._id)
                          ? "bg-primary/25"
                          : isMatch
                          ? "bg-yellow-400/25"
                          : ""
                      }`}
                    >
                      {newDay && (
                        <div className="flex justify-center my-3">
                          <span className="rounded-full bg-surface/90 border border-line px-3 py-1 text-xs text-muted shadow-sm">
                            {dayLabel(m.createdAt)}
                          </span>
                        </div>
                      )}
                      
                      <div
                        className={`group relative flex ${
                          mine ? "justify-end" : "justify-start"
                        } ${msgSelect ? "pl-9" : ""}`}
                      >
                        {msgSelect && !m.pending && (
                          <span
                            className={`absolute left-1 top-1/2 -translate-y-1/2 z-[5] w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs ${
                              msgPicked.has(m._id)
                                ? "bg-primary border-primary text-white"
                                : "border-muted bg-surface/80 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                        )}
                       
                        <div
                          style={
                            mine && bubbleColor
                              ? { backgroundColor: bubbleColor }
                              : undefined
                          }
                          className={`relative max-w-[80%] md:max-w-[65%] rounded-2xl px-4 py-2 shadow-sm ${
                            mine
                              ? `${
                                  bubbleColor ? "" : "bg-primary"
                                } text-white rounded-br-md`
                              : "bg-surface text-main border border-line rounded-bl-md"
                          }`}
                        >
                            {!deleted && !m.pending && !msgSelect && (
                            <button
                              onClick={() =>
                                setMenuFor(menuFor === m._id ? null : m._id)
                              }
                              className={`absolute top-1 right-1 w-6 h-6 rounded-full text-sm flex items-center justify-center transition opacity-100 md:opacity-0 md:group-hover:opacity-100 ${
                                mine
                                  ? "bg-white/20 text-white"
                                  : "bg-soft text-muted"
                              }`}
                              title="Options"
                            >
                              ⌄
                            </button>
                          )}

                            {false && (
                            <>
                              <div
                                className="fixed inset-0 z-10"
                                onClick={() => setMenuFor(null)}
                              />
                              <div
                                className={`absolute z-20 w-48 rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm ${
                                  mine ? "right-0" : "left-0"
                                } ${up ? "bottom-full mb-1" : "top-full mt-1"}`}
                              >
                                {mine && !isSelf && (
                                  <MenuItem
                                    icon="ℹ️"
                                    label="Message info"
                                    onClick={() => {
                                      setMenuFor(null);
                                      setInfoMsg(m);
                                    }}
                                  />
                                )}
                                <MenuItem
                                  icon="↩️"
                                  label="Reply"
                                  onClick={() => startReply(m)}
                                />
                                <MenuItem
                                  icon="📋"
                                  label="Copy"
                                  onClick={() => copyMessage(m)}
                                />
                                <MenuItem
                                  icon={m.starred ? "☆" : "⭐"}
                                  label={m.starred ? "Unstar" : "Star"}
                                  onClick={() => toggleStar(m)}
                                />
                                {canEdit && (
                                  <MenuItem
                                    icon="✏️"
                                    label="Edit"
                                    onClick={() => startEdit(m)}
                                  />
                                )}
                                <MenuItem
                                  icon="🗑️"
                                  label="Delete"
                                  danger
                                  onClick={() => {
                                    setMenuFor(null);
                                    setDeleteTarget(m);
                                  }}
                                />
                              </div>
                            </>
                          )}

                            {false && (
                            <MessageMenu
                              m={m}
                              mine={mine}
                              isSelf={isSelf}
                              canEdit={canEdit}
                              up={up}
                              onClose={() => setMenuFor(null)}
                              onInfo={() => {
                                setMenuFor(null);
                                setInfoMsg(m);
                              }}
                              onReply={() => startReply(m)}
                              onCopy={() => copyMessage(m)}
                              onStar={() => toggleStar(m)}
                              onEdit={() => startEdit(m)}
                              onDelete={() => {
                                setMenuFor(null);
                                setDeleteTarget(m);
                              }}
                            />
                          )}


                          {menuFor === m._id && (
                            <MessageMenu
                              m={m}
                              mine={mine}
                              isSelf={isSelf}
                              canEdit={canEdit}
                              up={up}
                              onClose={() => setMenuFor(null)}
                              onInfo={() => {
                                setMenuFor(null);
                                setInfoMsg(m);
                              }}
                              onReply={() => startReply(m)}
                              onCopy={() => copyMessage(m)}
                              onStar={() => toggleStar(m)}
                              onEdit={() => startEdit(m)}
                              onDelete={() => {
                                setMenuFor(null);
                                setDeleteTarget(m);
                              }}
                            />
                          )}




                                                    {selected.isGroup && !mine && !deleted && (
                            <p
                              className="text-xs font-semibold mb-0.5 pr-6"
                              style={{ color: nameColor(m.sender) }}
                            >
                              {selected.members?.find((x) => x._id === m.sender)
                                ?.username || "Member"}
                            </p>
                          )}










                          {m.replyTo && !deleted && (
                            <div
                              className={`mb-1 rounded-lg border-l-4 px-2 py-1 text-xs ${
                                mine
                                  ? "bg-white/15 border-white/70"
                                  : "bg-soft border-primary"
                              }`}
                            >
                              <p
                                className={`font-semibold ${
                                  mine ? "text-white" : "text-primary"
                                }`}
                              >
                                {m.replyTo.sender === user.id
                                  ? "You"
                                  : selected.username}
                              </p>
                              <p
                                className={`truncate ${
                                  mine ? "text-white/80" : "text-muted"
                                }`}
                              >
                                {m.replyTo.text}
                              </p>
                            </div>
                          )}

                          {deleted ? (
                            <p className="italic opacity-80">
                              🚫 This message was deleted
                            </p>
                          ) : (
                                <RichBody m={m} mine={mine} />
                          )}

                          <p
                            className={`text-[10px] mt-1 flex items-center justify-end gap-1.5 ${
                              mine ? "text-white/70" : "text-muted"
                            }`}
                          >
                            {m.starred && <span>⭐</span>}
                            {m.edited && !deleted && <span>edited</span>}
                            <span>{fmtTime(m.createdAt)}</span>
                            {mine && !deleted && !isSelf && <Ticks m={m} />}
                          </p>
                        </div>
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

            {/* reply / edit bar */}
            {(replyTo || editing) && (
              <div className="flex items-center gap-3 px-4 py-2 bg-surface border-t border-line">
                <div className="flex-1 min-w-0 rounded-lg border-l-4 border-primary bg-soft px-3 py-1.5">
                  <p className="text-xs font-semibold text-primary">
                    {editing
                      ? "Editing message"
                      : `Replying to ${
                          replyTo.sender === user.id
                            ? "yourself"
                            : selected.username
                        }`}
                  </p>
                  <p className="text-xs text-muted truncate">
                      {(editing || replyTo).text ||
                      attLabel((editing || replyTo).attachment)}
                  </p>
                </div>
                <button
                  onClick={resetCompose}
                  className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
                  title="Cancel"
                >
                  ✕
                </button>
              </div>
            )}

          {/* input */}
            <Composer
              text={text}
              setText={setText}
              onType={onType}
              onKeyDown={onKeyDown}
              onSend={send}
              editing={!!editing}
              inputRef={inputRef}
              bubbleColor={bubbleColor}
              isGroup={!!selected.isGroup}
              socket={socket}
              to={selected._id}
              replyId={replyTo?._id}
              onToast={showToast}
              setMessages={setMessages}
              meId={user.id}
              onSent={(msg) => {
                if (selectedRef.current?._id === msg.receiver) {
                  setMessages((prev) => [...prev, msg]);
                }
                setConvs((prev) => ({
                  ...prev,
                  [msg.receiver]: {
                    userId: msg.receiver,
                    last: lastOf(msg),
                    unread: 0,
                  },
                }));
                setReplyTo(null);
              }}
            />
          </>
        ) : (
          <div
            style={{ backgroundColor: "var(--bg)", ...appWallpaper.style }}
            className="flex-1 flex items-center justify-center p-6"
          >
            <div className="text-center rounded-3xl bg-surface/80 backdrop-blur px-10 py-8 border border-line">
                            <MainEmpty tab={tab} />
            </div>
          </div>
        )}
      </main>

      {/* ---------- Chat theme panel ---------- */}
      {showTheme && selected && (
        <ChatThemePanel
          username={isSelf ? "yourself" : selected.username}
          setting={selectedCs}
          defaultWallpaper={appWallpaper}
          customWallpaper={customWp}
          onUpload={uploadWallpaper}
          onRemoveCustom={removeCustomWallpaper}
          onChange={(changes) => setChat(selected._id, changes)}
          onClose={() => setShowTheme(false)}
        />
      )}

      {/* ---------- Message info panel ---------- */}
      {infoMsg && selected && (
        <MessageInfo
          message={infoMsg}
          partner={selected}
          onClose={() => setInfoMsg(null)}
        />
      )}

      {/* ---------- Delete message dialog ---------- */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-surface p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-main mb-1">Delete message?</h3>
            <p className="text-sm text-muted mb-4">
              Choose how you want to delete it.
            </p>
            <div className="space-y-2">
              <button
                onClick={() => confirmDelete("me")}
                className="w-full rounded-xl bg-soft text-main font-medium py-3 hover:opacity-80 transition"
              >
                Delete for me
              </button>
              {deleteTarget.sender === user.id && !isSelf && (
                <button
                  onClick={() => confirmDelete("everyone")}
                  className="w-full rounded-xl bg-red-500 text-white font-medium py-3 hover:bg-red-600 transition"
                >
                  Delete for everyone
                </button>
              )}
              <button
                onClick={() => setDeleteTarget(null)}
                className="w-full rounded-xl text-primary font-medium py-3 hover:bg-soft transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {!locked && <InstallApp />}

      {/* ---------- Toast ---------- */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-slate-900/90 text-white text-sm px-5 py-2 shadow-lg">
          {toast}
        </div>
      )}

        {showInfo && selected && !isSelf && !selected.isGroup && (
        <ContactInfo
          person={selected}
          status={selectedStatus}
          muted={selectedCs.muted}
          onClose={() => setShowInfo(false)}
          onMute={toggleMute}
          onStarred={() => {
            setShowInfo(false);
            setShowStarred(true);
          }}
          onBlock={() => {
            setShowInfo(false);
            blockUser();
          }}
          onClear={() => {
            setShowInfo(false);
            clearChat();
          }}
          onDelete={() => {
            setShowInfo(false);
            deleteChat();
          }}
        />
      )}




            {showInfo && selected?.isGroup && (
        <GroupInfo
          group={groups.find((g) => g._id === selected._id) || selected}
          me={user}
          onClose={() => setShowInfo(false)}
          onToast={showToast}
          onChanged={loadGroups}
          onLeft={() => {
            setShowInfo(false);
            closeChat();
            loadGroups();
            fetchConvs();
            showToast("You left the group");
          }}
        />
      )}

      {groupCreate && (
        <GroupCreator
          onClose={() => setGroupCreate(false)}
          onToast={showToast}
          onCreated={async (g) => {
            setGroupCreate(false);
            await loadGroups();
            fetchConvs();
            openChat({ ...g, username: g.name, isGroup: true });
          }}
        />
      )}







      {showStarred && selected && (
        <StarredMessages
          partner={selected}
          onClose={() => setShowStarred(false)}
          onOpen={(id) => jumpToMessage(id)}
        />
      )}

      {showAllStarred && (
        <StarredMessages
          onClose={() => setShowAllStarred(false)}
          onOpen={openFromStarred}
        />
      )}

      {showAppLock && (
        <AppLockDialog
          salt={user.id}
          onClose={() => setShowAppLock(false)}
          onToast={showToast}
          onLockNow={() => {
            setShowAppLock(false);
            closeChat();
            setLocked(true);
          }}
        />
      )}


      {contactOpen && (
        <NewContact
          onClose={() => setContactOpen(false)}
          onToast={showToast}
          onOpen={(u) => {
            setContactOpen(false);
            openChat(u);
          }}
        />
      )}



      {showSettings && (
        <Settings
          onClose={() => {
            setShowSettings(false);
            setRefresh((r) => r + 1);
          }}
        />
      )}

      {locked && (
        <LockScreen
          salt={user.id}
          onUnlock={() => {
            lastActive.current = Date.now();
            setLocked(false);
          }}
          onForgot={() => {
            removePin();
            logout();
          }}
        />
      )}
    </div>
  );
}