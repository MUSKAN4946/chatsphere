import { createContext, useContext, useEffect, useRef, useState } from "react";
import api from "../api";
import { useSocket } from "./SocketContext";
import { tones } from "../callTones";
import CallScreen from "../components/CallScreen";

const CallContext = createContext({ call: null, startCall: () => {} });

const STUN = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

// samne wale ki awaaz yahan chalti hai
function RemoteAudio({ stream }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.srcObject = stream || null;
    if (stream) ref.current.play?.().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

export function CallProvider({ children }) {
  const { socket } = useSocket();

  const [call, setCall] = useState(null);
  const [muted, setMuted] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [toast, setToast] = useState("");

  const socketRef = useRef(null);
  const callRef = useRef(null);
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const queueRef = useRef([]);
  const iceRef = useRef(null);
  const failTimer = useRef(null);
  const clearTimer = useRef(null);
  const toastTimer = useRef(null);

  socketRef.current = socket;
  const sock = () => socketRef.current;

  const notify = (text) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  };

  const begin = (c) => {
    callRef.current = c;
    setCall(c);
  };

  const update = (patch) => {
    const next = callRef.current ? { ...callRef.current, ...patch } : null;
    callRef.current = next;
    setCall(next);
  };

  const cleanup = () => {
    tones.stop();
    clearTimeout(failTimer.current);
    if (pcRef.current) {
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    queueRef.current = [];
    setRemoteStream(null);
    setMuted(false);
  };

  // call khatam, thodi der "Call ended" dikhao
  const finish = (message) => {
    const c = callRef.current;
    if (!c || c.phase === "ended") return;
    cleanup();
    tones.end();
    update({ phase: "ended", message });
    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => {
      callRef.current = null;
      setCall(null);
    }, 1800);
  };

  const hangup = (message = "Call ended") => {
    const c = callRef.current;
    if (!c || c.phase === "ended") return;
    if (c.id) sock()?.emit("call:end", { callId: c.id });
    finish(message);
  };

  const getIce = async () => {
    if (iceRef.current && Date.now() - iceRef.current.at < 10 * 60 * 1000) {
      return iceRef.current.list;
    }
    try {
      const { data } = await api.get("/api/calls/ice");
      iceRef.current = { at: Date.now(), list: data.iceServers };
      return data.iceServers;
    } catch {
      return STUN;
    }
  };

  const getMedia = () =>
    navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

  const createPC = async (callId) => {
    const iceServers = await getIce();
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current));

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sock()?.emit("call:signal", {
          callId,
          data: { type: "candidate", candidate: e.candidate },
        });
      }
    };

    pc.ontrack = (e) => {
      setRemoteStream(e.streams[0] || new MediaStream([e.track]));
    };

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "connected") {
        clearTimeout(failTimer.current);
        tones.stop();
        update({
          phase: "active",
          startedAt: callRef.current?.startedAt || Date.now(),
          reconnecting: false,
        });
      } else if (s === "disconnected") {
        update({ reconnecting: true });
        clearTimeout(failTimer.current);
        failTimer.current = setTimeout(
          () => hangup("Connection lost"),
          12000
        );
      } else if (s === "failed") {
        hangup("Connection failed. Check your internet.");
      }
    };

    return pc;
  };

  const flushQueue = async () => {
    const pc = pcRef.current;
    if (!pc) return;
    const list = queueRef.current;
    queueRef.current = [];
    for (const c of list) {
      try {
        await pc.addIceCandidate(c);
      } catch {
        /* ignore */
      }
    }
  };

  /* ---------- call lagana ---------- */
  const startCall = async (person) => {
    const s = sock();
    if (!s || !s.connected || !navigator.onLine) {
      return notify("No internet connection");
    }
    if (callRef.current && callRef.current.phase !== "ended") {
      return notify("You are already in a call");
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof RTCPeerConnection === "undefined"
    ) {
      return notify("Calls are not supported in this browser");
    }

    clearTimeout(clearTimer.current);
    begin({
      id: null,
      peer: {
        _id: person._id,
        username: person.username,
        avatar: person.avatar,
      },
      video: false,
      dir: "out",
      phase: "calling",
    });

    try {
      localRef.current = await getMedia();
    } catch {
      callRef.current = null;
      setCall(null);
      return notify("Microphone permission is needed for calls");
    }

    s.emit("call:invite", { to: person._id, video: false }, (res) => {
      // ack aane se pehle hi cut kar diya
      if (!callRef.current || callRef.current.phase === "ended") {
        if (res?.callId) s.emit("call:end", { callId: res.callId });
        return;
      }

      if (res?.error) {
        const name = person.username;
        finish(
          res.error === "offline"
            ? `${name} is offline`
            : res.error === "busy"
            ? `${name} is on another call`
            : res.error
        );
        return;
      }

      update({ id: res.callId });
      tones.ringback();
    });
  };

  /* ---------- call uthana / cut karna ---------- */
  const acceptCall = async () => {
    const c = callRef.current;
    if (!c || c.dir !== "in" || c.phase !== "ringing") return;

    tones.stop();
    update({ phase: "connecting" });

    try {
      localRef.current = await getMedia();
    } catch {
      sock()?.emit("call:end", { callId: c.id });
      finish("Microphone permission is needed");
      return;
    }

    await createPC(c.id);
    sock()?.emit("call:accept", { callId: c.id }, (res) => {
      if (res?.error) finish(res.error);
    });
  };

  const rejectCall = () => hangup("Call declined");

  const toggleMute = () => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  /* ---------- server se aane wale events ---------- */
  useEffect(() => {
    if (!socket) return;

    const onIncoming = ({ callId, from, video }) => {
      if (callRef.current && callRef.current.phase !== "ended") return;
      clearTimeout(clearTimer.current);
      begin({
        id: callId,
        peer: from,
        video: !!video,
        dir: "in",
        phase: "ringing",
      });
      tones.ringtone();
    };

    // samne wale ne uthaya, ab hum offer banate hain
    const onAccepted = async ({ callId }) => {
      const c = callRef.current;
      if (!c || c.id !== callId) return;
      tones.stop();
      update({ phase: "connecting" });
      try {
        const pc = await createPC(callId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("call:signal", {
          callId,
          data: { type: "offer", sdp: pc.localDescription },
        });
      } catch {
        hangup("Could not connect the call");
      }
    };

    const onSignal = async ({ callId, data }) => {
      const c = callRef.current;
      if (!c || c.id !== callId || !data) return;
      const pc = pcRef.current;

      if (!pc) {
        if (data.type === "candidate") queueRef.current.push(data.candidate);
        return;
      }

      try {
        if (data.type === "offer") {
          await pc.setRemoteDescription(data.sdp);
          await flushQueue();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("call:signal", {
            callId,
            data: { type: "answer", sdp: pc.localDescription },
          });
        } else if (data.type === "answer") {
          await pc.setRemoteDescription(data.sdp);
          await flushQueue();
        } else if (data.type === "candidate") {
          if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
          else queueRef.current.push(data.candidate);
        }
      } catch (e) {
        console.warn("call signal error", e);
      }
    };

    const onEnded = ({ callId, reason }) => {
      const c = callRef.current;
      if (!c || c.id !== callId || c.phase === "ended") return;
      const name = c.peer.username;
      const out = c.dir === "out";
      finish(
        reason === "missed"
          ? out
            ? `${name} did not answer`
            : "Missed call"
          : reason === "declined"
          ? out
            ? `${name} declined the call`
            : "Call declined"
          : reason === "cancelled"
          ? out
            ? "Call cancelled"
            : "Missed call"
          : "Call ended"
      );
    };

    // doosre tab/device ne call utha li
    const onTaken = ({ callId }) => {
      const c = callRef.current;
      if (c && c.id === callId && c.dir === "in" && c.phase === "ringing") {
        cleanup();
        callRef.current = null;
        setCall(null);
      }
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:signal", onSignal);
    socket.on("call:ended", onEnded);
    socket.on("call:taken", onTaken);
    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:signal", onSignal);
      socket.off("call:ended", onEnded);
      socket.off("call:taken", onTaken);
    };
  }, [socket]);

  // page band / logout par sab saaf
  useEffect(
    () => () => {
      cleanup();
      clearTimeout(clearTimer.current);
      clearTimeout(toastTimer.current);
    },
    []
  );

  return (
    <CallContext.Provider value={{ call, startCall }}>
      {children}
      <RemoteAudio stream={remoteStream} />

      {call && (
        <CallScreen
          call={call}
          muted={muted}
          onAccept={acceptCall}
          onReject={rejectCall}
          onHangup={() => hangup("Call ended")}
          onMute={toggleMute}
        />
      )}

      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[130] rounded-full bg-slate-900 text-white text-sm px-5 py-2.5 shadow-2xl">
          {toast}
        </div>
      )}
    </CallContext.Provider>
  );
}

export const useCall = () => useContext(CallContext);