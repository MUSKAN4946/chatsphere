import { useEffect, useRef, useState } from "react";

const MAX_VIDEO_SEC = 60;

const FILTERS = [
  { id: "none", name: "Normal", f: {} },
  { id: "vivid", name: "Vivid", f: { saturate: 1.5, contrast: 1.1 } },
  { id: "warm", name: "Warm", f: { sepia: 0.25, saturate: 1.3, brightness: 1.05 } },
  { id: "cool", name: "Cool", f: { hue: -18, saturate: 1.1, brightness: 1.05 } },
  { id: "mono", name: "B&W", f: { grayscale: 1, contrast: 1.1 } },
  { id: "noir", name: "Noir", f: { grayscale: 1, contrast: 1.5, brightness: 0.9 } },
  { id: "vintage", name: "Vintage", f: { sepia: 0.6, contrast: 0.9, brightness: 1.05, saturate: 0.9 } },
  { id: "fade", name: "Fade", f: { contrast: 0.85, brightness: 1.1, saturate: 0.8 } },
  { id: "drama", name: "Drama", f: { contrast: 1.4, saturate: 1.2, brightness: 0.95 } },
  { id: "glow", name: "Glow", f: { brightness: 1.15, contrast: 0.95, saturate: 1.2 } },
];

const cssOf = (f) => {
  const parts = Object.entries(f).map(([k, v]) =>
    k === "hue" ? `hue-rotate(${v}deg)` : `${k}(${v})`
  );
  return parts.length ? parts.join(" ") : "none";
};

// jin browsers mein canvas filter nahi hota unke liye simple fallback
function applyPixels(ctx, w, h, f) {
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  const b = f.brightness ?? 1;
  const c = f.contrast ?? 1;
  const s = f.saturate ?? 1;
  const g = f.grayscale ?? 0;
  const se = f.sepia ?? 0;
  const clamp = (v) => Math.max(0, Math.min(255, v));

  for (let i = 0; i < p.length; i += 4) {
    let r = p[i] * b;
    let gr = p[i + 1] * b;
    let bl = p[i + 2] * b;

    r = (r - 128) * c + 128;
    gr = (gr - 128) * c + 128;
    bl = (bl - 128) * c + 128;

    let lum = 0.2126 * r + 0.7152 * gr + 0.0722 * bl;
    r = lum + (r - lum) * s;
    gr = lum + (gr - lum) * s;
    bl = lum + (bl - lum) * s;

    lum = 0.2126 * r + 0.7152 * gr + 0.0722 * bl;
    r += (lum - r) * g;
    gr += (lum - gr) * g;
    bl += (lum - bl) * g;

    const sr = 0.393 * r + 0.769 * gr + 0.189 * bl;
    const sg = 0.349 * r + 0.686 * gr + 0.168 * bl;
    const sb = 0.272 * r + 0.534 * gr + 0.131 * bl;
    r += (sr - r) * se;
    gr += (sg - gr) * se;
    bl += (sb - bl) * se;

    p[i] = clamp(r);
    p[i + 1] = clamp(gr);
    p[i + 2] = clamp(bl);
  }
  ctx.putImageData(d, 0, 0);
}

const loadImg = (url) =>
  new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = url;
  });

// raw photo par filter pakka karke file banata hai
async function bake(rawUrl, filter) {
  const img = await loadImg(rawUrl);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  const css = cssOf(filter.f);

  if (css !== "none" && "filter" in ctx) {
    ctx.filter = css;
    ctx.drawImage(img, 0, 0);
  } else {
    ctx.drawImage(img, 0, 0);
    if (css !== "none") applyPixels(ctx, c.width, c.height, filter.f);
  }

  return new Promise((resolve, reject) =>
    c.toBlob(
      (b) =>
        b
          ? resolve(
              new File([b], `photo-${Date.now()}.jpg`, { type: "image/jpeg" })
            )
          : reject(new Error("Could not save photo")),
      "image/jpeg",
      0.9
    )
  );
}

