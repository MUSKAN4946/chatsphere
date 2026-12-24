const express = require("express");
const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");
const Group = require("../models/Group");
const auth = require("../middleware/auth");
const { attLabel } = require("../utils/attachment");

const router = express.Router();
const EDIT_WINDOW_MS = 15 * 60 * 1000;

const valid = (id) => mongoose.isValidObjectId(id);
const same = (a, b) => String(a) === String(b);

// 1-to-1 mein sender/receiver, group mein audience (jab message gaya tab ke members)
const involved = (m, uid) =>
  same(m.sender, uid) ||
  same(m.receiver, uid) ||
  (m.audience || []).some((a) => same(a, uid));

const audienceOf = (m) =>
  m.group
    ? [...new Set((m.audience || []).map(String))]
    : [...new Set([String(m.sender), String(m.receiver)])];

// message ke sabhi logon ko live update bhejo
const pushTo = (req, m, event, build, skip) => {
  const io = req.app.get("io");
  audienceOf(m)
    .filter((u) => u !== String(skip || ""))
    .forEach((uid) => io?.to(uid).emit(event, build(uid)));
};

const memberOf = (groupId, uid) =>
  Group.findOne({ _id: groupId, members: uid }).select("_id");

// GET /api/messages/conversations
router.get("/conversations", auth, async (req, res) => {
  try {
    const me = new mongoose.Types.ObjectId(req.userId);
    const isGroup = { $ne: [{ $ifNull: ["$group", null] }, null] };

    const rows = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: me }, { receiver: me }, { audience: me }],
          deletedFor: { $ne: me },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: {
            $cond: [
              isGroup,
              "$group",
              { $cond: [{ $eq: ["$sender", me] }, "$receiver", "$sender"] },
            ],
          },
          last: { $first: "$$ROOT" },
          unread: {
            $sum: {
              $cond: [
                isGroup,
                {
                  $cond: [
                    {
                      $and: [
                        { $ne: ["$sender", me] },
                        { $ne: ["$system", true] },
                        {
                          $not: [
                            { $in: [me, { $ifNull: ["$readBy", []] }] },
                          ],
                        },
                      ],
                    },
                    1,
                    0,
                  ],
                },
                {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$receiver", me] },
                        { $eq: ["$read", false] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              ],
            },
          },
        },
      },
      { $sort: { "last.createdAt": -1 } },
    ]);

    res.json(
      rows.map((r) => ({
        userId: r._id,
        last: {
          text: r.last.deletedForEveryone
            ? "🚫 This message was deleted"
            : r.last.attachment?.once
            ? attLabel(r.last.attachment)
            : r.last.text || attLabel(r.last.attachment),
          sender: r.last.sender,
          createdAt: r.last.createdAt,
        },
        unread: r.unread,
      }))
    );
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/messages/starred
router.get("/starred", auth, async (req, res) => {
  try {
    const list = await Message.find({
      starredBy: req.userId,
      deletedFor: { $ne: req.userId },
      deletedForEveryone: { $ne: true },
      group: null,
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate("sender receiver", "username avatar");

    res.json(
      list
        .filter((m) => m.sender && m.receiver)
        .map((m) => {
          const fromMe = String(m.sender._id) === String(req.userId);
          return {
            _id: m._id,
            text: m.attachment?.once
              ? attLabel(m.attachment)
              : m.text || attLabel(m.attachment),
            createdAt: m.createdAt,
            fromMe,
            partner: fromMe ? m.receiver : m.sender,
          };
        })
    );
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/read/:userId  (userId = dost ki id ya group ki id)
router.put("/read/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) {
      return res.status(400).json({ message: "Invalid user" });
    }

    // group
    const g = await memberOf(userId, req.userId);
    if (g) {
      const meU = await User.findById(req.userId).select("privacy");
      const receipts = meU?.privacy?.readReceipts !== false;

      const filter = {
        group: g._id,
        audience: req.userId,
        sender: { $ne: req.userId },
        readBy: { $ne: req.userId },
      };
      const senders = await Message.distinct("sender", filter);

      await Message.updateMany(filter, {
        $addToSet: { readBy: req.userId },
        ...(receipts
          ? { $set: { [`readAt.${req.userId}`]: new Date() } }
          : {}),
      });

      // bhejne walon ke ✓✓ live badlein
      if (receipts) {
        const io = req.app.get("io");
        senders.forEach((s) =>
          io?.to(String(s)).emit("group:receipts", {
            groupIds: [String(g._id)],
          })
        );
      }
      return res.json({ message: "Marked as read" });
    }
    const me = await User.findById(req.userId).select("privacy");
    const showReceipts = me?.privacy?.readReceipts !== false;
    const now = new Date();

    const filter = { sender: userId, receiver: req.userId, read: false };

    await Message.updateMany(
      { ...filter, deliveredAt: null },
      { deliveredAt: now }
    );

    const update = showReceipts
      ? { read: true, delivered: true, seen: true, seenAt: now }
      : { read: true, delivered: true };

    await Message.updateMany(filter, update);

    if (showReceipts && String(userId) !== String(req.userId)) {
      const io = req.app.get("io");
      io?.to(String(userId)).emit("messages:seen", { by: String(req.userId) });
    }

    res.json({ message: "Marked as read" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/messages/forward  { ids: [], to: [] }
router.post("/forward", auth, async (req, res) => {
  try {
    const me = String(req.userId);
    const ids = (Array.isArray(req.body.ids) ? req.body.ids : [])
      .filter(valid)
      .slice(0, 20);
    const targets = [
      ...new Set(
        (Array.isArray(req.body.to) ? req.body.to : []).filter(valid).map(String)
      ),
    ].slice(0, 10);

    if (!ids.length || !targets.length) {
      return res.status(400).json({ message: "Nothing to forward" });
    }

    const originals = await Message.find({ _id: { $in: ids } }).sort({
      createdAt: 1,
    });
    const ok = originals.filter(
      (m) =>
        involved(m, me) &&
        !m.system &&
        !m.deletedForEveryone &&
        !m.attachment?.once &&
        !(m.deletedFor || []).some((u) => String(u) === me)
    );
    if (!ok.length) {
      return res
        .status(400)
        .json({ message: "These messages cannot be forwarded" });
    }

    const meUser = await User.findById(me).select("blocked");
    const io = req.app.get("io");
    const created = [];

    for (const t of targets) {
      const isSelf = t === me;
      if (!isSelf) {
        const other = await User.findById(t).select("blocked");
        if (!other) continue;
        const blocked =
          (meUser?.blocked || []).some((x) => String(x) === t) ||
          other.blocked.some((x) => String(x) === me);
        if (blocked) continue;
      }

      for (const m of ok) {
        const now = new Date();
        const online = !isSelf && !!io?.onlineUsers?.has(t);
        const nm = await Message.create({
          sender: me,
          receiver: t,
          text: m.text,
          attachment: m.attachment
            ? JSON.parse(JSON.stringify(m.attachment))
            : null,
          forwarded: true,
          delivered: isSelf ? true : online,
          deliveredAt: isSelf || online ? now : null,
          read: isSelf,
          seen: isSelf,
          seenAt: isSelf ? now : null,
        });
        if (!isSelf) io?.to(t).emit("message:new", nm.toClient(t));
        created.push(nm.toClient(me));
      }
    }

    res.json({ messages: created });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/messages/:userId -> chat history (dost ya group)
router.get("/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const g = await memberOf(userId, req.userId);
    const query = g
      ? {
          group: g._id,
          audience: req.userId,
          deletedFor: { $ne: req.userId },
        }
      : {
          $or: [
            { sender: req.userId, receiver: userId },
            { sender: userId, receiver: req.userId },
          ],
          group: null,
          deletedFor: { $ne: req.userId },
        };

    // sabse naye 200, phir purane se naya order
    const list = await Message.find(query).sort({ createdAt: -1 }).limit(200);
    res.json(list.reverse().map((m) => m.toClient(req.userId)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/messages/:id/info -> delivered / seen times (1-to-1, sirf sender ke liye)
router.get("/:id/info", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
        if (m && m.group) {
      if (String(m.sender) !== String(req.userId)) {
        return res.status(404).json({ message: "Message not found" });
      }

      const g = await Group.findById(m.group).select("members");
      const current = new Set((g?.members || []).map(String));
      const others = (m.audience || [])
        .map(String)
        .filter((u) => u !== String(m.sender) && current.has(u));

      const users = await User.find({ _id: { $in: others } }).select(
        "username avatar"
      );
      const byId = new Map(users.map((u) => [String(u._id), u]));
      const ra = m.readAt || {};
      const dt = m.deliveredTo || {};

      const pick = (ids, times) =>
        ids
          .filter((i) => byId.has(i))
          .map((i) => ({ user: byId.get(i), at: times ? times[i] : null }));
      const newest = (a, b) => new Date(b.at) - new Date(a.at);

      return res.json({
        group: true,
        createdAt: m.createdAt,
        read: pick(
          others.filter((u) => ra[u]),
          ra
        ).sort(newest),
        delivered: pick(
          others.filter((u) => !ra[u] && dt[u]),
          dt
        ).sort(newest),
        pending: pick(others.filter((u) => !ra[u] && !dt[u])),
      });
    }

    if (!m || m.group || String(m.sender) !== String(req.userId)) {
      return res.status(404).json({ message: "Message not found" });
    }

    res.json({
      createdAt: m.createdAt,
      delivered: m.delivered,
      deliveredAt: m.deliveredAt,
      seen: m.seen,
      seenAt: m.seenAt,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/:id/star (toggle)
router.put("/:id/star", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (!m || !involved(m, req.userId)) {
      return res.status(404).json({ message: "Message not found" });
    }

    const has = m.starredBy.some((u) => String(u) === String(req.userId));
    await Message.updateOne(
      { _id: id },
      has
        ? { $pull: { starredBy: req.userId } }
        : { $addToSet: { starredBy: req.userId } }
    );
    res.json({ starred: !has });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/:id/edit { text }
router.put("/:id/edit", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const text = String(req.body.text || "").trim();
    if (!text || text.length > 2000) {
      return res.status(400).json({ message: "Invalid message text" });
    }

    const m = await Message.findById(id);
    if (!m || String(m.sender) !== String(req.userId) || m.system) {
      return res.status(403).json({ message: "You can edit only your messages" });
    }
    if (m.deletedForEveryone) {
      return res.status(400).json({ message: "Message was deleted" });
    }
    if (Date.now() - new Date(m.createdAt).getTime() > EDIT_WINDOW_MS) {
      return res
        .status(400)
        .json({ message: "You can edit only within 15 minutes" });
    }

    m.text = text;
    m.edited = true;
    await m.save();

    pushTo(req, m, "message:edited", () => ({ id, text }), req.userId);

    res.json(m.toClient(req.userId));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/messages/:id?scope=me|everyone
router.delete("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (!m || !involved(m, req.userId)) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (req.query.scope === "everyone") {
      if (String(m.sender) !== String(req.userId) || m.system) {
        return res
          .status(403)
          .json({ message: "Only the sender can delete for everyone" });
      }
      m.deletedForEveryone = true;
      m.text = "";
      m.starredBy = [];
      m.pinnedUntil = null;
      await m.save();

      pushTo(req, m, "message:deleted", () => ({ id }), req.userId);
    } else {
      await Message.updateOne(
        { _id: id },
        { $addToSet: { deletedFor: req.userId } }
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/messages/:id/open -> view once media sirf ek baar (sirf receiver ke liye)
router.post("/:id/open", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (
      !m ||
      m.group ||
      !m.attachment?.once ||
      m.deletedForEveryone ||
      String(m.receiver) !== String(req.userId)
    ) {
      return res.status(404).json({ message: "Not available" });
    }

    // sirf pehli baar kaam karega
    const r = await Message.updateOne(
      { _id: id, onceOpenedAt: null },
      { $set: { onceOpenedAt: new Date() } }
    );
    if (!r.modifiedCount) {
      return res.status(410).json({ message: "Already opened" });
    }

    req.app.get("io")?.to(String(m.sender)).emit("message:once-opened", { id });

    const a = m.attachment;
    res.json({
      kind: a.kind,
      url: a.url,
      mime: a.mime,
      duration: a.duration,
      text: m.text || "",
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/:id/vote  { option }  (poll mein vote / vote hatao)
router.put("/:id/vote", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (
      !m ||
      !involved(m, req.userId) ||
      m.attachment?.kind !== "poll" ||
      m.deletedForEveryone
    ) {
      return res.status(404).json({ message: "Poll not found" });
    }

    const option = Number(req.body.option);
    const n = m.attachment.poll.options.length;
    if (!Number.isInteger(option) || option < 0 || option >= n) {
      return res.status(400).json({ message: "Invalid option" });
    }

    const cur = [...(m.pollVotes?.[String(req.userId)] || [])];
    let next;
    if (m.attachment.poll.multi) {
      next = cur.includes(option)
        ? cur.filter((x) => x !== option)
        : [...cur, option];
    } else {
      next = cur.includes(option) ? [] : [option];
    }

    await Message.updateOne(
      { _id: id },
      { $set: { [`pollVotes.${req.userId}`]: next } }
    );

    const fresh = await Message.findById(id);
    pushTo(req, fresh, "message:updated", (uid) => fresh.toClient(uid));

    res.json(fresh.toClient(req.userId));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/:id/react  { emoji }  (wahi emoji dobara = hatao, naya = badlo)
router.put("/:id/react", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const emoji = String(req.body.emoji || "").trim();
    if (!emoji || emoji.length > 16) {
      return res.status(400).json({ message: "Invalid reaction" });
    }

    const m = await Message.findById(id);
    if (!m || !involved(m, req.userId) || m.deletedForEveryone || m.system) {
      return res.status(404).json({ message: "Message not found" });
    }

    const me = String(req.userId);
    const cur = m.reactions?.[me];
    await Message.updateOne(
      { _id: id },
      cur === emoji
        ? { $unset: { [`reactions.${me}`]: "" } }
        : { $set: { [`reactions.${me}`]: emoji } }
    );

    const fresh = await Message.findById(id);
    pushTo(req, fresh, "message:updated", (uid) => fresh.toClient(uid));

    res.json(fresh.toClient(me));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/messages/:id/pin  { days: 1 | 7 | 30 }
router.put("/:id/pin", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const days = Number(req.body.days);
    if (![1, 7, 30].includes(days)) {
      return res.status(400).json({ message: "Invalid duration" });
    }

    const m = await Message.findById(id);
    if (
      !m ||
      !involved(m, req.userId) ||
      m.deletedForEveryone ||
      m.system ||
      m.attachment?.once
    ) {
      return res.status(404).json({ message: "Message not found" });
    }

    const me = String(req.userId);
    const partner = String(m.sender) === me ? m.receiver : m.sender;
    const chat = m.group
      ? { group: m.group }
      : {
          $or: [
            { sender: me, receiver: partner },
            { sender: partner, receiver: me },
          ],
        };

    const active = await Message.countDocuments({
      _id: { $ne: id },
      pinnedUntil: { $gt: new Date() },
      deletedForEveryone: { $ne: true },
      ...chat,
    });
    if (active >= 3) {
      return res.status(400).json({ message: "You can pin up to 3 messages" });
    }

    m.pinnedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    await m.save();

    pushTo(req, m, "message:updated", (uid) => m.toClient(uid));

    res.json(m.toClient(me));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/messages/:id/pin
router.delete("/:id/pin", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (!m || !involved(m, req.userId)) {
      return res.status(404).json({ message: "Message not found" });
    }

    m.pinnedUntil = null;
    await m.save();

    pushTo(req, m, "message:updated", (uid) => m.toClient(uid));

    res.json(m.toClient(String(req.userId)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;