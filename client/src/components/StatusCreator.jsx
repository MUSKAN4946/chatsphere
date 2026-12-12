import { useEffect, useRef, useState } from "react";
import api from "../api";
import { cloudinaryReady, uploadToCloudinary } from "../cloudinary";
import EmojiPicker from "./EmojiPicker";
import VideoTrimmer, { MAX_VIDEO_SEC } from "./VideoTrimmer";

export const STATUS_BGS = [
  { id: "s1", css: "#59c9ff" },
  { id: "s2", css: "#25d366" },
  { id: "s3", css: "#fcd34d", dark: true },
  { id: "s4", css: "#f87171" },
  { id: "s5", css: "#a78bfa" },
  { id: "s6", css: "#fb923c" },
  { id: "s7", css: "#1f2937" },
  { id: "s8", css: "#f9a8d4", dark: true },
  { id: "g1", css: "linear-gradient(135deg, #4f46e5, #9333ea)" },
  { id: "g2", css: "linear-gradient(135deg, #0ea5e9, #14b8a6)" },
  { id: "g3", css: "linear-gradient(135deg, #f97316, #ec4899)" },
  { id: "g4", css: "linear-gradient(135deg, #16a34a, #65a30d)" },
  { id: "g5", css: "linear-gradient(135deg, #e11d48, #f472b6)" },
  { id: "g6", css: "linear-gradient(135deg, #7c3aed, #d946ef)" },
  { id: "g7", css: "linear-gradient(135deg, #0f2027, #2c5364)" },
  { id: "g8", css: "linear-gradient(135deg, #d97706, #ef4444)" },
];

export const bgOf = (id) =>
  (STATUS_BGS.find((b) => b.id === id) || STATUS_BGS[0]).css;
export const darkOf = (id) => !!STATUS_BGS.find((b) => b.id === id)?.dark;

const FLAGS = "'Twemoji Country Flags'";

export const FONTS = [
  { id: "f1", name: "Classic", css: `${FLAGS}, system-ui, 'Segoe UI', sans-serif`, weight: 700 },
  { id: "f2", name: "Script", css: `${FLAGS}, 'Pacifico', 'Segoe Script', 'Brush Script MT', cursive`, weight: 400 },
  { id: "f3", name: "Lobster", css: `${FLAGS}, 'Lobster', 'Segoe Script', cursive`, weight: 400 },
  { id: "f4", name: "Serif", css: `${FLAGS}, 'Playfair Display', Georgia, serif`, weight: 700 },
  { id: "f5", name: "Bold", css: `${FLAGS}, 'Bebas Neue', Impact, 'Arial Narrow', sans-serif`, weight: 400 },
  { id: "f6", name: "Handwritten", css: `${FLAGS}, 'Caveat', 'Comic Sans MS', cursive`, weight: 700 },
];
export const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0];

const MAX_VIDEO_MB = 100;

const resizeToDataUrl = (file, max = 1080, quality = 0.7) =>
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

const videoDuration = (url) =>
  new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => resolve(v.duration);
    v.onerror = reject;
    v.src = url;
  });

function TopBtn({ onClick, title, children, active }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`rounded-full w-10 h-10 flex items-center justify-center text-lg transition ${
        active ? "bg-black/40" : "bg-black/20 hover:bg-black/30"
      }`}
    >
      {children}
    </button>
  );
}

