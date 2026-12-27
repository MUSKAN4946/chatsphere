import { useEffect, useRef, useState } from "react";
import Avatar from "./Avatar";
import Icon from "./Icon";

const REACTS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const mmss = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(
    Math.floor(s % 60)
  ).padStart(2, "0")}`;

function Vid({ stream, muted, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.srcObject = stream || null;
    ref.current.play?.().catch(() => {});
  }, [stream]);
  return (
    <video ref={ref} autoPlay playsInline muted={muted} className={className} />
  );
}

// gol button
function Ctl({ onClick, active, danger, label, disabled, title, children }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={onClick}
        disabled={disabled}
        title={title || label}
        className={`w-14 h-14 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-xl shadow-lg transition active:scale-95 disabled:opacity-40 ${
          danger
            ? "bg-red-500 hover:bg-red-600"
            : active
            ? "bg-white text-slate-900"
            : "bg-white/15 hover:bg-white/25"
        }`}
      >
        {children}
      </button>
      {label && <span className="text-xs text-white/80 sm:hidden">{label}</span>}
    </div>
  );
}

export default function CallScreen({
  call,
  muted,
  localVideo,
  remoteStream,
  canShare,
  actions,
}) {
  const [now, setNow] = useState(Date.now());
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    if (call.phase !== "active") return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [call.phase]);

  const incoming = call.dir === "in" && call.phase === "ringing";
  const ended = call.phase === "ended";
  const active = call.phase === "active";
  const pulsing = ["calling", "ringing", "connecting"].includes(call.phase);
  const kind = call.video ? "video" : "voice";
  const showRemote = active && (call.remoteCam || call.remoteScreen);

  const timer = mmss(Math.max(0, (now - (call.startedAt || now)) / 1000));
  const status = ended
    ? call.message
    : active
    ? call.reconnecting
      ? "Reconnecting..."
      : timer
    : call.phase === "connecting"
    ? "Connecting..."
    : call.phase === "ringing"
    ? `Incoming ${kind} call`
    : "Calling...";

  /* ---------- chhoti hari patti (minimize) ---------- */
  if (call.minimized && !incoming && !ended) {
    return (
      <div
        onClick={() => actions.minimize(false)}
        className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-3 rounded-full bg-green-600 text-white pl-4 pr-2 py-2 shadow-2xl cursor-pointer"
      >
        <span className="text-sm font-semibold truncate max-w-[40vw]">
          {call.peer.username}
        </span>
        <span className="text-sm tabular-nums">{status}</span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            actions.hangup();
          }}
          className="w-8 h-8 rounded-full bg-red-500 flex items-center justify-center"
          title="End call"
        >
          <Icon name="phone" className="w-4 h-4 rotate-[135deg]" />
        </button>
      </div>
    );
  }

  const mirror = !call.screen && call.facing !== "environment";

  return (
    <div className="fixed inset-0 z-[120] bg-[#111b21] text-white flex flex-col select-none overflow-hidden">
      <style>{`
        @keyframes call-ring { 0% { transform: scale(1); opacity: .45 } 100% { transform: scale(1.9); opacity: 0 } }
        @keyframes call-float { 0% { transform: translateY(0) scale(.6); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-280px) scale(1.4); opacity: 0 } }
      `}</style>

      {/* ---------- peeche: samne wale ka video ya avatar ---------- */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#1e1b4b] via-[#312e81] to-[#4c1d95]">
        {showRemote ? (
          <Vid
            stream={remoteStream}
            muted
            className={`w-full h-full ${
              call.remoteScreen ? "object-contain bg-black" : "object-cover"
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center px-6">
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
            <p className="mt-2 text-lg text-white/75">{status}</p>
          </div>
        )}
      </div>

      {/* ---------- upar ki patti ---------- */}
      <div className="relative z-10 flex items-center justify-between px-4 py-4 bg-gradient-to-b from-black/50 to-transparent">
        {active || call.phase === "connecting" || call.phase === "calling" ? (
          <button
            onClick={() => actions.minimize(true)}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl transition"
            title="Minimize"
          >
            ⌄
          </button>
        ) : (
          <span className="w-11" />
        )}

        <div className="text-center min-w-0">
          {showRemote ? (
            <>
              <p className="font-semibold truncate">{call.peer.username}</p>
              <p className="text-xs text-white/80 tabular-nums">{status}</p>
            </>
          ) : (
            <p className="text-sm text-white/70">
              🔒 ChatSphere {kind} call
            </p>
          )}
        </div>

        {active ? (
          <button
            onClick={actions.addPerson}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl transition"
            title="Add person"
          >
            ➕
          </button>
        ) : (
          <span className="w-11" />
        )}
      </div>

      <div className="flex-1" />

      {/* ---------- apni chhoti video ---------- */}
      {localVideo && (
        <div className="absolute z-20 right-3 top-20 sm:top-auto sm:bottom-28 w-28 sm:w-52 rounded-2xl overflow-hidden shadow-2xl border border-white/25 bg-black">
          <Vid
            stream={localVideo}
            muted
            className={`w-full aspect-[3/4] sm:aspect-video ${
              call.screen ? "object-contain" : "object-cover"
            } ${mirror ? "-scale-x-100" : ""}`}
          />
          {call.screen && (
            <p className="absolute bottom-0 inset-x-0 bg-black/60 text-[11px] text-center py-1">
              You are sharing your screen
            </p>
          )}
        </div>
      )}

      {/* ---------- udte hue emoji ---------- */}
      {(call.reactions || []).map((r) => (
        <span
          key={r.id}
          className="absolute z-30 bottom-40 text-5xl pointer-events-none"
          style={{
            left: `${r.x}%`,
            animation: "call-float 3s ease-out forwards",
          }}
        >
          {r.emoji}
        </span>
      ))}

      {/* ---------- neeche ke buttons ---------- */}
      {ended ? (
        <div className="relative z-10 h-28 flex items-center justify-center text-white/80">
          {call.message}
        </div>
      ) : incoming ? (
        <div className="relative z-10 pb-14 flex items-start justify-center gap-16">
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={actions.reject}
              className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-xl active:scale-95 transition"
              title="Decline"
            >
              <Icon name="phone" className="w-7 h-7 rotate-[135deg]" />
            </button>
            <span className="text-sm text-white/80">Decline</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={actions.accept}
              className="w-16 h-16 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center shadow-xl active:scale-95 transition animate-bounce"
              title="Accept"
            >
              <Icon name={call.video ? "video" : "phone"} className="w-7 h-7" />
            </button>
            <span className="text-sm text-white/80">Accept</span>
          </div>
        </div>
      ) : (
        <div className="relative z-10">
          {/* emoji chunne wali patti */}
          {picker && active && (
            <div className="mx-auto mb-3 w-fit flex gap-1 rounded-full bg-black/70 backdrop-blur px-3 py-2">
              {REACTS.map((e) => (
                <button
                  key={e}
                  onClick={() => {
                    actions.react(e);
                    setPicker(false);
                  }}
                  className="w-10 h-10 text-2xl rounded-full hover:bg-white/20 hover:scale-125 transition"
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          {/* laptop / bada screen */}
          <div className="hidden sm:flex items-center justify-between px-6 py-4 bg-black/55 backdrop-blur">
            <div className="flex items-center gap-3">
              <Ctl
                onClick={actions.camera}
                active={call.cam}
                disabled={!active}
                title={call.cam ? "Turn camera off" : "Turn camera on"}
              >
                {call.cam ? "📹" : "📷"}
              </Ctl>
              <Ctl onClick={actions.mute} active={muted} title={muted ? "Unmute" : "Mute"}>
                {muted ? "🔇" : "🎤"}
              </Ctl>
            </div>

            <div className="flex items-center gap-3">
              <Ctl
                onClick={() => setPicker(!picker)}
                disabled={!active}
                active={picker}
                title="Reactions"
              >
                😊
              </Ctl>
              {canShare && (
                <Ctl
                  onClick={actions.share}
                  disabled={!active}
                  active={call.screen}
                  title={call.screen ? "Stop sharing" : "Share your screen"}
                >
                  🖥️
                </Ctl>
              )}
              <Ctl onClick={actions.addPerson} disabled={!active} title="Add person">
                ➕
              </Ctl>
              <Ctl onClick={actions.chat} title="Open chat">
                💬
              </Ctl>
            </div>

            <button
              onClick={actions.hangup}
              className="h-12 px-8 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-lg active:scale-95 transition"
              title="End call"
            >
              <Icon name="phone" className="w-6 h-6 rotate-[135deg]" />
            </button>
          </div>

          {/* phone / chhota screen */}
          <div className="sm:hidden mx-3 mb-6 rounded-3xl bg-black/55 backdrop-blur p-5">
            <div className="grid grid-cols-3 gap-y-5">
              <Ctl
                onClick={actions.camera}
                active={call.cam}
                disabled={!active}
                label={call.cam ? "Video off" : "Video"}
              >
                {call.cam ? "📹" : "📷"}
              </Ctl>
              <Ctl onClick={actions.mute} active={muted} label={muted ? "Unmute" : "Mute"}>
                {muted ? "🔇" : "🎤"}
              </Ctl>
              <Ctl
                onClick={actions.flip}
                disabled={!active || !call.cam || call.screen}
                label="Flip"
              >
                🔄
              </Ctl>
              <Ctl
                onClick={() => setPicker(!picker)}
                disabled={!active}
                active={picker}
                label="React"
              >
                😊
              </Ctl>
              <Ctl onClick={actions.chat} label="Chat">
                💬
              </Ctl>
              <Ctl onClick={actions.hangup} danger label="End">
                <Icon name="phone" className="w-6 h-6 rotate-[135deg]" />
              </Ctl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}