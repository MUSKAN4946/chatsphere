import { useState } from "react";
import api from "../api";

/* ---------- sticker ---------- */
export function StickerBubble({ att }) {
  return (
    <img
      src={att.url}
      alt="Sticker"
      draggable={false}
      className="w-36 h-36 object-contain mb-1"
    />
  );
}

/* ---------- contact card ---------- */
export function ContactCard({ att, mine }) {
  const c = att.contact || {};

  const open = () =>
    window.dispatchEvent(
      new CustomEvent("chat:open-user", {
        detail: { id: c.id, username: c.username },
      })
    );

  return (
    <div
      className={`rounded-xl mb-1 min-w-[220px] pr-6 ${
        mine ? "bg-white/15" : "bg-soft"
      }`}
    >
      <div className="flex items-center gap-3 px-3 py-3">
        <span
          className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center font-bold uppercase ${
            mine ? "bg-white/25" : "bg-primary text-white"
          }`}
        >
          {c.username?.[0] || "?"}
        </span>
        <span className="min-w-0">
          <span className="block font-semibold truncate">{c.username}</span>
          <span className="block text-xs opacity-70">ChatSphere contact</span>
        </span>
      </div>
      <button
        onClick={open}
        className={`w-full border-t py-2 text-sm font-semibold transition ${
          mine
            ? "border-white/20 hover:bg-white/10"
            : "border-line text-primary hover:bg-line/40"
        }`}
      >
        Message
      </button>
    </div>
  );
}

/* ---------- poll ---------- */
export function PollBubble({ m, mine }) {
  const p = m.attachment.poll;
  const counts = p.counts || p.options.map(() => 0);
  const mineVotes = p.mine || [];
  const voters = p.voters || 0;
  const [busy, setBusy] = useState(false);

  const vote = async (i) => {
    if (busy) return;
    setBusy(true);
    try {
      // naya data socket ("message:updated") se aa jata hai
      await api.put(`/api/messages/${m._id}/vote`, { option: i });
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-1 min-w-[250px] max-w-[300px] pr-6">
      <p className="font-semibold break-words">📊 {p.question}</p>
      <p className="text-xs opacity-70 mb-2">
        {p.multi ? "Select one or more" : "Select one"}
      </p>

      <div className="space-y-2">
        {p.options.map((opt, i) => {
          const picked = mineVotes.includes(i);
          const pct = voters ? Math.round((counts[i] / voters) * 100) : 0;
          return (
            <button
              key={i}
              onClick={() => vote(i)}
              className={`relative w-full overflow-hidden rounded-xl px-3 py-2 text-left transition ${
                mine ? "bg-white/15 hover:bg-white/25" : "bg-soft hover:opacity-80"
              }`}
            >
              <span
                className={`absolute inset-y-0 left-0 transition-all ${
                  mine ? "bg-white/25" : "bg-primary/20"
                }`}
                style={{ width: `${pct}%` }}
              />
              <span className="relative flex items-center gap-2">
                <span
                  className={`shrink-0 w-5 h-5 flex items-center justify-center border-2 text-[11px] ${
                    p.multi ? "rounded-md" : "rounded-full"
                  } ${
                    picked
                      ? mine
                        ? "bg-white text-primary border-white"
                        : "bg-primary text-white border-primary"
                      : mine
                      ? "border-white/70"
                      : "border-muted"
                  }`}
                >
                  {picked ? "✓" : ""}
                </span>
                <span className="flex-1 min-w-0 break-words text-sm">{opt}</span>
                <span className="text-xs opacity-80">{counts[i]}</span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] opacity-70 mt-2">
        {voters} {voters === 1 ? "vote" : "votes"}
      </p>
    </div>
  );
}