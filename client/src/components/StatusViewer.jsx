import { useEffect, useRef, useState } from "react";
import api from "../api";
import Avatar from "./Avatar";
import EmojiPicker from "./EmojiPicker";
import { bgOf, darkOf, fontOf } from "./StatusCreator";

const IMG_MS = 5000;
const QUICK = ["😍", "😂", "😮"];
const DX = [-16, -6, 5, 15, -2, 10, -12];

const when = (d) => {
  const date = new Date(d);
  const now = new Date();
  const t = date
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    .toLowerCase();
  return date.toDateString() === now.toDateString()
    ? `Today, ${t}`
    : `Yesterday, ${t}`;
};

// emoji upar ki taraf udte hain (animation)
function FloatBurst({ emoji, count = 6, rise = 56 }) {
  return (
    <span className="pointer-events-none absolute inset-0">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="absolute left-1/2 top-1/2 text-base leading-none"
          style={{
            "--dx": `${DX[i % DX.length]}px`,
            "--rise": `-${rise}px`,
            animation: `sv-rise 1.6s ease-out ${i * 0.14}s 2 both`,
          }}
        >
          {emoji}
        </span>
      ))}
    </span>
  );
}

export default function StatusViewer({
  groups,
  startGroup,
  onClose,
  onViewed,
  onDelete,
  onHide,
  onReacted,
  onToast,
}) {
  const [gi, setGi] = useState(startGroup);
  const [si, setSi] = useState(0);
  const [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [soundOff, setSoundOff] = useState(false);
  const [menu, setMenu] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [reply, setReply] = useState("");
  const [emoji, setEmoji] = useState(false);
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [burst, setBurst] = useState(null);

  const sent = useRef(new Set());
  const videoRef = useRef(null);
  const downAt = useRef(0);
  const advanced = useRef(null);

  const group = groups[gi];
  const status = group?.statuses[si];
  const isVideo = status?.type === "video";
  const tStart = Number(status?.trimStart) || 0;
  const tEnd = Number(status?.trimEnd) || 0;
  const trimmed = isVideo && tEnd > tStart;
  const myReaction = status?.myReaction || "";
  const paused =
    held || userPaused || showViewers || menu || emoji || focused;

  const next = () => {
    if (si < group.statuses.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) {
      setGi(gi + 1);
      setSi(0);
    } else onClose();
  };

  const prev = () => {
    if (si > 0) setSi(si - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setSi(groups[gi - 1].statuses.length - 1);
    }
  };

  // video ek baar hi aage badhe
  const advanceOnce = () => {
    if (!status || advanced.current === status._id) return;
    advanced.current = status._id;
    next();
  };

  useEffect(() => {
    setProgress(0);
    setReply("");
    setEmoji(false);
    setBurst(null);
    advanced.current = null;
  }, [gi, si]);

  // text / photo: timer (pause par ruk jata hai)
  useEffect(() => {
    if (!status || paused || isVideo) return;
    const id = setInterval(
      () => setProgress((p) => Math.min(1, p + 100 / IMG_MS)),
      100
    );
    return () => clearInterval(id);
  }, [gi, si, paused, status?._id]);

  useEffect(() => {
    if (progress >= 1 && status && !isVideo) next();
  }, [progress]);

  // video play / pause
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause();
    else v.play().catch(() => {});
  }, [paused, gi, si]);

  // viewed mark
  useEffect(() => {
    if (!status || group.mine || status.viewed || sent.current.has(status._id)) {
      return;
    }
    sent.current.add(status._id);
    api
      .post(`/api/status/${status._id}/view`)
      .then(() => onViewed(status._id))
      .catch(() => {});
  }, [gi, si]);

  // burst apne aap hat jaye
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), 2600);
    return () => clearTimeout(t);
  }, [burst]);

  // keyboard
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") return onClose();
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === " ") {
        e.preventDefault();
        setUserPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!group || !status) return null;

  const viewers = status.viewers || [];
  const font = fontOf(status.font);

  // viewers sheet: pehle reaction wale, phir baaki (naye upar)
  const sortedViewers = [...viewers].sort((a, b) => {
    if (!!a.reaction !== !!b.reaction) return a.reaction ? -1 : 1;
    return (
      new Date(b.reactedAt || b.at).getTime() -
      new Date(a.reactedAt || a.at).getTime()
    );
  });
  const reactionCounts = viewers.reduce((acc, v) => {
    if (v.reaction) acc[v.reaction] = (acc[v.reaction] || 0) + 1;
    return acc;
  }, {});

  const remove = () => {
    setMenu(false);
    if (!window.confirm("Delete this status?")) return;
    const wasLast = group.statuses.length === 1;
    onDelete(status._id);
    if (wasLast) onClose();
    else if (si > 0) setSi(si - 1);
  };

  const hide = () => {
    setMenu(false);
    onHide(group.user._id);
    onClose();
  };

  const sendReply = async (value) => {
    const body = String(value || "").trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api.post(`/api/status/${status._id}/reply`, { text: body });
      onToast("Reply sent ✅");
      setReply("");
      setEmoji(false);
    } catch (err) {
      onToast(err.response?.data?.message || "Could not send reply");
    } finally {
      setSending(false);
    }
  };

  // reaction: same emoji dobara dabao toh hat jata hai
  const react = async (e) => {
    const removing = myReaction === e;
    const before = myReaction;
    onReacted(status._id, removing ? "" : e);
    if (!removing) setBurst({ id: Date.now(), emoji: e });

    try {
      if (removing) await api.delete(`/api/status/${status._id}/react`);
      else await api.put(`/api/status/${status._id}/react`, { emoji: e });
    } catch (err) {
      onReacted(status._id, before);
      onToast(err.response?.data?.message || "Could not react");
    }
  };

  // lamba dabake pause: chhoda toh tap jaisa navigate na ho
  const zoneDown = () => {
    downAt.current = Date.now();
    setHeld(true);
  };
  const zoneUp = () => setHeld(false);
  const zoneClick = (fn) => () => {
    if (Date.now() - downAt.current < 250) fn();
  };

  const arrowCls =
    "flex items-center justify-center rounded-full bg-black/35 hover:bg-black/55 text-white text-2xl leading-none transition";

  return (
    <div className="fixed inset-0 z-[80] bg-black/95 flex items-center justify-center">
      <style>{`
        @keyframes sv-rise {
          0% { transform: translate(-50%, -50%) scale(.5); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--rise))) scale(1.15); opacity: 0; }
        }
        @keyframes sv-pop {
          0% { transform: scale(1); }
          40% { transform: scale(1.45); }
          100% { transform: scale(1); }
        }
      `}</style>

      {/* side arrows (desktop) */}
      <button
        onClick={prev}
        className={`${arrowCls} hidden sm:flex absolute left-6 top-1/2 -translate-y-1/2 z-[90] w-11 h-11`}
        title="Previous"
      >
        ‹
      </button>
      <button
        onClick={next}
        className={`${arrowCls} hidden sm:flex absolute right-6 top-1/2 -translate-y-1/2 z-[90] w-11 h-11`}
        title="Next"
      >
        ›
      </button>

      <div
        className="relative w-full h-full sm:h-[94vh] sm:max-w-md sm:rounded-3xl overflow-hidden flex flex-col text-white select-none"
        style={{
          background: status.type === "text" ? bgOf(status.bg) : "#000",
          touchAction: "manipulation",
        }}
      >
        {/* arrows (mobile) */}
        <button
          onClick={prev}
          className={`${arrowCls} sm:hidden absolute left-2 top-1/2 -translate-y-1/2 z-30 w-9 h-9`}
          title="Previous"
        >
          ‹
        </button>
        <button
          onClick={next}
          className={`${arrowCls} sm:hidden absolute right-2 top-1/2 -translate-y-1/2 z-30 w-9 h-9`}
          title="Next"
        >
          ›
        </button>

        {/* progress bars */}
        <div className="absolute top-0 inset-x-0 z-30 flex gap-1 px-3 pt-3">
          {group.statuses.map((s, i) => (
            <div
              key={s._id}
              className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
            >
              <div
                className="h-full bg-white"
                style={{
                  width:
                    i < si
                      ? "100%"
                      : i === si
                      ? `${Math.min(1, progress) * 100}%`
                      : "0%",
                  transition: i === si ? "width 100ms linear" : "none",
                }}
              />
            </div>
          ))}
        </div>

        {/* header */}
        <div className="absolute top-5 inset-x-0 z-30 flex items-center gap-2 px-4 pt-3">
          <Avatar
            name={group.user.username}
            src={group.user.avatar}
            size="w-10 h-10"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold truncate drop-shadow">
              {group.mine ? "My status" : group.user.username}
            </p>
            <p className="text-xs text-white/80 drop-shadow">
              {when(status.createdAt)}
            </p>
          </div>

          <button
            onClick={() => setUserPaused(!userPaused)}
            className="rounded-full w-9 h-9 bg-black/30 hover:bg-black/50 transition"
            title={userPaused ? "Play" : "Pause"}
          >
            {userPaused ? "▶" : "⏸"}
          </button>

          {isVideo && !status.muted && (
            <button
              onClick={() => setSoundOff(!soundOff)}
              className="rounded-full w-9 h-9 bg-black/30 hover:bg-black/50 transition"
              title={soundOff ? "Unmute" : "Mute"}
            >
              {soundOff ? "🔇" : "🔊"}
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setMenu(!menu)}
              className="rounded-full w-9 h-9 bg-black/30 hover:bg-black/50 transition text-lg leading-none"
              title="Menu"
            >
              ⋮
            </button>
            {menu && (
              <div className="absolute right-0 top-full mt-1 w-44 rounded-xl bg-surface text-main border border-line shadow-xl py-1 text-sm">
                {group.mine ? (
                  <button
                    onClick={remove}
                    className="w-full flex items-center gap-3 px-4 py-2 text-left text-red-500 hover:bg-soft transition"
                  >
                    🗑️ Delete status
                  </button>
                ) : (
                  <button
                    onClick={hide}
                    className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-soft transition"
                  >
                    🙈 Hide status
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            className="rounded-full w-9 h-9 bg-black/30 hover:bg-black/50 transition"
            title="Close"
          >
            ✕
          </button>
        </div>

        {menu && (
          <div
            className="absolute inset-0 z-20"
            onClick={() => setMenu(false)}
          />
        )}

        {/* content */}
        <div className="flex-1 flex items-center justify-center">
          {status.type === "text" ? (
            <p
              className="px-8 text-center text-4xl whitespace-pre-wrap break-words"
              style={{
                fontFamily: font.css,
                fontWeight: font.weight,
                color: darkOf(status.bg) ? "#111827" : "#ffffff",
              }}
            >
              {status.text}
            </p>
          ) : status.type === "image" ? (
            <img
              src={status.image}
              alt="Status"
              className="max-h-full max-w-full object-contain"
              draggable={false}
            />
          ) : (
            <video
              key={status._id}
              ref={videoRef}
              src={status.video}
              autoPlay
              playsInline
              muted={soundOff || !!status.muted}
              className={
                status.fit === "cover"
                  ? "w-full h-full object-cover"
                  : "max-h-full max-w-full object-contain"
              }
              onLoadedMetadata={(e) => {
                if (trimmed) e.currentTarget.currentTime = tStart;
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (trimmed) {
                  if (v.currentTime >= tEnd - 0.05) return advanceOnce();
                  setProgress(
                    Math.max(0, (v.currentTime - tStart) / (tEnd - tStart))
                  );
                } else {
                  setProgress(v.duration ? v.currentTime / v.duration : 0);
                }
              }}
              onEnded={advanceOnce}
            />
          )}
        </div>

        {(status.type === "image" || status.type === "video") &&
          status.caption && (
            <div
              className={`absolute inset-x-0 z-10 px-6 text-center ${
                group.mine ? "bottom-20" : "bottom-24"
              }`}
            >
              <span className="inline-block rounded-2xl bg-black/50 px-4 py-2 text-sm">
                {status.caption}
              </span>
            </div>
          )}

        {/* tap zones */}
        <div className="absolute inset-0 z-10 flex pt-24 pb-24">
          <div
            className="w-1/3 h-full"
            onPointerDown={zoneDown}
            onPointerUp={zoneUp}
            onPointerLeave={zoneUp}
            onPointerCancel={zoneUp}
            onClick={zoneClick(prev)}
          />
          <div
            className="w-2/3 h-full"
            onPointerDown={zoneDown}
            onPointerUp={zoneUp}
            onPointerLeave={zoneUp}
            onPointerCancel={zoneUp}
            onClick={zoneClick(next)}
          />
        </div>

        {/* bottom: owner bar OR reply bar */}
        {group.mine ? (
          <div className="absolute bottom-0 inset-x-0 z-30 flex items-center px-5 py-4 bg-gradient-to-t from-black/70 to-transparent">
            <button
              onClick={() => setShowViewers(true)}
              className="flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm hover:bg-black/60 transition"
            >
              👁 {viewers.length}
            </button>
          </div>
        ) : (
          <div className="absolute bottom-0 inset-x-0 z-30 p-3 bg-gradient-to-t from-black/70 to-transparent">
            <div className="relative flex items-center gap-2">
              <button
                onClick={() => setEmoji(!emoji)}
                className="shrink-0 rounded-full w-11 h-11 bg-white/20 hover:bg-white/30 text-xl transition"
                title="Emoji"
              >
                😊
              </button>

              <div className="flex-1 min-w-0 flex items-center rounded-full bg-white/20 pl-4 pr-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value.slice(0, 500))}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendReply(reply);
                  }}
                  placeholder="Type a reply..."
                  className="flex-1 min-w-0 bg-transparent py-3 text-sm placeholder-white/70 outline-none"
                />
                {reply.trim() ? (
                  <button
                    onClick={() => sendReply(reply)}
                    disabled={sending}
                    className="rounded-full bg-white text-slate-900 text-sm font-semibold px-4 py-1.5 hover:opacity-90 transition"
                  >
                    Send
                  </button>
                ) : (
                  <div className="hidden sm:flex items-center">
                    {QUICK.map((e) => (
                      <button
                        key={e}
                        onClick={() => react(e)}
                        className={`w-9 h-9 text-xl rounded-full transition hover:scale-125 ${
                          myReaction === e ? "bg-white/30 scale-110" : ""
                        }`}
                        title={myReaction === e ? "Remove reaction" : "React"}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  onClick={() => react("❤️")}
                  className={`rounded-full w-11 h-11 text-xl transition ${
                    myReaction === "❤️"
                      ? "bg-white/30"
                      : "bg-white/20 hover:bg-white/30"
                  }`}
                  style={
                    myReaction === "❤️"
                      ? { animation: "sv-pop 0.4s ease-out" }
                      : undefined
                  }
                  title={myReaction === "❤️" ? "Remove like" : "Like"}
                >
                  {myReaction === "❤️" ? "❤️" : "🤍"}
                </button>
                {burst && (
                  <FloatBurst
                    key={burst.id}
                    emoji={burst.emoji}
                    count={7}
                    rise={110}
                  />
                )}
              </div>

              {emoji && (
                <EmojiPicker
                  className="absolute bottom-full left-0 mb-2"
                  onPick={(e) => setReply((r) => (r + e).slice(0, 500))}
                />
              )}
            </div>
          </div>
        )}

        {/* viewers sheet */}
        {showViewers && (
          <div
            className="absolute inset-0 z-40 flex items-end bg-black/50"
            onClick={() => setShowViewers(false)}
          >
            <div
              className="w-full max-h-[65%] overflow-y-auto rounded-t-3xl bg-surface text-main p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-1">
                <p className="font-bold">👁 Viewed by {viewers.length}</p>
                <button
                  onClick={() => setShowViewers(false)}
                  className="rounded-full w-8 h-8 text-muted hover:bg-soft transition"
                >
                  ✕
                </button>
              </div>

              {Object.keys(reactionCounts).length > 0 && (
                <p className="text-sm text-muted mb-2">
                  {Object.entries(reactionCounts)
                    .map(([e, n]) => `${e} ${n}`)
                    .join("   ")}
                </p>
              )}

              {viewers.length === 0 ? (
                <p className="text-sm text-muted py-6 text-center">
                  No views yet.
                </p>
              ) : (
                sortedViewers.map((v) => (
                  <div key={v.user._id} className="flex items-center gap-3 py-2">
                    <div className="relative shrink-0">
                      <Avatar
                        name={v.user.username}
                        src={v.user.avatar}
                        size="w-11 h-11"
                      />
                      {v.reaction && (
                        <FloatBurst
                          key={`${v.reaction}-${v.reactedAt}`}
                          emoji={v.reaction}
                          count={6}
                          rise={52}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{v.user.username}</p>
                      <p className="text-xs text-muted">
                        {when(v.reactedAt || v.at)}
                      </p>
                    </div>
                    {v.reaction && (
                      <span className="text-2xl shrink-0">{v.reaction}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}