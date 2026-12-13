import { useRef, useState } from "react";
import PhotoViewer from "./PhotoViewer";

export const attLabel = (a) => {
  if (!a) return "";
  if (a.kind === "image") return "📷 Photo";
  if (a.kind === "video") return "🎥 Video";
  if (a.kind === "audio") return "🎤 Voice message";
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

function VoicePlayer({ att, mine }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const total = att.duration || 0;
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
          mine ? "bg-white/20 hover:bg-white/30" : "bg-primary/15 text-primary hover:bg-primary/25"
        }`}
        title={playing ? "Pause" : "Play"}
      >
        {playing ? "⏸" : "▶"}
      </button>

      <div className="flex-1 min-w-0">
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

      <span className="text-lg shrink-0">🎤</span>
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

export default function MessageBody({ m, mine }) {
  const att = m.attachment;

  return (
    <>
      {att?.kind === "image" && <ImageBubble att={att} />}
      {att?.kind === "video" && (
        <video
          src={att.url}
          controls
          preload="metadata"
          playsInline
          className="rounded-xl max-h-72 max-w-full mb-1"
          style={{ maxWidth: "260px" }}
        />
      )}
      {att?.kind === "audio" && <VoicePlayer att={att} mine={mine} />}
      {att?.kind === "file" && <FileCard att={att} mine={mine} />}

      {m.text && (
        <p className="whitespace-pre-wrap break-words pr-6">{m.text}</p>
      )}
    </>
  );
}