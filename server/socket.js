const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("./models/User");
const Message = require("./models/Message");
const Group = require("./models/Group");
const { sanitizeAttachment, attLabel } = require("./utils/attachment");
const { setupCalls } = require("./callSignaling");

const online = new Map();

function setupSocket(httpServer) {
    const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL
        ? process.env.CLIENT_URL.split(",").map((s) => s.trim())
        : "*",
    },
  });
  io.onlineUsers = online;

  const callHub = setupCalls(io, online);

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

    const isFirstTab = !online.has(uid);
    if (isFirstTab) online.set(uid, new Set());
    online.get(uid).add(socket.id);

    socket.join(uid);

    callHub.register(socket);

    // reply ka chhota snapshot
    const replySnapshot = (orig) => ({
      id: String(orig._id),
      text: orig.deletedForEveryone
        ? "This message was deleted"
        : String(
            orig.attachment?.once
              ? attLabel(orig.attachment)
              : orig.text || attLabel(orig.attachment)
          ).slice(0, 120),
      sender: String(orig.sender),
    });

    // ---- send message (text ya attachment, dost ya group) ----
    socket.on(
      "message:send",
      async ({ to, text, replyTo: replyId, attachment, clientId }, ack) => {
        try {
          const body = String(text || "").trim();
          let att = sanitizeAttachment(attachment);

          if ((!body && !att) || body.length > 2000 || !to) {
            return ack?.({ error: "Invalid message" });
          }

          // offline queue: wahi message dobara aaye toh duplicate na bane
          const cid = String(clientId || "").slice(0, 60);
          if (cid) {
            const dup = await Message.findOne({ sender: uid, clientId: cid });
            if (dup) return ack?.({ message: dup.toClient(uid) });
          }

          // ---------- group ----------
          if (mongoose.isValidObjectId(to)) {
            const g = await Group.findById(to).select("members");
            if (g) {
              if (!g.members.some((id) => String(id) === uid)) {
                return ack?.({ error: "You are not a member of this group" });
              }
              if (att) att = { ...att, once: false }; // group mein view once band

              let replyTo = null;
              if (replyId && mongoose.isValidObjectId(replyId)) {
                const orig = await Message.findById(replyId);
                if (orig && String(orig.group) === String(g._id)) {
                  replyTo = replySnapshot(orig);
                }
              }

              const msg = await Message.create({
                sender: uid,
                receiver: g._id,
                group: g._id,
                audience: g.members,
                readBy: [uid],
                deliveredTo: Object.fromEntries(
                  g.members
                    .map(String)
                    .filter((id) => id !== uid && online.has(id))
                    .map((id) => [id, new Date()])
                ),
                text: body,
                attachment: att,
                replyTo,
                clientId: cid,
                delivered: false,
              });

              g.members.forEach((m) => {
                const mid = String(m);
                if (mid !== uid) io.to(mid).emit("message:new", msg.toClient(mid));
              });
              return ack?.({ message: msg.toClient(uid) });
            }
          }

          // ---------- 1-to-1 ----------
          const isSelf = String(to) === uid;

          if (!isSelf) {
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
          }

          let replyTo = null;
          if (replyId && mongoose.isValidObjectId(replyId)) {
            const orig = await Message.findById(replyId);
            const okPair =
              orig &&
              ((String(orig.sender) === uid &&
                String(orig.receiver) === String(to)) ||
                (String(orig.sender) === String(to) &&
                  String(orig.receiver) === uid));
            if (okPair) replyTo = replySnapshot(orig);
          }

          const now = new Date();
          const toOnline = online.has(String(to));

          const msg = await Message.create({
            sender: uid,
            receiver: to,
            text: body,
            attachment: att,
            clientId: cid,
            replyTo,
            delivered: isSelf ? true : toOnline,
            deliveredAt: isSelf || toOnline ? now : null,
            read: isSelf,
            seen: isSelf,
            seenAt: isSelf ? now : null,
          });
          const payload = msg.toClient(uid);

          if (!isSelf) io.to(String(to)).emit("message:new", payload);
          ack?.({ message: payload });
        } catch {
          ack?.({ error: "Server error" });
        }
      }
    );

    // ---- typing ----
    socket.on("typing", ({ to, typing }) => {
      if (!to || String(to) === uid) return;
      io.to(String(to)).emit("typing", { from: uid, typing: !!typing });
    });

    // ---- disconnect ----
    socket.on("disconnect", async () => {
      const set = online.get(uid);
      if (!set) return;
      set.delete(socket.id);
      if (set.size > 0) return;

      online.delete(uid);
      callHub.onGone(uid);
      try {
        const now = new Date();
        const me = await User.findByIdAndUpdate(
          uid,
          { lastSeen: now },
          { new: true }
        ).select("privacy");

        if (me?.privacy?.showOnline !== false) {
          io.emit("presence", {
            userId: uid,
            online: false,
            lastSeen: me?.privacy?.showLastSeen === false ? null : now,
          });
        }
      } catch {
        /* ignore */
      }
    });

    // ---- on connect: presence + delivered ----
    (async () => {
      try {
        const me = await User.findById(uid).select("privacy");
        if (isFirstTab && me?.privacy?.showOnline !== false) {
          io.emit("presence", { userId: uid, online: true });
        }

        const ids = [...online.keys()];
        const visible = await User.find({
          _id: { $in: ids },
          "privacy.showOnline": { $ne: false },
        }).select("_id");
        socket.emit(
          "presence:list",
          visible.map((u) => String(u._id))
        );


                // group messages: ab ye banda online hai toh "delivered" mark karo
        const gFilter = {
          audience: uid,
          group: { $ne: null },
          sender: { $ne: uid },
          [`deliveredTo.${uid}`]: { $exists: false },
          [`readAt.${uid}`]: { $exists: false },
        };
        const gSenders = await Message.distinct("sender", gFilter);
        if (gSenders.length) {
          const gIds = (await Message.distinct("group", gFilter)).map(String);
          await Message.updateMany(gFilter, {
            $set: { [`deliveredTo.${uid}`]: new Date() },
          });
          gSenders.forEach((s) =>
            io.to(String(s)).emit("group:receipts", { groupIds: gIds })
          );
        }



        const senders = await Message.distinct("sender", {
          receiver: uid,
          delivered: false,
          group: null,
        });
        if (senders.length) {
          await Message.updateMany(
            { receiver: uid, delivered: false, group: null },
            { delivered: true, deliveredAt: new Date() }
          );
          senders.forEach((s) =>
            io.to(String(s)).emit("messages:delivered", { to: uid })
          );
        }
      } catch {
        /* ignore */
      }
    })();
  });

  return io;
}

module.exports = { setupSocket };