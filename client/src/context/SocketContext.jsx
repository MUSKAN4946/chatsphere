import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { outbox } from "../outbox";

const SocketContext = createContext({
  socket: null,
  online: new Set(),
  lastSeen: {},
});

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(new Set());
  const [lastSeen, setLastSeen] = useState({});
  const [netOk, setNetOk] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    const me = user.id;

    const s = io(import.meta.env.VITE_API_URL || "http://localhost:5000", {
      auth: { token: localStorage.getItem("token") },
    });

    const rawEmit = s.emit.bind(s);

    // asli offline: socket band ho ya browser keh raha ho ki net nahi hai
    const isOffline = () => !s.connected || !navigator.onLine;

    s.emit = (event, ...args) => {
      if (event === "typing") return isOffline() ? s : rawEmit(event, ...args);

      if (event === "message:send") {
        const last = args[args.length - 1];
        const ack = typeof last === "function" ? last : null;
        const payload = { ...(args[0] || {}) };

        // photo / video / voice / poll: offline mein nahi ja sakte
        if (payload.attachment) {
          if (isOffline()) {
            ack?.({
              error: "No internet connection. Try again when you are online.",
            });
            return s;
          }
          return rawEmit(event, ...args);
        }

        if (!String(payload.text || "").trim()) {
          ack?.({ error: "Invalid message" });
          return s;
        }

        // har text message ko ek pehchaan (duplicate rokne ke liye)
        const cid =
          payload.clientId ||
          `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        payload.clientId = cid;

        const queue = () => {
          const temp = outbox.add(payload, me);
          ack?.({ message: temp });
        };

        if (isOffline()) {
          queue();
          return s;
        }

        // net chalu dikh raha hai, par 8 second tak jawab na mila toh queue mein
        let done = false;
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          queue();
        }, 8000);

        rawEmit(event, payload, (res) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          ack?.(res);
        });
        return s;
      }

      return rawEmit(event, ...args);
    };

    // queue ke messages ek-ek karke bhejo
    let flushing = false;
    const flush = async () => {
      if (flushing || isOffline()) return;
      flushing = true;
      try {
        for (const item of outbox.list(me)) {
          if (isOffline()) break;

          const res = await new Promise((resolve) => {
            rawEmit(
              "message:send",
              {
                to: item.to,
                text: item.text,
                replyTo: item.replyTo,
                clientId: item.clientId,
              },
              (r) => resolve(r)
            );
            setTimeout(() => resolve(null), 8000);
          });

          if (res?.message) {
            outbox.remove(me, item.clientId);
            window.dispatchEvent(
              new CustomEvent("outbox:sent", {
                detail: { tempId: item.clientId, message: res.message },
              })
            );
          } else if (res?.error && res.error !== "Server error") {
            // jaise block ho gaya: ye kabhi nahi jayega
            outbox.remove(me, item.clientId);
            window.dispatchEvent(
              new CustomEvent("outbox:failed", {
                detail: { tempId: item.clientId },
              })
            );
          } else {
            break; // abhi nahi gaya, agli baar try
          }
        }
      } finally {
        flushing = false;
      }
    };

    const sync = () => setNetOk(s.connected && navigator.onLine);

    const goOffline = () => {
      s.disconnect(); // asli offline jaisa: server ko bhi pata chal jaye
      sync();
    };

    const goOnline = () => {
      if (!s.connected) s.connect(); // connect hote hi flush chalega
      else flush();
      sync();
    };

    s.on("connect", () => {
      sync();
      flush();
    });
    s.on("disconnect", () => {
      sync();
      setOnline(new Set());
    });
    s.on("connect_error", sync);

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    // queue mein kuch atka ho toh har 10 second mein dobara koshish
    const retry = setInterval(() => {
      if (s.connected && navigator.onLine && outbox.list(me).length) flush();
    }, 10000);

    s.on("presence:list", (ids) => setOnline(new Set(ids)));

    s.on("presence", ({ userId, online: isOnline, lastSeen: ls }) => {
      setOnline((prev) => {
        const next = new Set(prev);
        if (isOnline) next.add(userId);
        else next.delete(userId);
        return next;
      });
      if (!isOnline) {
        setLastSeen((prev) => ({ ...prev, [userId]: ls ?? null }));
      }
    });

    // page khulte waqt hi net band ho toh
    if (!navigator.onLine) setNetOk(false);

    setSocket(s);

    return () => {
      clearInterval(retry);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      s.disconnect();
      setSocket(null);
      setOnline(new Set());
      setLastSeen({});
      setNetOk(true);
    };
  }, [user?.id]);

  return (
    <SocketContext.Provider value={{ socket, online, lastSeen }}>
      {user?.id && !netOk && (
        <div className="fixed top-0 inset-x-0 z-[200] bg-amber-500 text-white text-center text-xs font-medium py-1.5 px-3">
          📴 You are offline. Messages will be sent when you are back online.
        </div>
      )}
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);