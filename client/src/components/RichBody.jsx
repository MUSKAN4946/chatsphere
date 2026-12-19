import MessageBody from "./MessageBody";

const fire = (type, id, extra = {}) =>
  window.dispatchEvent(
    new CustomEvent("msg:action", { detail: { type, id, ...extra } })
  );

export default function RichBody({ m, mine }) {
  const rx = m.reactions || [];
  const pinned =
    m.pinnedUntil && new Date(m.pinnedUntil).getTime() > Date.now();

  return (
    <>
      {m.forwarded && (
        <p className="text-[11px] italic opacity-70 mb-1">↪ Forwarded</p>
      )}
      {pinned && <p className="text-[11px] opacity-70 mb-1">📌 Pinned</p>}

      <MessageBody m={m} mine={mine} />

      {rx.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {rx.map((r) => (
            <button
              key={r.emoji}
              onClick={() => fire("react", m._id, { emoji: r.emoji })}
              title={r.mine ? "Tap to remove your reaction" : "React"}
              className={`rounded-full px-2 py-0.5 text-xs border transition hover:scale-105 ${
                mine
                  ? "bg-white/20 border-white/30"
                  : "bg-soft border-line text-main"
              } ${r.mine ? "ring-1 ring-primary" : ""}`}
            >
              {r.emoji}
              {r.count > 1 ? ` ${r.count}` : ""}
            </button>
          ))}
        </div>
      )}
    </>
  );
}