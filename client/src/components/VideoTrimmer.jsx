import { useEffect, useRef, useState } from "react";

// ek status mein video ka max itna hissa
export const MAX_VIDEO_SEC = 30;

const mmss = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// video se chhoti thumbnails nikalta hai
function makeThumbs(url, duration, count, isAlive) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.playsInline = true;
    v.src = url;

    const canvas = document.createElement("canvas");
    const out = [];
    let i = 0;

    const grab = () => {
      if (!isAlive() || i >= count) return resolve(out);
      v.currentTime = Math.min(
        Math.max(duration - 0.1, 0),
        ((i + 0.5) * duration) / count
      );
    };

    v.onloadeddata = () => {
      const w = 72;
      canvas.width = w;
      canvas.height = Math.round((v.videoHeight / v.videoWidth) * w) || 128;
      grab();
    };
    v.onseeked = () => {
      try {
        canvas
          .getContext("2d")
          .drawImage(v, 0, 0, canvas.width, canvas.height);
        out.push(canvas.toDataURL("image/jpeg", 0.5));
      } catch {
        /* ignore */
      }
      i += 1;
      grab();
    };
    v.onerror = () => resolve(out);
  });
}

export default function VideoTrimmer({ url, duration, value, onChange }) {
  const { start, end, muted } = value;
  const canTrim = duration >= 2;

  const videoRef = useRef(null);
  const stripRef = useRef(null);
  const [thumbs, setThumbs] = useState([]);
  const [playing, setPlaying] = useState(true);
  const [now, setNow] = useState(start);
  const [dragging, setDragging] = useState(null); // { mode, grab }

  const sel = end - start;

  // thumbnails
  useEffect(() => {
    let alive = true;
    makeThumbs(url, duration, 10, () => alive).then(
      (t) => alive && setThumbs(t)
    );
    return () => {
      alive = false;
    };
  }, [url]);

  // play / pause
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [playing]);

  const seek = (t) => {
    const v = videoRef.current;
    if (v) v.currentTime = t;
    setNow(t);
  };

  const toTime = (clientX) => {
    const rect = stripRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return clamp(((clientX - rect.left) / rect.width) * duration, 0, duration);
  };

  const beginDrag = (mode) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging({ mode, grab: mode === "move" ? toTime(e.clientX) - start : 0 });
  };

  // handles ya poora hissa kheenchna (mouse aur touch dono)
  useEffect(() => {
    if (!dragging) return;

    const move = (e) => {
      const t = Math.round(toTime(e.clientX) * 10) / 10;

      if (dragging.mode === "start") {
        const s = clamp(t, Math.max(0, end - MAX_VIDEO_SEC), end - 1);
        onChange({ ...value, start: s });
        seek(s);
      } else if (dragging.mode === "end") {
        const en = clamp(
          t,
          start + 1,
          Math.min(duration, start + MAX_VIDEO_SEC)
        );
        onChange({ ...value, end: en });
        seek(Math.max(start, en - 0.5));
      } else {
        const len = end - start;
        const s = clamp(
          Math.round((t - dragging.grab) * 10) / 10,
          0,
          Math.max(0, duration - len)
        );
        onChange({ ...value, start: s, end: s + len });
        seek(s);
      }
    };
    const up = () => setDragging(null);

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging, value, duration]);

  const pct = (t) => `${(clamp(t, 0, duration) / duration) * 100}%`;

  const handle = (mode, t) => (
    <div
      onPointerDown={beginDrag(mode)}
      className="absolute top-0 h-16 w-6 -ml-3 flex items-center justify-center cursor-ew-resize touch-none z-10"
      style={{ left: pct(t) }}
    >
      <span className="w-2 h-11 rounded-full bg-white shadow-lg" />
    </div>
  );

  const btn =
    "w-10 h-10 rounded-full bg-white/15 text-white text-lg hover:bg-white/25 transition";

  return (
    <div className="w-full max-w-md text-white">
      {/* controls: video ke upar */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPlaying(!playing)}
            className={btn}
            title={playing ? "Pause" : "Play"}
          >
            {playing ? "⏸" : "▶"}
          </button>
          <button
            onClick={() => onChange({ ...value, muted: !muted })}
            className={btn}
            title={muted ? "Unmute video" : "Mute video"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
        <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium">
          ✂️ {mmss(sel)} / {mmss(MAX_VIDEO_SEC)}
        </span>
      </div>

      {/* trimming: video ke upar */}
      {canTrim && (
        <div className="relative mb-4 select-none">
          <div
            ref={stripRef}
            className="relative h-16 rounded-xl overflow-hidden bg-black/40 flex"
          >
            {thumbs.length ? (
              thumbs.map((t, i) => (
                <img
                  key={i}
                  src={t}
                  alt=""
                  draggable={false}
                  className="h-full flex-1 min-w-0 object-cover"
                />
              ))
            ) : (
              <div className="flex-1 bg-white/10 animate-pulse" />
            )}

            {/* bahar ka hissa dhundhla */}
            <div
              className="absolute inset-y-0 left-0 bg-black/65 pointer-events-none"
              style={{ width: pct(start) }}
            />
            <div
              className="absolute inset-y-0 right-0 bg-black/65 pointer-events-none"
              style={{ width: `${(1 - end / duration) * 100}%` }}
            />

            {/* chuna hua hissa: pakad ke slide karo */}
            <div
              onPointerDown={beginDrag("move")}
              className="absolute inset-y-0 border-y-2 border-white cursor-grab active:cursor-grabbing touch-none"
              style={{ left: pct(start), width: `${(sel / duration) * 100}%` }}
            />

            {/* playhead */}
            <div
              className="absolute inset-y-0 w-0.5 bg-white/90 pointer-events-none"
              style={{ left: pct(now) }}
            />
          </div>

          {handle("start", start)}
          {handle("end", end)}
        </div>
      )}

      {/* preview */}
      <div
        className="relative mx-auto rounded-2xl overflow-hidden bg-black shadow-2xl"
        style={{ height: "min(36vh, 380px)", aspectRatio: "9 / 16" }}
      >
        <video
          ref={videoRef}
          src={url}
          muted={muted}
          playsInline
          autoPlay
          className="w-full h-full object-contain"
          onLoadedMetadata={(e) => {
            e.currentTarget.currentTime = start;
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setNow(v.currentTime);
            if (v.currentTime >= end - 0.05 || v.currentTime < start - 0.3) {
              v.currentTime = start;
            }
          }}
        />
      </div>
    </div>
  );
}