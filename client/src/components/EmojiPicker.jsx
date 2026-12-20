import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Picker from "emoji-picker-react";

const NARROW = "(max-width: 639px)";

// float = true: desktop par bhi screen ke beech mein khulega (kat nahi sakta)
export default function EmojiPicker({ onPick, className = "", float = false }) {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia(NARROW).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const h = (e) => setNarrow(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  const stop = (e) => e.stopPropagation();

  const dark =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-mode") === "dark";

  const height = Math.max(
    260,
    Math.min(380, (typeof window !== "undefined" ? window.innerHeight : 600) - 170)
  );

  const picker = (
    <Picker
      onEmojiClick={(d) => onPick(d.emoji)}
      width="100%"
      height={height}
      theme={dark ? "dark" : "light"}
      emojiStyle="google"
      lazyLoadEmojis
      searchPlaceHolder="Search emoji"
      previewConfig={{ showPreview: false }}
    />
  );

  if (narrow || float) {
    const pos = narrow
      ? "bottom-20 left-1/2 -translate-x-1/2"
      : "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2";
    return createPortal(
      <div
        className={`fixed ${pos} z-[97] w-[92vw] max-w-[340px] rounded-2xl shadow-2xl overflow-hidden`}
        onClick={stop}
        onPointerDown={stop}
      >
        {picker}
      </div>,
      document.body
    );
  }

  return (
    <div
      className={`z-50 w-[320px] max-w-[92vw] rounded-2xl shadow-2xl overflow-hidden ${className}`}
      onClick={stop}
      onPointerDown={stop}
    >
      {picker}
    </div>
  );
}