const mongoose = require("mongoose");
const User = require("./models/User");
const Call = require("./models/Call");

const RING_MS = 45000; // itne second tak ghanti

const calls = new Map(); // callId -> { id, caller, callee, video, state, timer, answeredAt }
const busy = new Map(); // userId -> callId

function setupCalls(io, online) {
  // call khatam: dono taraf batao aur record save karo
  const finish = (id, reason) => {
    const c = calls.get(id);
    if (!c) return;

    calls.delete(id);
    clearTimeout(c.timer);
    if (busy.get(c.caller) === id) busy.delete(c.caller);
    if (busy.get(c.callee) === id) busy.delete(c.callee);

    const now = new Date();
    const answered = c.state === "active";
    const status = answered
      ? "answered"
      : reason === "declined"
      ? "declined"
      : reason === "cancelled"
      ? "cancelled"
      : "missed";

    const payload = { callId: id, reason: answered ? "ended" : reason };
    io.to(c.caller).emit("call:ended", payload);
    io.to(c.callee).emit("call:ended", payload);

    Call.updateOne(
      { _id: id },
      {
        $set: {
          status,
          endedAt: now,
          duration: answered
            ? Math.max(0, Math.round((now - c.answeredAt) / 1000))
            : 0,
        },
      }
    ).catch(() => {});
  };

  return {
    register(socket) {
      const uid = socket.userId;

      // ---- call shuru ----
      socket.on("call:invite", async ({ to, video }, ack) => {
        try {
          const target = String(to || "");
          if (!mongoose.isValidObjectId(target) || target === uid) {
            return ack?.({ error: "Invalid call" });
          }
          if (busy.has(uid)) {
            return ack?.({ error: "You are already in a call" });
          }

          const [me, other] = await Promise.all([
            User.findById(uid).select("username avatar blocked"),
            User.findById(target).select("blocked"),
          ]);
          if (!me || !other) return ack?.({ error: "User not found" });

          const blocked =
            me.blocked.some((i) => String(i) === target) ||
            other.blocked.some((i) => String(i) === uid);
          if (blocked) return ack?.({ error: "You cannot call this user" });

          const doc = await Call.create({
            caller: uid,
            callee: target,
            video: !!video,
          });
          const id = String(doc._id);

          if (!online.has(target)) {
            await Call.updateOne(
              { _id: id },
              { $set: { status: "missed", endedAt: new Date() } }
            );
            return ack?.({ error: "offline" });
          }
          if (busy.has(target)) {
            await Call.updateOne(
              { _id: id },
              { $set: { status: "busy", endedAt: new Date() } }
            );
            return ack?.({ error: "busy" });
          }

          busy.set(uid, id);
          busy.set(target, id);
          calls.set(id, {
            id,
            caller: uid,
            callee: target,
            video: !!video,
            state: "ringing",
            answeredAt: null,
            timer: setTimeout(() => finish(id, "missed"), RING_MS),
          });

          io.to(target).emit("call:incoming", {
            callId: id,
            video: !!video,
            from: { _id: uid, username: me.username, avatar: me.avatar },
          });
          ack?.({ callId: id });
        } catch {
          ack?.({ error: "Server error" });
        }
      });

      // ---- samne wale ne uthaya ----
      socket.on("call:accept", ({ callId }, ack) => {
        const c = calls.get(String(callId));
        if (!c || c.callee !== uid || c.state !== "ringing") {
          return ack?.({ error: "Call is no longer available" });
        }

        c.state = "active";
        c.answeredAt = new Date();
        clearTimeout(c.timer);

        Call.updateOne(
          { _id: c.id },
          { $set: { status: "answered", answeredAt: c.answeredAt } }
        ).catch(() => {});

        // doosre tabs ki ghanti band
        socket.to(uid).emit("call:taken", { callId: c.id });
        io.to(c.caller).emit("call:accepted", { callId: c.id });
        ack?.({ ok: true });
      });

      // ---- cut / decline / cancel ----
      socket.on("call:end", ({ callId }) => {
        const c = calls.get(String(callId));
        if (!c || (uid !== c.caller && uid !== c.callee)) return;
        if (c.state === "active") return finish(c.id, "ended");
        finish(c.id, uid === c.caller ? "cancelled" : "declined");
      });

      // ---- WebRTC ke sandesh (offer / answer / candidate) aage bhejo ----
      socket.on("call:signal", ({ callId, data }) => {
        const c = calls.get(String(callId));
        if (!c || c.state !== "active") return;
        if (uid !== c.caller && uid !== c.callee) return;
        if (!data || typeof data !== "object") return;

        const other = uid === c.caller ? c.callee : c.caller;
        io.to(other).emit("call:signal", { callId: c.id, data });
      });
    },

    // user poora offline ho gaya: thodi der baad call khatam
    onGone(uid) {
      const id = busy.get(uid);
      if (!id) return;
      setTimeout(() => {
        const c = calls.get(id);
        if (!c || online.has(uid)) return;
        finish(
          id,
          c.state === "active"
            ? "ended"
            : c.caller === uid
            ? "cancelled"
            : "missed"
        );
      }, 8000);
    },
  };
}

module.exports = { setupCalls };