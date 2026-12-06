import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";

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

  useEffect(() => {
    if (!user?.id) return;

    const s = io(import.meta.env.VITE_API_URL || "http://localhost:5000", {
      auth: { token: localStorage.getItem("token") },
    });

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

    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
      setOnline(new Set());
      setLastSeen({});
    };
  }, [user?.id]);

  return (
    <SocketContext.Provider value={{ socket, online, lastSeen }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);