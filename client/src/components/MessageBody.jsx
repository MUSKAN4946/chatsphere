import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import api from "../api";
import { useSocket } from "../context/SocketContext";
import PhotoViewer from "./PhotoViewer";
import { ContactCard, PollBubble, StickerBubble } from "./ExtraBubbles";

export const attLabel = (a) => {
  if (!a) return "";
  const once = a.once ? "① " : "";
  if (a.kind === "image") return `${once}📷 Photo`;
  if (a.kind === "video") return `${once}🎥 Video`;
  if (a.kind === "audio") {
    return `${once}🎤 ${a.voice === false ? "Audio" : "Voice message"}`;
  }
  if (a.kind === "sticker") return "✨ Sticker";
  if (a.kind === "poll") return `📊 ${a.poll?.question || "Poll"}`;
  if (a.kind === "contact") return `👤 ${a.contact?.username || "Contact"}`;
  return `📄 ${a.name || "Document"}`;
};

const mmss = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const fmtSize = (n) =>
  !n
    ? ""
    : n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1048576).toFixed(1)} MB`;

/* ---------- audio / voice player ---------- */
function VoicePlayer({ att, mine }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const total = att.duration || 0;
  const isFile = att.voice === false; // gaane / audio file
  // purane browsers (jaise Safari) ke liye mp3 ka option
  const mp3 = att.url.replace(/\.[a-z0-9]+$/i, ".mp3");

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  };

  return (
    <div className="flex items-center gap-3 min-w-[230px] pr-6">
      <audio
        ref={ref}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCur(0);
        }}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
      >
        <source src={att.url} type={att.mime || undefined} />
        <source src={mp3} type="audio/mpeg" />
      </audio>

      <button
        onClick={toggle}
        className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition ${
          mine
            ? "bg-white/20 hover:bg-white/30"
            : "bg-primary/15 text-primary hover:bg-primary/25"
        }`}
        title={playing ? "Pause" : "Play"}
      >
        {playing ? "⏸" : "▶"}
      </button>

      <div className="flex-1 min-w-0">
        {isFile && (
          <p className="text-xs font-medium truncate mb-1">{att.name}</p>
        )}
        <input
          type="range"
          min="0"
          max={total || 1}
          step="0.1"
          value={Math.min(cur, total || 1)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (ref.current) ref.current.currentTime = v;
            setCur(v);
          }}
          className="w-full h-1 cursor-pointer"
          style={{ accentColor: mine ? "#ffffff" : "var(--primary)" }}
        />
        <p className="text-[11px] opacity-80 mt-1">
          {mmss(playing || cur > 0 ? cur : total)}
        </p>
      </div>

      <span className="text-lg shrink-0">{isFile ? "🎵" : "🎤"}</span>
    </div>
  );
}

