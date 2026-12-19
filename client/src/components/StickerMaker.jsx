import { useEffect, useRef, useState } from "react";

const S = 512;

export default function StickerMaker({ onClose, onDone, onToast }) {
  const fileRef = useRef(null);
  const canvasRef = useRef(null);
  const [img, setImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(0);

  const pick = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return onToast("Please choose a photo");
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => {
      setImg(i);
      setZoom(1);
      setOx(0);
      setOy(0);
    };
    i.onerror = () => onToast("Could not read this photo");
    i.src = url;
  };

  // canvas par sticker banao
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !img) return;
    c.width = S;
    c.height = S;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, S, S);

    const r = 72;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(S, 0, S, S, r);
    ctx.arcTo(S, S, 0, S, r);
    ctx.arcTo(0, S, 0, 0, r);
    ctx.arcTo(0, 0, S, 0, r);
    ctx.closePath();
    ctx.clip();

    const base = Math.max(S / img.width, S / img.height);
    const sc = base * zoom;
    const w = img.width * sc;
    const h = img.height * sc;
    const x = (S - w) / 2 + (ox * (w - S)) / 2;
    const y = (S - h) / 2 + (oy * (h - S)) / 2;
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }, [img, zoom, ox, oy]);

  const create = () => {
    canvasRef.current?.toBlob((b) => {
      if (!b) return onToast("Could not make sticker");
      onDone(new File([b], "sticker.png", { type: "image/png" }));
    }, "image/png");
  };

  const slider = (label, value, set, min, max, step) => (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        className="w-full h-1.5 mt-1 cursor-pointer"
        style={{ accentColor: "var(--primary)" }}
      />
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-[78] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface text-main shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between bg-gradient-to-r from-primary to-accent text-white px-5 py-4">
          <h3 className="text-lg font-bold">✨ New sticker</h3>
          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 hover:bg-white/20 transition"
          >
            ✕
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            pick(f);
          }}
        />

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {img ? (
            <>
              <div
                className="mx-auto w-56 h-56 rounded-2xl"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg, var(--line) 25%, transparent 25%), linear-gradient(-45deg, var(--line) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--line) 75%), linear-gradient(-45deg, transparent 75%, var(--line) 75%)",
                  backgroundSize: "16px 16px",
                  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
                }}
              >
                <canvas ref={canvasRef} className="w-56 h-56" />
              </div>

              {slider("Zoom", zoom, setZoom, 1, 3, 0.05)}
              {slider("Left / Right", ox, setOx, -1, 1, 0.05)}
              {slider("Up / Down", oy, setOy, -1, 1, 0.05)}

              <button
                onClick={() => fileRef.current?.click()}
                className="text-sm text-primary font-medium hover:underline"
              >
                Choose a different photo
              </button>
            </>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-primary/50 py-14 text-primary hover:bg-primary/10 transition"
            >
              <span className="text-5xl">🖼️</span>
              <span className="font-semibold">Choose a photo</span>
              <span className="text-xs text-muted">
                It becomes a round-cornered sticker
              </span>
            </button>
          )}
        </div>

        <div className="shrink-0 p-4 border-t border-line">
          <button
            onClick={create}
            disabled={!img}
            className="w-full rounded-xl bg-primary text-white font-semibold py-3 hover:opacity-90 transition disabled:opacity-50"
          >
            Send sticker
          </button>
        </div>
      </div>
    </div>
  );
}