import { useEffect, useRef, useState } from "react";
import { cloudinaryReady, uploadToCloudinary } from "../cloudinary";
import EmojiPicker from "./EmojiPicker";
import CameraModal from "./CameraModal";
import ContactPicker from "./ContactPicker";
import PollCreator from "./PollCreator";
import StickerMaker from "./StickerMaker";

const MAX_IMAGE_MB = 25;
const MAX_VIDEO_MB = 100;
const MAX_DOC_MB = 10;
const MAX_AUDIO_MB = 25;
const MAX_REC_SEC = 300;

const mmss = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const fmtSize = (n) =>
  n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1048576).toFixed(1)} MB`;

// bade photo ko chhota karta hai (gif / svg ko chhodke)
const resizeImage = (file, max = 1600, quality = 0.82) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(
        (b) =>
          b
            ? resolve(
                new File([b], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
                  type: "image/jpeg",
                })
              )
            : reject(new Error("Could not process photo")),
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read photo"));
    };
    img.src = url;
  });

const audioDuration = (url) =>
  new Promise((resolve) => {
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () =>
      resolve(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
    a.onerror = () => resolve(0);
    a.src = url;
  });

/* ---------------- send se pehle preview ---------------- */
function AttachPreview({ item, onCancel, onSend }) {
  const [caption, setCaption] = useState("");
  const [emoji, setEmoji] = useState(false);
  const [once, setOnce] = useState(false);

  const title =
    item.kind === "file"
      ? "Send document"
      : item.kind === "video"
      ? "Send video"
      : item.kind === "audio"
      ? "Send audio"
      : "Send photo";

    const canOnce =
    item.kind !== "file" && item.kind !== "audio" && !item.isGroup;

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-black/95 text-white">
      {emoji && (
        <div className="fixed inset-0 z-[76]" onClick={() => setEmoji(false)} />
      )}

      <div className="shrink-0 flex items-center gap-3 px-4 py-4">
        <button
          onClick={onCancel}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition"
          title="Cancel"
        >
          ✕
        </button>
        <p className="font-semibold truncate">{title}</p>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        {item.kind === "image" && (
          <img
            src={item.url}
            alt="Preview"
            className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
          />
        )}
        {item.kind === "video" && (
          <video
            src={item.url}
            controls
            playsInline
            className="max-h-full max-w-full rounded-2xl shadow-2xl"
          />
        )}
        {item.kind === "audio" && (
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-white/10 px-8 py-8 text-center">
            <span className="text-6xl">🎵</span>
            <p className="font-semibold break-all max-w-xs">{item.name}</p>
            <audio src={item.url} controls className="w-72 max-w-full" />
          </div>
        )}
        {item.kind === "file" && (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/10 px-10 py-10 text-center max-w-xs">
            <span className="text-6xl">📄</span>
            <p className="font-semibold break-all">{item.name}</p>
            <p className="text-sm text-white/70">{fmtSize(item.size)}</p>
          </div>
        )}
      </div>

      {once && canOnce && (
        <p className="text-center text-xs text-white/70 pb-2">
          ① The receiver can open this only once.
        </p>
      )}

      <div className="shrink-0 p-3">
        <div className="relative z-[77] mx-auto max-w-2xl flex items-center gap-2">
          <div className="relative flex-1 min-w-0 flex items-center rounded-full bg-white/15 pl-1 pr-3 focus-within:bg-white/25 transition">
            <button
              onClick={() => setEmoji(!emoji)}
              className="shrink-0 w-11 h-11 rounded-full text-xl hover:bg-white/15 transition"
              title="Emoji"
            >
              😊
            </button>
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 500))}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSend(caption, once);
              }}
              placeholder="Add a caption..."
              className="flex-1 min-w-0 bg-transparent px-2 py-3 text-sm placeholder-white/60 outline-none"
            />
            {emoji && (
              <EmojiPicker
                className="absolute bottom-full left-0 mb-2"
                onPick={(e) => setCaption((c) => (c + e).slice(0, 500))}
              />
            )}
          </div>

          {canOnce && (
            <button
              onClick={() => setOnce(!once)}
              title="View once"
              className={`shrink-0 w-11 h-11 rounded-full border-2 border-dashed text-base font-bold transition ${
                once
                  ? "bg-white text-primary border-white"
                  : "border-white/70 text-white hover:bg-white/15"
              }`}
            >
              1
            </button>
          )}

          <button
            onClick={() => onSend(caption, once)}
            title="Send"
            className="shrink-0 w-14 h-14 rounded-full bg-white text-primary shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7">
              <path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- main message box ---------------- */
export default function Composer({
  isGroup = false,
  text,
  setText,
  onType,
  onKeyDown,
  onSend,
  editing,
  inputRef,
  bubbleColor,
  socket,
  to,
  replyId,
  setMessages,
  meId,
  onSent,
  onToast,
}) {
  const [menu, setMenu] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [pending, setPending] = useState(null);
  const [camera, setCamera] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [rec, setRec] = useState(null); // { secs }
  const [recOnce, setRecOnce] = useState(false);

  const mediaRef = useRef(null);
  const docRef = useRef(null);
  const audioRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const startedAt = useRef(0);
  const cancelRef = useRef(false);
  const onceRef = useRef(false);

  const sendStyle = bubbleColor ? { backgroundColor: bubbleColor } : undefined;
  const sendCls = `shrink-0 rounded-full text-white font-semibold hover:opacity-90 transition disabled:opacity-50 ${
    bubbleColor ? "" : "bg-primary"
  }`;

  // socket se message bhejo, bana hua message wapas milta hai
  const sendMsg = (attachment, caption = "") =>
    new Promise((resolve, reject) => {
      if (!socket) return reject(new Error("Not connected"));
      socket.emit(
        "message:send",
        { to, text: String(caption).trim(), replyTo: replyId, attachment },
        (res) =>
          res?.error ? reject(new Error(res.error)) : resolve(res.message)
      );
    });

  // contact / poll (upload ki zaroorat nahi)
  const sendDirect = async (attachment) => {
    try {
      onSent(await sendMsg(attachment));
    } catch (err) {
      onToast(err.message || "Could not send");
    }
  };

  /* ---------- upload peeche chalta hai, message turant dikhta hai ---------- */
  const queueUpload = async (job) => {
    const {
      kind,
      file,
      previewUrl = "",
      name,
      caption = "",
      once = false,
      voice = false,
      duration = 0,
      mime,
    } = job;

    const id = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    setMessages((prev) => [
      ...prev,
      {
        _id: id,
        sender: meId,
        receiver: to,
        text: once ? "" : String(caption).trim(),
        createdAt: new Date().toISOString(),
        pending: true,
        progress: 0,
        attachment: {
          kind,
          local: true,
          url: previewUrl,
          name,
          size: file.size,
          once,
          voice,
          duration,
        },
      },
    ]);

    try {
      let f = file;
      if (kind === "image" && !/gif|svg/.test(f.type)) {
        f = await resizeImage(f);
      }
      const resource =
        kind === "image" || kind === "sticker"
          ? "image"
          : kind === "file"
          ? "raw"
          : "video";

      const url = await uploadToCloudinary(f, resource, (p) =>
        setMessages((prev) =>
          prev.map((m) => (m._id === id ? { ...m, progress: p } : m))
        )
      );

      const real = await sendMsg(
        {
          kind,
          url,
          name,
          size: f.size,
          mime: mime || f.type,
          duration,
          voice,
          once,
        },
        caption
      );

      setMessages((prev) => prev.filter((m) => m._id !== id));
      onSent(real);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== id));
      onToast(err.message || "Could not send");
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    }
  };

  /* ---------- file chunna ---------- */
  const pick = async (file, forced) => {
    if (!file) return;
    const kind =
      forced ||
      (file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
        ? "audio"
        : "file");
    const mb = file.size / 1048576;

    if (kind === "image" && mb > MAX_IMAGE_MB) {
      return onToast(`Photo must be under ${MAX_IMAGE_MB} MB`);
    }
    if (kind === "video" && mb > MAX_VIDEO_MB) {
      return onToast(`Video must be under ${MAX_VIDEO_MB} MB`);
    }
    if (kind === "audio" && mb > MAX_AUDIO_MB) {
      return onToast(`Audio must be under ${MAX_AUDIO_MB} MB`);
    }
    if (kind === "file" && mb > MAX_DOC_MB) {
      return onToast(`Document must be under ${MAX_DOC_MB} MB`);
    }

    const url = kind === "file" ? "" : URL.createObjectURL(file);
    const duration = kind === "audio" ? await audioDuration(url) : 0;

        setPending({
      kind,
      file,
      url,
      name: file.name,
      size: file.size,
      duration,
      isGroup,
    });
    setMenu(false);
  };

  const closePending = () => {
    if (pending?.url) URL.revokeObjectURL(pending.url);
    setPending(null);
  };

  const sendPending = (caption, once) => {
    if (!pending) return;
    if (!cloudinaryReady()) {
      return onToast("Media sharing needs Cloudinary setup");
    }
    const p = pending;
    setPending(null); // preview band, upload peeche chalega

    queueUpload({
      kind: p.kind,
      file: p.file,
      previewUrl: p.url,
      name: p.name,
      caption,
      once: !!once && p.kind !== "file" && p.kind !== "audio",
      voice: false,
      duration: p.duration || 0,
      mime: p.file.type,
    });
  };

  // sticker
  const sendSticker = (file) => {
    if (!cloudinaryReady()) {
      return onToast("Stickers need Cloudinary setup");
    }
    setStickerOpen(false);
    queueUpload({
      kind: "sticker",
      file,
      previewUrl: URL.createObjectURL(file),
      name: "sticker.png",
      mime: "image/png",
    });
  };

  /* ---------- voice message ---------- */
  const finishRec = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setRec(null);
    const once = onceRef.current;
    onceRef.current = false;
    setRecOnce(false);
    if (cancelRef.current) return;

    const secs = (Date.now() - startedAt.current) / 1000;
    if (secs < 1) return onToast("Voice message is too short");

    const mime =
      recRef.current?.mimeType || chunksRef.current[0]?.type || "audio/webm";
    const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
    const file = new File(chunksRef.current, `voice-${Date.now()}.${ext}`, {
      type: mime,
    });

    queueUpload({
      kind: "audio",
      file,
      name: file.name,
      once,
      voice: true,
      duration: Math.round(secs),
      mime: mime.split(";")[0],
    });
  };

  const stopRec = (cancel) => {
    cancelRef.current = cancel;
    clearInterval(timerRef.current);
    if (recRef.current && recRef.current.state !== "inactive") {
      recRef.current.stop();
    }
  };

  const startRec = async () => {
    if (!socket) return onToast("Not connected");
    if (!cloudinaryReady()) return onToast("Voice needs Cloudinary setup");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return onToast("Voice recording is not supported in this browser");
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const types = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

      chunksRef.current = [];
      cancelRef.current = false;
      onceRef.current = false;
      setRecOnce(false);
      r.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      r.onstop = finishRec;
      recRef.current = r;
      startedAt.current = Date.now();
      r.start();

      setRec({ secs: 0 });
      timerRef.current = setInterval(() => {
        const s = Math.floor((Date.now() - startedAt.current) / 1000);
        setRec({ secs: s });
        if (s >= MAX_REC_SEC) stopRec(false);
      }, 250);
    } catch {
      onToast("Microphone permission is needed");
    }
  };

  const toggleRecOnce = () => {
    onceRef.current = !onceRef.current;
    setRecOnce(onceRef.current);
  };

  // page chhodne par recording band
  useEffect(
    () => () => {
      cancelRef.current = true;
      clearInterval(timerRef.current);
      if (recRef.current && recRef.current.state !== "inactive") {
        recRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  const hasText = !!text.trim();

  /* ---------- recording wali bar ---------- */
  if (rec) {
    return (
      <div className="flex items-center gap-3 p-3 bg-surface border-t border-line">
        <style>{`@keyframes rec-bar { 0%,100% { height: 20% } 50% { height: 100% } }`}</style>

        <button
          onClick={() => stopRec(true)}
          className="shrink-0 w-11 h-11 rounded-full text-xl text-red-500 hover:bg-soft transition"
          title="Cancel"
        >
          🗑️
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-3 rounded-full bg-soft px-4 py-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="font-mono text-sm text-main">{mmss(rec.secs)}</span>
          <div className="flex-1 flex items-center gap-[3px] h-6">
            {Array.from({ length: 28 }).map((_, i) => (
              <span
                key={i}
                className="w-[3px] rounded-full bg-primary/70"
                style={{
                  height: "40%",
                  animation: "rec-bar 0.9s ease-in-out infinite",
                  animationDelay: `${(i % 9) * 0.07}s`,
                }}
              />
            ))}
          </div>
        </div>

        <button
          onClick={toggleRecOnce}
          style={isGroup ? { display: "none" } : undefined}
          title="View once"
          className={`shrink-0 w-11 h-11 rounded-full border-2 border-dashed text-base font-bold transition ${
            recOnce
              ? "bg-primary text-white border-primary"
              : "border-muted text-muted hover:bg-soft"
          }`}
        >
          1
        </button>

        <button
          onClick={() => stopRec(false)}
          style={sendStyle}
          className={`${sendCls} w-12 h-12 flex items-center justify-center`}
          title="Send voice message"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" />
          </svg>
        </button>
      </div>
    );
  }

  const menuItems = [
    ["📄", "Document", "bg-violet-500", () => docRef.current?.click()],
    ["🖼️", "Photos & videos", "bg-blue-500", () => mediaRef.current?.click()],
    [
      "📷",
      "Camera",
      "bg-rose-500",
      () => {
        setMenu(false);
        setCamera(true);
      },
    ],
    ["🎧", "Audio", "bg-orange-500", () => audioRef.current?.click()],
    [
      "👤",
      "Contact",
      "bg-sky-500",
      () => {
        setMenu(false);
        setContactOpen(true);
      },
    ],
    [
      "📊",
      "Poll",
      "bg-amber-500",
      () => {
        setMenu(false);
        setPollOpen(true);
      },
    ],
    [
      "✨",
      "New sticker",
      "bg-emerald-500",
      () => {
        setMenu(false);
        setStickerOpen(true);
      },
    ],
  ];

  /* ---------- normal bar (WhatsApp jaisa) ---------- */
  return (
    <>
      <div className="relative flex items-end gap-2 p-3 bg-surface border-t border-line">
        {(menu || emoji) && (
          <div
            className="fixed inset-0 z-10"
            onClick={() => {
              setMenu(false);
              setEmoji(false);
            }}
          />
        )}

        {/* ek hi pill: 📎 + 😊 + text */}
        <div className="relative flex-1 min-w-0 flex items-end rounded-3xl bg-soft pl-1 pr-3 focus-within:ring-2 focus-within:ring-primary/40 transition">
          {!editing && (
            <div className="relative z-20 shrink-0">
              <button
                onClick={() => {
                  setMenu(!menu);
                  setEmoji(false);
                }}
                className="w-11 h-11 rounded-full text-xl hover:bg-line/60 transition"
                title="Attach"
              >
                📎
              </button>

              {menu && (
                <div className="absolute bottom-full left-0 mb-2 w-60 rounded-2xl bg-surface text-main border border-line shadow-2xl py-2 text-sm">
                  {menuItems.map(([icon, label, color, fn]) => (
                    <button
                      key={label}
                      onClick={fn}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition"
                    >
                      <span
                        className={`w-9 h-9 rounded-full ${color} text-white flex items-center justify-center`}
                      >
                        {icon}
                      </span>
                      <span className="flex-1 font-medium">{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="relative z-20 shrink-0">
            <button
              onClick={() => {
                setEmoji(!emoji);
                setMenu(false);
              }}
              className="w-11 h-11 rounded-full text-xl hover:bg-line/60 transition"
              title="Emoji"
            >
              😊
            </button>
            {emoji && (
              <EmojiPicker
                className="absolute bottom-full left-0 mb-2"
                onPick={(e) => setText((t) => (t + e).slice(0, 2000))}
              />
            )}
          </div>

          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            onChange={onType}
            onKeyDown={onKeyDown}
            placeholder="Type a message"
            className="flex-1 min-w-0 max-h-32 resize-none bg-transparent px-2 py-3 text-sm text-main placeholder-muted outline-none"
          />
        </div>

        {hasText || editing ? (
          <button
            onClick={onSend}
            disabled={!hasText}
            style={sendStyle}
            className={`${sendCls} px-6 h-12 text-sm`}
          >
            {editing ? "Save" : "Send"}
          </button>
        ) : (
          <button
            onClick={startRec}
            style={sendStyle}
            className={`${sendCls} w-12 h-12 flex items-center justify-center text-xl`}
            title="Record voice message"
          >
            🎤
          </button>
        )}
      </div>

      {/* hidden file inputs */}
      <input
        ref={mediaRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          pick(f);
        }}
      />
      <input
        ref={docRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          pick(f, "file");
        }}
      />
      <input
        ref={audioRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          pick(f, "audio");
        }}
      />

      {camera && (
        <CameraModal
          onClose={() => setCamera(false)}
          onToast={onToast}
          onCapture={(file) =>
            pick(file, file.type.startsWith("video/") ? "video" : "image")
          }
        />
      )}

      {contactOpen && (
        <ContactPicker
          onClose={() => setContactOpen(false)}
          onPick={(c) => {
            setContactOpen(false);
            sendDirect({ kind: "contact", contact: c });
          }}
        />
      )}

      {pollOpen && (
        <PollCreator
          onClose={() => setPollOpen(false)}
          onCreate={(poll) => {
            setPollOpen(false);
            sendDirect({ kind: "poll", poll });
          }}
        />
      )}

      {stickerOpen && (
        <StickerMaker
          onClose={() => setStickerOpen(false)}
          onDone={sendSticker}
          onToast={onToast}
        />
      )}

      {pending && (
        <AttachPreview
          item={pending}
          onCancel={closePending}
          onSend={sendPending}
        />
      )}
    </>
  );
}