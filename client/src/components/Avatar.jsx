import { useState } from "react";
import PhotoViewer from "./PhotoViewer";

export default function Avatar({
  name,
  src,
  size = "w-12 h-12",
  glass = false,
  zoom = false,
}) {
  const [open, setOpen] = useState(false);

  const body = src ? (
    <img
      src={src}
      alt=""
      className={`${size} shrink-0 rounded-full object-cover`}
    />
  ) : (
    <div
      className={`${size} shrink-0 rounded-full ${
        glass ? "bg-white/25" : "bg-gradient-to-br from-primary to-accent"
      } text-white font-semibold flex items-center justify-center uppercase`}
    >
      {name?.[0]}
    </div>
  );

  if (!zoom || !src) return body;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="block shrink-0 rounded-full cursor-zoom-in"
        title="View photo"
      >
        {body}
      </button>
      {open && (
        <PhotoViewer src={src} name={name} onClose={() => setOpen(false)} />
      )}
    </>
  );
}