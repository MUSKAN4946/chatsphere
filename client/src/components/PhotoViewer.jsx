import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function PhotoViewer({ src, name, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[95] bg-black/95 flex flex-col"
      onClick={onClose}
    >
      <div className="shrink-0 flex items-center gap-3 px-4 py-4 text-white">
        <button
          onClick={onClose}
          className="rounded-full w-10 h-10 bg-white/15 hover:bg-white/25 transition"
          title="Close"
        >
          ✕
        </button>
        <p className="font-semibold truncate">{name}</p>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-4">
        <img
          src={src}
          alt={name}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
        />
      </div>
    </div>,
    document.body
  );
}