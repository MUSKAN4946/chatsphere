import { useEffect, useRef, useState } from "react";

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

export default function CameraModal({ onCapture, onClose, onToast }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState("user");
  const [ready, setReady] = useState(false);
  const [shot, setShot] = useState(null); // { rawUrl }
  const [filterId, setFilterId] = useState("none");
  const [busy, setBusy] = useState(false);

  const filter = FILTERS.find((x) => x.id === filterId) || FILTERS[0];
  const css = cssOf(filter.f);

  useEffect(() => {
    let cancelled = false;
    setReady(false);

    (async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setReady(true);
      } catch {
        onToast("Camera permission is needed");
        onClose();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [facing]);

  useEffect(
    () => () => streamRef.current?.getTracks().forEach((t) => t.stop()),
    []
  );

  // bina filter wali asli photo khinchte hain (filter baad mein lagta hai)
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

  const useShot = async () => {
    if (!shot || busy) return;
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

  const retake = () => {
    if (shot) URL.revokeObjectURL(shot.rawUrl);
    setShot(null);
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
        <p className="font-semibold">Camera</p>
        <button
          onClick={() => setFacing(facing === "user" ? "environment" : "user")}
          disabled={!!shot}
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
        {shot && (
          <img
            src={shot.rawUrl}
            alt="Captured"
            style={{ filter: css }}
            className="max-h-full max-w-full rounded-2xl object-contain"
          />
        )}
        {!ready && !shot && (
          <p className="absolute text-sm text-white/70">Starting camera...</p>
        )}
      </div>

      {/* filters */}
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
              {busy ? "Saving..." : "Use photo"}
            </button>
          </>
        ) : (
          <button
            onClick={capture}
            disabled={!ready}
            className="w-16 h-16 rounded-full border-4 border-white bg-white/20 hover:bg-white/40 active:scale-95 transition disabled:opacity-40"
            title="Take photo"
          />
        )}
      </div>
    </div>
  );
}