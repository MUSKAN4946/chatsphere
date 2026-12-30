import { createContext, useContext, useEffect, useRef, useState } from "react";
import api from "../api";
import { useSocket } from "./SocketContext";
import { tones } from "../callTones";
import CallScreen from "../components/CallScreen";

const CallContext = createContext({ call: null, startCall: () => {} });

const BUILD = typeof __BUILD__ !== "undefined" ? __BUILD__ : "dev";

const STUN = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];
const REACTS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const AUDIO = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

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
  const [localVideo, setLocalVideo] = useState(null);
  const [toast, setToast] = useState("");
  const [dbg, setDbg] = useState("");

  const socketRef = useRef(null);
  const callRef = useRef(null);
  const pcRef = useRef(null);
  const localRef = useRef(null); // sirf awaaz (mic)
  const camRef = useRef(null); // camera ka track
  const screenRef = useRef(null); // screen share ka track
  const senderRef = useRef(null); // video bhejne wala hissa
  const facingRef = useRef("user");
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

  // apni screen par dikhne wala video (camera ya screen share)
  const showLocal = (track) =>
    setLocalVideo(track ? new MediaStream([track]) : null);

  const cleanup = () => {
    tones.stop();
    clearTimeout(failTimer.current);
    if (pcRef.current) {
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    [camRef, screenRef].forEach((r) => {
      if (r.current) {
        r.current.onended = null;
        r.current.stop();
        r.current = null;
      }
    });
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    senderRef.current = null;
    queueRef.current = [];
    facingRef.current = "user";
    setRemoteStream(null);
    setLocalVideo(null);
    setMuted(false);
  };

  // call khatam, thodi der "Call ended" dikhao
  const finish = (message) => {
    const c = callRef.current;
    if (!c || c.phase === "ended") return;
    cleanup();
    tones.end();
    update({ phase: "ended", message, minimized: false });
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

  const videoConstraints = () => ({
    facingMode: facingRef.current,
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 24 },
  });

  // mic zaroori hai. Camera na mile toh sirf awaaz se chalega
  const getMedia = async (withVideo) => {
    const gum = (c) => navigator.mediaDevices.getUserMedia(c);
    let stream;

    if (withVideo) {
      try {
        stream = await gum({ audio: AUDIO, video: videoConstraints() });
      } catch {
        notify("Camera is not available. Continuing with audio only.");
        stream = await gum({ audio: AUDIO, video: false });
      }
    } else {
      stream = await gum({ audio: AUDIO, video: false });
    }

    localRef.current = new MediaStream(stream.getAudioTracks());
    camRef.current = stream.getVideoTracks()[0] || null;
    showLocal(camRef.current);
  };

  // samne wale ko batao: meri camera / screen on hai ya off
  const sendState = () => {
    const c = callRef.current;
    if (!c?.id) return;
    sock()?.emit("call:signal", {
      callId: c.id,
      data: {
        type: "state",
        cam: !!camRef.current,
        screen: !!screenRef.current,
      },
    });
  };

  const createPC = async (callId, isCaller = false) => {
    const iceServers = await getIce();
    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    // awaaz
    localRef.current
      ?.getAudioTracks()
      .forEach((t) => pc.addTrack(t, localRef.current));

    // call lagane wala: video ki jagah khud banata hai.
    // call uthane wala: offer aane ke baad uske video hisse se apna camera jodta hai
    if (isCaller) {
      const vt = pc.addTransceiver("video", { direction: "sendrecv" });
      senderRef.current = vt.sender;
      const first = screenRef.current || camRef.current;
      if (first) vt.sender.replaceTrack(first).catch(() => {});
    }

    const ms = new MediaStream();
    setRemoteStream(ms);
    pc.ontrack = (e) => {
      if (!ms.getTracks().some((t) => t.id === e.track.id)) ms.addTrack(e.track);

      // video ke frame aane lage toh dikhao (state sandesh na bhi pahunche tab bhi)
      if (e.track.kind === "video") {
        e.track.onunmute = () => {
          const c = callRef.current;
          if (c && !c.remoteCam && !c.remoteScreen) update({ remoteCam: true });
        };
      }
    };

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sock()?.emit("call:signal", {
          callId,
          data: { type: "candidate", candidate: e.candidate },
        });
      }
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
        sendState();
      } else if (s === "disconnected") {
        update({ reconnecting: true });
        clearTimeout(failTimer.current);
        failTimer.current = setTimeout(() => hangup("Connection lost"), 12000);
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

  // emoji reaction upar udta hai
  const addReaction = (emoji, mine) => {
    if (!callRef.current) return;
    const id = `${Date.now()}-${Math.random()}`;
    update({
      reactions: [
        ...(callRef.current.reactions || []),
        { id, emoji, mine, x: 12 + Math.random() * 70 },
      ],
    });
    setTimeout(() => {
      update({
        reactions: (callRef.current?.reactions || []).filter((r) => r.id !== id),
      });
    }, 3000);
  };

  /* ---------- call lagana ---------- */
  const startCall = async (person, video = false) => {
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
      video: !!video,
      dir: "out",
      phase: "calling",
      cam: false,
      screen: false,
      remoteCam: false,
      remoteScreen: false,
      facing: "user",
      minimized: false,
      reactions: [],
    });

    try {
      await getMedia(!!video);
      update({ cam: !!camRef.current });
    } catch {
      callRef.current = null;
      setCall(null);
      return notify("Microphone permission is needed for calls");
    }

    s.emit("call:invite", { to: person._id, video: !!video }, (res) => {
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

  /* ---------- call uthana ---------- */
  const acceptCall = async () => {
    const c = callRef.current;
    if (!c || c.dir !== "in" || c.phase !== "ringing") return;

    tones.stop();
    update({ phase: "connecting" });

    try {
      await getMedia(c.video);
      update({ cam: !!camRef.current });
    } catch {
      sock()?.emit("call:end", { callId: c.id });
      finish("Microphone permission is needed");
      return;
    }

    await createPC(c.id, false);
    sock()?.emit("call:accept", { callId: c.id }, (res) => {
      if (res?.error) finish(res.error);
    });
  };

  const rejectCall = () => hangup("Call declined");

  /* ---------- call ke andar ke buttons ---------- */
  const toggleMute = () => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  };

  const toggleCamera = async () => {
    const c = callRef.current;
    if (!c || c.phase !== "active") return;

    // band karo
    if (camRef.current) {
      camRef.current.stop();
      camRef.current = null;
      if (!screenRef.current) {
        await senderRef.current?.replaceTrack(null).catch(() => {});
        showLocal(null);
      }
      update({ cam: false });
      sendState();
      return;
    }

    // chalu karo
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints(),
        audio: false,
      });
      const t = s.getVideoTracks()[0];
      camRef.current = t;
      if (!screenRef.current) {
        await senderRef.current?.replaceTrack(t);
        showLocal(t);
      }
      update({ cam: true });
      sendState();
    } catch {
      notify("Camera permission is needed");
    }
  };

  const switchCamera = async () => {
    if (!camRef.current || screenRef.current) return;
    facingRef.current = facingRef.current === "user" ? "environment" : "user";
    try {
      camRef.current.stop();
      const s = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints(),
        audio: false,
      });
      const t = s.getVideoTracks()[0];
      camRef.current = t;
      await senderRef.current?.replaceTrack(t);
      showLocal(t);
      update({ facing: facingRef.current });
    } catch {
      notify("Could not switch the camera");
    }
  };

  const stopScreen = async () => {
    if (!screenRef.current) return;
    screenRef.current.onended = null;
    screenRef.current.stop();
    screenRef.current = null;
    const back = camRef.current || null;
    await senderRef.current?.replaceTrack(back).catch(() => {});
    showLocal(back);
    update({ screen: false });
    sendState();
  };

  const toggleScreen = async () => {
    const c = callRef.current;
    if (!c || c.phase !== "active") return;
    if (screenRef.current) return stopScreen();

    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15 } },
        audio: false,
      });
      const t = ds.getVideoTracks()[0];
      t.contentHint = "detail";
      t.onended = () => stopScreen(); // browser ke "Stop sharing" se bhi band
      screenRef.current = t;
      await senderRef.current?.replaceTrack(t);
      showLocal(t);
      update({ screen: true });
      sendState();
    } catch {
      /* user ne cancel kar diya */
    }
  };

  const sendReaction = (emoji) => {
    const c = callRef.current;
    if (!c?.id || c.phase !== "active") return;
    sock()?.emit("call:signal", {
      callId: c.id,
      data: { type: "react", emoji },
    });
    addReaction(emoji, true);
  };

  const minimize = (on) => update({ minimized: on });

  const goChat = () => {
    const c = callRef.current;
    if (!c) return;
    update({ minimized: true });
    window.dispatchEvent(
      new CustomEvent("chat:open-user", {
        detail: { id: c.peer._id, username: c.peer.username },
      })
    );
  };

  const addPerson = () => notify("Group calls arrive soon 👥");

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
        cam: false,
        screen: false,
        remoteCam: false,
        remoteScreen: false,
        facing: "user",
        minimized: false,
        reactions: [],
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
        const pc = await createPC(callId, true);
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

      if (data.type === "state") {
        update({ remoteCam: !!data.cam, remoteScreen: !!data.screen });
        return;
      }
      if (data.type === "react") {
        if (REACTS.includes(data.emoji)) addReaction(data.emoji, false);
        return;
      }

      const pc = pcRef.current;
      if (!pc) {
        if (data.type === "candidate") queueRef.current.push(data.candidate);
        return;
      }

      try {
        if (data.type === "offer") {
          await pc.setRemoteDescription(data.sdp);
          await flushQueue();

          // call uthane wala: offer se bani video jagah (mid wali) se apna camera jodo,
          // warna hamari video samne wale tak nahi jati
          const vt = pc
            .getTransceivers()
            .find((t) => t.mid !== null && t.receiver?.track?.kind === "video");
          if (vt) {
            vt.direction = "sendrecv";
            senderRef.current = vt.sender;
            const first = screenRef.current || camRef.current;
            if (first) await vt.sender.replaceTrack(first).catch(() => {});
          }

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

  // video kitni gayi / aayi (jaanch ke liye, neeche kone mein dikhta hai)
  const phase = call?.phase;
  useEffect(() => {
    if (phase !== "active") {
      setDbg("");
      return;
    }
    const t = setInterval(async () => {
      const pc = pcRef.current;
      if (!pc) return;
      try {
        const stats = await pc.getStats();
        let sent = 0;
        let got = 0;
        stats.forEach((r) => {
          if (r.type === "outbound-rtp" && r.kind === "video") {
            sent += r.bytesSent || 0;
          }
          if (r.type === "inbound-rtp" && r.kind === "video") {
            got += r.bytesReceived || 0;
          }
        });
        setDbg(
          `video ▲${Math.round(sent / 1024)}KB ▼${Math.round(got / 1024)}KB`
        );
      } catch {
        /* ignore */
      }
    }, 2000);
    return () => clearInterval(t);
  }, [phase]);

  // page band / logout par sab saaf
  useEffect(
    () => () => {
      cleanup();
      clearTimeout(clearTimer.current);
      clearTimeout(toastTimer.current);
    },
    []
  );

  const canShare =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getDisplayMedia;

  return (
    <CallContext.Provider value={{ call, startCall }}>
      {children}
      <RemoteAudio stream={remoteStream} />

      {call && (
        <CallScreen
          call={call}
          muted={muted}
          localVideo={localVideo}
          remoteStream={remoteStream}
          canShare={canShare}
          actions={{
            accept: acceptCall,
            reject: rejectCall,
            hangup: () => hangup("Call ended"),
            mute: toggleMute,
            camera: toggleCamera,
            flip: switchCamera,
            share: toggleScreen,
            react: sendReaction,
            chat: goChat,
            minimize,
            addPerson,
          }}
        />
      )}

      {call && call.phase !== "ended" && (
        <span className="fixed bottom-0.5 left-2 z-[125] text-[10px] text-white/45 pointer-events-none">
          v{BUILD}
          {dbg ? ` · ${dbg}` : ""}
        </span>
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