const mmss = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function CameraModal({ onCapture, onClose, onToast }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startedAt = useRef(0);

  const [mode, setMode] = useState("photo"); // photo | video
  const [facing, setFacing] = useState("user");
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null); // photo: { rawUrl } | video: { video, url, file }
  const [filterId, setFilterId] = useState("none");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);

  const filter = FILTERS.find((x) => x.id === filterId) || FILTERS[0];
  const css = mode === "photo" ? cssOf(filter.f) : "none";

  // camera chalu (video mode mein mic bhi)
  useEffect(() => {
    let cancelled = false;
    setReady(false);

    (async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: mode === "video",
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setReady(true);
      } catch {
        onToast(
          mode === "video"
            ? "Camera and microphone permission is needed"
            : "Camera permission is needed"
        );
        onClose();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [facing, mode]);

  useEffect(
    () => () => {
      clearInterval(timerRef.current);
      if (recRef.current && recRef.current.state !== "inactive") {
        recRef.current.onstop = null;
        recRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  // ---------- photo ----------
  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext("2d");
    if (facing === "user") {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    c.toBlob(
      (blob) => blob && setShot({ rawUrl: URL.createObjectURL(blob) }),
      "image/jpeg",
      0.92
    );
  };

  // ---------- video ----------
  const stopRecording = () => {
    clearInterval(timerRef.current);
    setRecording(false);
    if (recRef.current && recRef.current.state !== "inactive") {
      recRef.current.stop();
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      return onToast("Video recording is not supported in this browser");
    }
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

    chunksRef.current = [];
    r.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    r.onstop = () => {
      const type = (r.mimeType || mimeType || "video/webm").split(";")[0];
      const ext = type.includes("mp4") ? "mp4" : "webm";
      const file = new File(chunksRef.current, `video-${Date.now()}.${ext}`, {
        type,
      });
      setShot({ video: true, url: URL.createObjectURL(file), file });
    };

    recRef.current = r;
    startedAt.current = Date.now();
    r.start();
    setRecording(true);
    setSecs(0);
    timerRef.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setSecs(s);
      if (s >= MAX_VIDEO_SEC) stopRecording();
    }, 250);
  };

  const retake = () => {
    if (shot?.rawUrl) URL.revokeObjectURL(shot.rawUrl);
    if (shot?.url) URL.revokeObjectURL(shot.url);
    setShot(null);
    setSecs(0);
  };

  const useShot = async () => {
    if (!shot || busy) return;
    if (shot.video) {
      onCapture(shot.file);
      return onClose();
    }
    setBusy(true);
    try {
      const file = await bake(shot.rawUrl, filter);
      onCapture(file);
      onClose();
    } catch {
      onToast("Could not save photo");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[78] bg-black flex flex-col text-white">
      <div className="shrink-0 flex items-center justify-between px-4 py-4">
        <button
          onClick={onClose}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition"
          title="Close"
        >
          ✕
        </button>
        <p className="font-semibold">
          {recording ? (
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
              {mmss(secs)}
            </span>
          ) : (
            "Camera"
          )}
        </p>
        <button
          onClick={() => setFacing(facing === "user" ? "environment" : "user")}
          disabled={!!shot || recording}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition disabled:opacity-40"
          title="Switch camera"
        >
          🔄
        </button>
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center p-3">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ filter: css }}
          className={`max-h-full max-w-full rounded-2xl ${
            shot ? "hidden" : ""
          } ${facing === "user" ? "-scale-x-100" : ""}`}
        />
        {shot && !shot.video && (
          <img
            src={shot.rawUrl}
            alt="Captured"
            style={{ filter: css }}
            className="max-h-full max-w-full rounded-2xl object-contain"
          />
        )}
        {shot?.video && (
          <video
            src={shot.url}
            controls
            autoPlay
            loop
            playsInline
            className="max-h-full max-w-full rounded-2xl"
          />
        )}
        {!ready && !shot && (
          <p className="absolute text-sm text-white/70">Starting camera...</p>
        )}
      </div>

      {/* filters (sirf photo mein) */}
      {mode === "photo" && !shot?.video && (
        <div className="shrink-0 flex gap-2 overflow-x-auto px-4 pb-3">
          {FILTERS.map((x) => (
            <button
              key={x.id}
              onClick={() => setFilterId(x.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                filterId === x.id
                  ? "bg-white text-slate-900"
                  : "bg-white/15 hover:bg-white/25"
              }`}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {/* Photo | Video */}
      {!shot && !recording && (
        <div className="shrink-0 flex justify-center pb-3">
          <div className="flex rounded-full bg-white/15 p-1">
            {[
              ["photo", "📷 Photo"],
              ["video", "🎥 Video"],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setMode(key)}
                className={`rounded-full px-5 py-1.5 text-sm font-medium transition ${
                  mode === key ? "bg-white text-slate-900" : "text-white/80"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="shrink-0 flex items-center justify-center gap-6 pb-6 pt-2">
        {shot ? (
          <>
            <button
              onClick={retake}
              className="rounded-full bg-white/15 hover:bg-white/25 px-6 py-3 text-sm font-medium transition"
            >
              Retake
            </button>
            <button
              onClick={useShot}
              disabled={busy}
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold hover:opacity-90 transition disabled:opacity-60"
            >
              {busy ? "Saving..." : shot.video ? "Use video" : "Use photo"}
            </button>
          </>
        ) : mode === "photo" ? (
          <button
            onClick={capture}
            disabled={!ready}
            className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 active:scale-95 transition disabled:opacity-40"
            title="Take photo"
          />
        ) : recording ? (
          <button
            onClick={stopRecording}
            className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center active:scale-95 transition"
            title="Stop"
          >
            <span className="w-6 h-6 rounded-md bg-red-500" />
          </button>
        ) : (
          <button
            onClick={startRecording}
            disabled={!ready}
            className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center active:scale-95 transition disabled:opacity-40"
            title="Start recording"
          >
            <span className="w-10 h-10 rounded-full bg-red-500" />
          </button>
        )}
      </div>
    </div>
  );
}