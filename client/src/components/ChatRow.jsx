import Avatar from "./Avatar";

const fmtTime = (d) =>
  new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const fmtList = (d) => {
  const date = new Date(d);
  if (date.toDateString() === new Date().toDateString()) return fmtTime(d);
  return date.toLocaleDateString([], { day: "2-digit", month: "short" });
};

export function WithDot({ online, children }) {
  return (
    <div className="relative shrink-0">
      {children}
      {online && (
        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-green-500 border-2 border-surface" />
      )}
    </div>
  );
}

export default function ChatRow({
  person,
  conv,
  setting,
  online,
  typing,
  active,
  meId,
  onClick,
  selectMode,
  picked,
}) {
  const unread = conv?.unread || 0;
  const name = person.isSelf ? `${person.username} (You)` : person.username;

  // group mein "naam: message"
  let prefix = "";
  if (conv) {
    if (conv.last.sender === meId) prefix = "You: ";
    else if (person.isGroup) {
      const who = person.members?.find((m) => m._id === conv.last.sender);
      prefix = who ? `${who.username}: ` : "";
    }
  }

  const preview = conv
    ? `${prefix}${conv.last.text}`
    : person.isSelf
    ? "Message yourself"
    : person.isGroup
    ? "Group chat"
    : person.bio || "Tap to start chatting";

  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 text-left transition hover:bg-soft ${
        active || picked ? "bg-soft" : ""
      }`}
    >
      {selectMode && (
        <span
          className={`w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center text-xs ${
            picked
              ? "bg-primary border-primary text-white"
              : "border-line text-transparent"
          }`}
        >
          ✓
        </span>
      )}

      <WithDot online={online && !person.isSelf && !person.isGroup}>
        {person.isGroup && !person.avatar ? (
          <span className="w-12 h-12 shrink-0 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xl">
            👥
          </span>
        ) : (
          <Avatar name={person.username} src={person.avatar} />
        )}
      </WithDot>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-main truncate">{name}</p>
          {conv && (
            <span
              className={`text-xs shrink-0 ${
                unread > 0 && !setting.muted
                  ? "text-primary font-semibold"
                  : "text-muted"
              }`}
            >
              {fmtList(conv.last.createdAt)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p
            className={`text-sm truncate ${
              typing
                ? "text-green-500 font-medium"
                : unread > 0
                ? "text-main font-medium"
                : "text-muted"
            }`}
          >
            {typing ? "typing..." : preview}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            {setting.muted && <span className="text-xs">🔇</span>}
            {setting.pinned && <span className="text-xs">📌</span>}
            {unread > 0 && (
              <span
                className={`min-w-5 h-5 px-1.5 rounded-full text-white text-xs font-semibold flex items-center justify-center ${
                  setting.muted ? "bg-muted" : "bg-primary"
                }`}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}