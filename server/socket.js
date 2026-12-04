const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const Message = require("./models/Message");

// userId -> set of socket ids (ek banda kai tabs mein khol sakta hai)
const online = new Map();

function setupSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: "*" } });

  // Login token check
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = String(decoded.id);
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const uid = socket.userId;

    if (!online.has(uid)) online.set(uid, new Set());
    online.get(uid).add(socket.id);

    socket.join(uid); // har user ka apna room
    io.emit("presence", { userId: uid, online: true });
    socket.emit("presence:list", [...online.keys()]);

    socket.on("message:send", async ({ to, text }, ack) => {
      try {
        const body = String(text || "").trim();
        if (!body || body.length > 2000 || !to) {
          return ack?.({ error: "Invalid message" });
        }

        const [me, other] = await Promise.all([
          User.findById(uid).select("blocked"),
          User.findById(to).select("blocked"),
        ]);
        if (!other) return ack?.({ error: "User not found" });

        const isBlocked =
          me.blocked.some((id) => String(id) === String(to)) ||
          other.blocked.some((id) => String(id) === uid);
        if (isBlocked) {
          return ack?.({ error: "You cannot message this user" });
        }

        const msg = await Message.create({
          sender: uid,
          receiver: to,
          text: body,
        });
        const payload = JSON.parse(JSON.stringify(msg));

        io.to(String(to)).emit("message:new", payload);
        ack?.({ message: payload });
      } catch {
        ack?.({ error: "Server error" });
      }
    });

    socket.on("disconnect", () => {
      const set = online.get(uid);
      if (!set) return;
      set.delete(socket.id);
      if (set.size === 0) {
        online.delete(uid);
        io.emit("presence", { userId: uid, online: false });
      }
    });
  });

  return io;
}

module.exports = { setupSocket };