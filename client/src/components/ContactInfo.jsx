import Avatar from "./Avatar";

function Action({ icon, label, onClick, danger, right }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft transition ${
        danger ? "text-red-500" : "text-main"
      }`}
    >
      <span className="w-6 text-center text-lg">{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      {right}
    </button>
  );
}

export default function ContactInfo({
  person,
  status,
  muted,
  onClose,
  onMute,
  onStarred,
  onBlock,
  onClear,
  onDelete,
}) {
  const joined = person.createdAt
    ? new Date(person.createdAt).toLocaleDateString([], {
        month: "long",
        year: "numeric",
      })
    : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm h-full sm:h-auto sm:max-h-[92vh] flex flex-col bg-app sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 bg-gradient-to-br from-primary to-accent text-white px-6 pt-5 pb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold">Contact info</h3>
            <button
              onClick={onClose}
              className="rounded-full w-9 h-9 hover:bg-white/20 transition"
            >
              ✕
            </button>
          </div>

          <div className="flex flex-col items-center text-center">
            <Avatar
              name={person.username}
              src={person.avatar}
              glass
              size="w-28 h-28 text-5xl"
              zoom
            />
            <p className="mt-3 text-2xl font-bold">{person.username}</p>
            <p className="text-sm text-white/80">{status.text}</p>
            {person.avatar && (
              <p className="text-xs text-white/70 mt-1">Tap the photo to view</p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              About
            </p>
            <p className="text-main">{person.bio || "No bio yet"}</p>
            {joined && (
              <p className="text-xs text-muted mt-3">Joined {joined}</p>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface overflow-hidden divide-y divide-line">
            <Action icon="⭐" label="Starred messages" onClick={onStarred} />
            <Action
              icon={muted ? "🔔" : "🔇"}
              label={muted ? "Unmute notifications" : "Mute notifications"}
              onClick={onMute}
            />
          </div>

          <div className="rounded-2xl border border-line bg-surface overflow-hidden divide-y divide-line">
            <Action icon="🚫" label="Block" danger onClick={onBlock} />
            <Action icon="🧹" label="Clear chat" danger onClick={onClear} />
            <Action icon="🗑️" label="Delete chat" danger onClick={onDelete} />
          </div>
        </div>
      </div>
    </div>
  );
}