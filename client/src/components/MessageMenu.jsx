import { useState } from "react";
import EmojiPicker from "./EmojiPicker";

const QUICK = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const fire = (type, id, extra = {}) =>
  window.dispatchEvent(
    new CustomEvent("msg:action", { detail: { type, id, ...extra } })
  );

function Item({ icon, label, onClick, danger }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition ${
        danger ? "text-red-500" : ""
      }`}
    >
      <span className="w-5 text-center">{icon}</span>
      {label}
    </button>
  );
}

export default function MessageMenu({
  m,
  mine,
  isSelf,
  canEdit,
  up,
  onClose,
  onInfo,
  onReply,
  onCopy,
  onStar,
  onEdit,
  onDelete,
}) {
  const [more, setMore] = useState(false);

  const att = m.attachment;
  const canSave = !!att?.url && !att.once && !att.local;
  const canForward = !att?.once && !m.deletedForEveryone;
  const pinned =
    m.pinnedUntil && new Date(m.pinnedUntil).getTime() > Date.now();
  const myEmoji = (m.reactions || []).find((r) => r.mine)?.emoji;

  const react = (e) => {
    onClose();
    fire("react", m._id, { emoji: e });
  };
  const act = (type) => () => {
    onClose();
    fire(type, m._id);
  };

  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />

      <div
        className={`absolute z-20 w-64 max-w-[80vw] ${
          mine ? "right-0" : "left-0"
        } ${up ? "bottom-full mb-1" : "top-full mt-1"}`}
      >
        {/* reactions bar */}
        <div className="relative flex items-center justify-between rounded-full bg-surface text-main border border-line shadow-xl px-2 py-1.5 mb-1.5">
          {QUICK.map((e) => (
            <button
              key={e}
              onClick={() => react(e)}
              className={`w-9 h-9 rounded-full text-xl transition hover:scale-125 ${
                myEmoji === e ? "bg-primary/20" : ""
              }`}
            >
              {e}
            </button>
          ))}
          <button
            onClick={() => setMore(!more)}
            className="w-9 h-9 rounded-full text-xl text-muted hover:bg-soft transition"
            title="More emojis"
          >
            +
          </button>

          {more && (
            <EmojiPicker
              className="absolute top-full right-0 mt-2"
              onPick={react}
            />
          )}
        </div>

        {/* menu */}
        <div className="rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm max-h-[55vh] overflow-y-auto">
          {mine && !isSelf && (
            <Item icon="ℹ️" label="Message info" onClick={onInfo} />
          )}
          <Item icon="↩️" label="Reply" onClick={onReply} />
          {m.text && <Item icon="📋" label="Copy" onClick={onCopy} />}
          {canForward && (
            <Item icon="↪️" label="Forward" onClick={act("forward")} />
          )}
          <Item
            icon="📌"
            label={pinned ? "Unpin" : "Pin"}
            onClick={act(pinned ? "unpin" : "pin")}
          />
          <Item
            icon={m.starred ? "☆" : "⭐"}
            label={m.starred ? "Unstar" : "Star"}
            onClick={onStar}
          />
          <Item icon="☑️" label="Select" onClick={act("select")} />
          {canSave && <Item icon="⬇️" label="Save as" onClick={act("save")} />}
          <Item icon="📤" label="Share" onClick={act("share")} />
          {canEdit && <Item icon="✏️" label="Edit" onClick={onEdit} />}
          <div className="my-1 border-t border-line" />
          <Item icon="🗑️" label="Delete" danger onClick={onDelete} />
        </div>
      </div>
    </>
  );
}