function ImageBubble({ att }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <img
        src={att.url}
        alt={att.name || "Photo"}
        loading="lazy"
        draggable={false}
        onClick={() => setOpen(true)}
        className="rounded-xl max-h-72 w-auto object-cover cursor-zoom-in mb-1"
        style={{ maxWidth: "260px" }}
      />
      {open && (
        <PhotoViewer
          src={att.url}
          name={att.name || "Photo"}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function FileCard({ att, mine }) {
  return (
    <a
      href={att.url}
      target="_blank"
      rel="noreferrer"
      download={att.name}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 mb-1 min-w-[220px] pr-6 transition ${
        mine ? "bg-white/15 hover:bg-white/25" : "bg-soft hover:opacity-80"
      }`}
    >
      <span className="text-3xl">📄</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium truncate">{att.name || "Document"}</span>
        <span className="block text-xs opacity-70">{fmtSize(att.size)}</span>
      </span>
      <span className="text-lg">⬇</span>
    </a>
  );
}

/* ---------- bhejte waqt (upload chal raha hai) ---------- */
function Ring({ pct }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative w-14 h-14">
      <svg viewBox="0 0 44 44" className="w-14 h-14 -rotate-90">
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="rgba(0,0,0,.45)"
          stroke="rgba(255,255,255,.3)"
          strokeWidth="3"
        />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-white">
        {pct}%
      </span>
    </div>
  );
}

function PendingBody({ m, mine }) {
  const att = m.attachment;
  const pct = Math.round((m.progress || 0) * 100);

  let body = null;

  if (att.once) {
    body = (
      <div
        className={`flex items-center gap-3 rounded-xl px-3 py-2 mb-1 min-w-[210px] pr-6 ${
          mine ? "bg-white/15" : "bg-soft"
        }`}
      >
        <span className="shrink-0 w-10 h-10 rounded-full border-2 border-dashed border-white/80 flex items-center justify-center text-lg font-bold">
          1
        </span>
        <span className="min-w-0">
          <span className="block font-medium">
            {att.kind === "image" ? "Photo" : att.kind === "video" ? "Video" : "Voice message"}
          </span>
          <span className="block text-xs opacity-70">Sending... {pct}%</span>
        </span>
      </div>
    );
    } else if (att.kind === "image" || att.kind === "sticker") {
    body = (
      <div className="relative inline-block mb-1">
        <img
          src={att.url}
          alt=""
          draggable={false}
          className="rounded-xl max-h-72 w-auto object-cover"
          style={{ maxWidth: "260px" }}
        />
        <div className="absolute inset-0 rounded-xl bg-black/25 flex items-center justify-center">
          <Ring pct={pct} />
        </div>
      </div>
    );
  } else if (att.kind === "video") {
    body = (
      <div className="relative inline-block mb-1">
        <video
          src={`${att.url}#t=0.1`}
          preload="metadata"
          muted
          playsInline
          className="rounded-xl max-h-72 max-w-full"
          style={{ maxWidth: "260px" }}
        />
        <div className="absolute inset-0 rounded-xl bg-black/25 flex items-center justify-center">
          <Ring pct={pct} />
        </div>
      </div>
    );
  } else if (att.kind === "audio") {
    body = (
      <div className="flex items-center gap-3 min-w-[230px] pr-6 mb-1">
        <span className="text-2xl">{att.voice === false ? "🎵" : "🎤"}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">
            {att.voice === false ? att.name : "Sending voice message..."}
          </p>
          <div className="h-1 rounded-full bg-white/30 mt-2 overflow-hidden">
            <div
              className="h-full bg-white transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <span className="text-xs opacity-80">{pct}%</span>
      </div>
    );
  } else {
    body = (
      <div
        className={`flex items-center gap-3 rounded-xl px-3 py-2 mb-1 min-w-[220px] pr-6 ${
          mine ? "bg-white/15" : "bg-soft"
        }`}
      >
        <span className="text-3xl">📄</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate">{att.name}</span>
          <span className="block text-xs opacity-70">
            {fmtSize(att.size)} · {pct}%
          </span>
        </span>
      </div>
    );
  }

  return (
    <>
      {body}
      {m.text && (
        <p className="whitespace-pre-wrap break-words pr-6">{m.text}</p>
      )}
    </>
  );
}

/* ---------- view once: full screen viewer ---------- */
function OnceViewer({ data, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const mp3 = data.url.replace(/\.[a-z0-9]+$/i, ".mp3");

  return createPortal(
    <div
      className="fixed inset-0 z-[96] bg-black flex flex-col text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="shrink-0 flex items-center gap-3 px-4 py-4">
        <button
          onClick={onClose}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition"
          title="Close"
        >
          ✕
        </button>
        <p className="font-semibold">① View once</p>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        {data.kind === "image" && (
          <img
            src={data.url}
            alt="View once"
            draggable={false}
            className="max-h-full max-w-full object-contain rounded-xl"
          />
        )}
        {data.kind === "video" && (
          <video
            src={data.url}
            controls
            autoPlay
            playsInline
            controlsList="nodownload noplaybackrate"
            disablePictureInPicture
            className="max-h-full max-w-full rounded-xl"
          />
        )}
        {data.kind === "audio" && (
          <div className="flex flex-col items-center gap-5 rounded-3xl bg-white/10 px-8 py-10">
            <span className="text-6xl">🎤</span>
            <audio
              controls
              autoPlay
              controlsList="nodownload noplaybackrate"
              className="w-72 max-w-full"
            >
              <source src={data.url} type={data.mime || undefined} />
              <source src={mp3} type="audio/mpeg" />
            </audio>
          </div>
        )}
      </div>

      {data.text && (
        <div className="shrink-0 px-6 pb-3 text-center">
          <span className="inline-block max-w-xl rounded-2xl bg-white/15 px-4 py-2 text-sm whitespace-pre-wrap break-words">
            {data.text}
          </span>
        </div>
      )}

      <p className="shrink-0 text-center text-xs text-white/60 pb-5 px-6">
        This can be opened only once. After you close it, it is gone.
      </p>
    </div>,
    document.body
  );
}

function OnceBubble({ m, mine }) {
  const att = m.attachment;
  const { socket } = useSocket();
  const [opened, setOpened] = useState(!!att.opened);
  const [viewing, setViewing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => setOpened(!!att.opened), [att.opened]);

  // samne wale ne khola toh live "Opened"
  useEffect(() => {
    if (!socket) return;
    const h = ({ id }) => id === m._id && setOpened(true);
    socket.on("message:once-opened", h);
    return () => socket.off("message:once-opened", h);
  }, [socket, m._id]);

  const label =
    att.kind === "image" ? "Photo" : att.kind === "video" ? "Video" : "Voice message";

  const open = async () => {
    if (mine || opened || busy) return;
    setBusy(true);
    setErr("");
    try {
      const { data } = await api.post(`/api/messages/${m._id}/open`);
      setViewing(data);
      setOpened(true);
    } catch (e) {
      if (e.response?.status === 410) setOpened(true);
      else setErr("Could not open. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const sub = opened
    ? "Opened"
    : mine
    ? "View once · not opened yet"
    : busy
    ? "Opening..."
    : "Tap to view once";

  return (
    <>
      <button
        onClick={open}
        disabled={mine || opened}
        className={`flex items-center gap-3 rounded-xl px-3 py-2 mb-1 min-w-[210px] pr-6 text-left transition ${
          mine ? "bg-white/15" : "bg-soft"
        } ${!mine && !opened ? "hover:opacity-80" : "opacity-70"}`}
      >
        <span
          className={`shrink-0 w-10 h-10 rounded-full border-2 border-dashed flex items-center justify-center text-lg font-bold ${
            mine ? "border-white/80" : "border-primary text-primary"
          }`}
        >
          1
        </span>
        <span className="min-w-0">
          <span className="block font-medium">{label}</span>
          <span className="block text-xs opacity-70">{sub}</span>
        </span>
      </button>
      {err && <p className="text-xs text-red-300 mb-1">{err}</p>}

      {viewing && <OnceViewer data={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

export default function MessageBody({ m, mine }) {
  const att = m.attachment;

  if (m.pending && att) return <PendingBody m={m} mine={mine} />;

  return (
    <>
      {att?.once && <OnceBubble m={m} mine={mine} />}
      {att?.kind === "sticker" && <StickerBubble att={att} />}
      {att?.kind === "contact" && <ContactCard att={att} mine={mine} />}
      {att?.kind === "poll" && <PollBubble m={m} mine={mine} />}
      {att && !att.once && att.kind === "image" && <ImageBubble att={att} />}
      {att && !att.once && att.kind === "video" && (
        <video
          src={att.url}
          controls
          preload="metadata"
          playsInline
          className="rounded-xl max-h-72 max-w-full mb-1"
          style={{ maxWidth: "260px" }}
        />
      )}
      {att && !att.once && att.kind === "audio" && (
        <VoicePlayer att={att} mine={mine} />
      )}
      {att && !att.once && att.kind === "file" && (
        <FileCard att={att} mine={mine} />
      )}

      {m.text && (
        <p className="whitespace-pre-wrap break-words pr-6">{m.text}</p>
      )}
    </>
  );
}