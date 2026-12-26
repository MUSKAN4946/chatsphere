import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import Icon from "./Icon";

const mmss = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(
    Math.floor(s % 60)
  ).padStart(2, "0")}`;

export default function CallScreen({
  call,
  muted,
  onAccept,
  onReject,
  onHangup,
  onMute,
}) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (call.phase !== "active") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [call.phase]);

  const incoming = call.dir === "in" && call.phase === "ringing";
  const ended = call.phase === "ended";
  const pulsing = ["calling", "ringing", "connecting"].includes(call.phase);

  const status = ended
    ? call.message
    : call.phase === "active"
    ? call.reconnecting
      ? "Reconnecting..."
      : mmss(Math.max(0, (now - call.startedAt) / 1000))
    : call.phase === "connecting"
    ? "Connecting..."
    : call.phase === "ringing"
    ? "Incoming voice call"
    : "Calling...";

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4">
      <style>{`@keyframes call-ring { 0% { transform: scale(1); opacity: .45 } 100% { transform: scale(1.9); opacity: 0 } }`}</style>

      <div className="relative w-full h-full sm:h-[min(92vh,680px)] sm:max-w-sm sm:rounded-3xl overflow-hidden flex flex-col items-center justify-between text-white px-6 py-14 bg-gradient-to-b from-[#1e1b4b] via-[#312e81] to-[#4c1d95]">
        <p className="text-sm text-white/70">🔒 ChatSphere voice call</p>

        <div className="flex flex-col items-center text-center">
          <div className="relative w-36 h-36 flex items-center justify-center">
            {pulsing && (
              <>
                <span
                  className="absolute inset-0 rounded-full bg-white/30"
                  style={{ animation: "call-ring 2s ease-out infinite" }}
                />
                <span
                  className="absolute inset-0 rounded-full bg-white/30"
                  style={{ animation: "call-ring 2s ease-out 1s infinite" }}
                />
              </>
            )}
            <Avatar
              name={call.peer.username}
              src={call.peer.avatar}
              size="w-32 h-32 text-5xl"
            />
          </div>

          <h2 className="mt-6 text-3xl font-bold">{call.peer.username}</h2>
          <p
            className={`mt-2 text-lg ${
              ended ? "text-white/80" : "text-white/70"
            }`}
          >
            {status}
          </p>
        </div>

        <div className="w-full">
          {ended ? (
            <div className="h-24" />
          ) : incoming ? (
            <div className="flex items-start justify-center gap-16">
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onReject}
                  className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-xl active:scale-95 transition"
                  title="Decline"
                >
                  <Icon name="phone" className="w-7 h-7 rotate-[135deg]" />
                </button>
                <span className="text-sm text-white/80">Decline</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onAccept}
                  className="w-16 h-16 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center shadow-xl active:scale-95 transition animate-bounce"
                  title="Accept"
                >
                  <Icon name="phone" className="w-7 h-7" />
                </button>
                <span className="text-sm text-white/80">Accept</span>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-center gap-14">
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onMute}
                  className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl shadow-xl active:scale-95 transition ${
                    muted ? "bg-white text-slate-900" : "bg-white/20 hover:bg-white/30"
                  }`}
                  title={muted ? "Unmute" : "Mute"}
                >
                  {muted ? "🔇" : "🎤"}
                </button>
                <span className="text-sm text-white/80">
                  {muted ? "Unmute" : "Mute"}
                </span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={onHangup}
                  className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-xl active:scale-95 transition"
                  title="End call"
                >
                  <Icon name="phone" className="w-7 h-7 rotate-[135deg]" />
                </button>
                <span className="text-sm text-white/80">End</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}