export default function StatusCreator({
  initialMode = "text",
  privacyLabel = "Everyone",
  onClose,
  onPosted,
  onToast,
}) {
  const [mode, setMode] = useState(initialMode === "media" ? "media" : "text");
  const [text, setText] = useState("");
  const [bg, setBg] = useState("s1");
  const [font, setFont] = useState("f2");
  const [media, setMedia] = useState(null);
  const [trim, setTrim] = useState({ start: 0, end: 0, muted: false });
  const [caption, setCaption] = useState("");
  const [pop, setPop] = useState(null); // "emoji" | "palette" | null
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const textRef = useRef(null);

  const f = fontOf(font);
  const darkText = mode === "text" && darkOf(bg);

  useEffect(
    () => () => {
      if (media?.kind === "video") URL.revokeObjectURL(media.preview);
    },
    [media]
  );

  const pickFile = async (file) => {
    if (!file) return;

    if (file.type.startsWith("image/")) {
      try {
        setMedia({ kind: "image", preview: await resizeToDataUrl(file) });
      } catch {
        onToast("Could not read this photo");
      }
      return;
    }

    if (file.type.startsWith("video/")) {
      if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
        return onToast(
          `Video is bigger than ${MAX_VIDEO_MB} MB. Choose a smaller or 720p video.`
        );
      }
      const url = URL.createObjectURL(file);
      try {
        const d = await videoDuration(url);
        if (!Number.isFinite(d) || d < 0.5) {
          URL.revokeObjectURL(url);
          return onToast("Could not read this video");
        }
        setMedia({ kind: "video", preview: url, file, duration: d });
        // shuru mein sirf pehle 30 second chune hue
        setTrim({ start: 0, end: Math.min(d, MAX_VIDEO_SEC), muted: false });
      } catch {
        URL.revokeObjectURL(url);
        onToast("Could not read this video");
      }
      return;
    }

    onToast("Please choose a photo or video");
  };

  const canPost =
    mode === "text"
      ? !!text.trim()
      : media
      ? media.kind === "image" || trim.end > trim.start
      : false;

  const post = async () => {
    if (!canPost || busy) return;
    setBusy(true);
    try {
      if (mode === "media" && media.kind === "video") {
        if (!cloudinaryReady()) {
          setBusy(false);
          return onToast("Video needs Cloudinary setup");
        }
        const url = await uploadToCloudinary(media.file, "video");
        await api.post("/api/status/video", {
          video: url,
          caption,
          // sirf chuna hua hissa, ek hi status
          parts: [{ start: trim.start, end: trim.end }],
          fit: "contain",
          muted: trim.muted,
        });
      } else {
        const payload =
          mode === "text"
            ? { type: "text", text, bg, font }
            : { type: "image", image: media.preview, caption };
        await api.post("/api/status", payload);
      }
      onToast("Status posted 🟢");
      onPosted();
      onClose();
    } catch (err) {
      onToast(
        err.response?.data?.message || err.message || "Could not post status"
      );
      setBusy(false);
    }
  };

  const addEmoji = (e) => {
    if (mode === "text") setText((t) => (t + e).slice(0, 700));
    else setCaption((c) => (c + e).slice(0, 200));
  };

  const nextFont = () => {
    const i = FONTS.findIndex((x) => x.id === font);
    setFont(FONTS[(i + 1) % FONTS.length].id);
    setPop(null);
  };

  return (
    <div
      className="fixed inset-x-0 top-0 h-dvh z-[70] flex flex-col"
      style={{
        background:
          mode === "text" ? bgOf(bg) : "linear-gradient(135deg,#0b1220,#111a2e)",
        color: darkText ? "#111827" : "#ffffff",
      }}
    >
      {/* popover ke bahar click */}
      {pop && <div className="fixed inset-0 z-40" onClick={() => setPop(null)} />}

      {/* top bar */}
      <div className="shrink-0 flex items-center gap-2 px-4 py-4">
        <TopBtn onClick={onClose} title="Cancel">
          ✕
        </TopBtn>

        <div className="flex-1 flex justify-center">
          <div className="flex rounded-full bg-black/20 p-1">
            {[
              ["text", "✍️ Text"],
              ["media", "📷 Photo / video"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => {
                  setMode(key);
                  setPop(null);
                }}
                className={`rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium transition ${
                  mode === key
                    ? "bg-white text-slate-900"
                    : "opacity-80 hover:opacity-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {mode === "text" ? (
          <div className="relative z-50 flex items-center gap-1">
            <TopBtn
              onClick={() => setPop(pop === "emoji" ? null : "emoji")}
              title="Emoji"
              active={pop === "emoji"}
            >
              😊
            </TopBtn>
            <TopBtn onClick={nextFont} title={`Font: ${f.name}`}>
              <span className="text-sm font-bold">Aa</span>
            </TopBtn>
            <TopBtn
              onClick={() => setPop(pop === "palette" ? null : "palette")}
              title="Background color"
              active={pop === "palette"}
            >
              🎨
            </TopBtn>

            {pop === "emoji" && (
              <EmojiPicker
                className="absolute right-0 top-full mt-2"
                onPick={addEmoji}
              />
            )}

            {pop === "palette" && (
              <div
                className="absolute right-0 top-full mt-2 grid grid-cols-4 gap-3 rounded-2xl bg-surface text-main border border-line shadow-2xl p-4 w-64"
                onClick={(e) => e.stopPropagation()}
              >
                {STATUS_BGS.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      setBg(b.id);
                      setPop(null);
                    }}
                    style={{ background: b.css }}
                    className={`w-12 h-12 rounded-full border-2 transition hover:scale-110 ${
                      bg === b.id ? "border-primary scale-110" : "border-line"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="w-10" />
        )}
      </div>

      {/* body */}
      <div
        className={`flex-1 min-h-0 flex flex-col items-center px-6 ${
          mode === "media" && media
            ? "justify-start overflow-y-auto py-2"
            : "justify-center"
        }`}
        onClick={() => mode === "text" && textRef.current?.focus()}
      >
        {mode === "text" ? (
          <textarea
            ref={textRef}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 700))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) post();
            }}
            placeholder="Type a status"
            style={{ fontFamily: f.css, fontWeight: f.weight }}
            className="w-full max-w-2xl h-64 resize-none bg-transparent text-center text-4xl sm:text-5xl outline-none placeholder:opacity-60 placeholder:text-current"
          />
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) pickFile(file);
              }}
            />

            {media ? (
              <>
                {media.kind === "image" ? (
                  <img
                    src={media.preview}
                    alt="Status preview"
                    className="max-h-[52vh] max-w-full rounded-2xl object-contain shadow-2xl"
                  />
                ) : (
                  <VideoTrimmer
                    url={media.preview}
                    duration={media.duration}
                    value={trim}
                    onChange={setTrim}
                  />
                )}

                {/* caption + emoji, ek hi line mein */}
                <div className="relative z-50 mt-4 w-full max-w-xl flex items-center rounded-full bg-white/15 focus-within:bg-white/25 pl-1 pr-3 transition">
                  <button
                    onClick={() => setPop(pop === "emoji" ? null : "emoji")}
                    className="shrink-0 w-11 h-11 rounded-full text-xl hover:bg-white/15 transition"
                    title="Emoji"
                  >
                    😊
                  </button>
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value.slice(0, 200))}
                    placeholder="Add a caption..."
                    className="flex-1 min-w-0 bg-transparent px-2 py-3 text-sm placeholder-white/60 outline-none"
                  />
                  {pop === "emoji" && (
                    <EmojiPicker
                      className="absolute bottom-full left-0 mb-2"
                      onPick={addEmoji}
                    />
                  )}
                </div>

                <button
                  onClick={() => fileRef.current?.click()}
                  className="mt-3 mb-2 text-sm opacity-80 underline"
                >
                  Choose a different file
                </button>
              </>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-white/50 px-12 py-14 hover:bg-white/10 transition"
              >
                <span className="text-5xl">📷</span>
                <span className="font-semibold">Choose a photo or video</span>
                <span className="text-xs opacity-70">
                  Camera or gallery · up to {MAX_VIDEO_SEC} seconds of video
                </span>
              </button>
            )}
          </>
        )}
      </div>

      {/* bottom bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-5">
        <span className="inline-flex items-center gap-2 rounded-full bg-black/25 text-white px-4 py-2 text-sm">
          🟢 Status ({privacyLabel})
        </span>

        <button
          onClick={post}
          disabled={!canPost || busy}
          title="Post status"
          className="shrink-0 min-w-14 h-14 rounded-full bg-white text-primary shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition disabled:opacity-50 disabled:hover:scale-100"
        >
          {busy ? (
            <span className="text-[11px] font-semibold px-3">
              {media?.kind === "video" ? "Uploading..." : "..."}
            </span>
          ) : (
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7">
              <path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}