import Picker from "emoji-picker-react";

export default function EmojiPicker({ onPick, className = "" }) {
  const stop = (e) => e.stopPropagation();

  return (
    <div
      className={`z-50 w-[320px] max-w-[92vw] rounded-2xl shadow-2xl overflow-hidden ${className}`}
      onClick={stop}
      onPointerDown={stop}
    >
      <Picker
        onEmojiClick={(d) => onPick(d.emoji)}
        width="100%"
        height={380}
        theme="auto"
        emojiStyle="google"
        lazyLoadEmojis
        searchPlaceHolder="Search emoji"
        previewConfig={{ showPreview: false }}
      />
    </div>
  );
}