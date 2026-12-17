const express = require("express");
const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");
const auth = require("../middleware/auth");
const { attLabel } = require("../utils/attachment");

const router = express.Router();
const EDIT_WINDOW_MS = 15 * 60 * 1000;

const valid = (id) => mongoose.isValidObjectId(id);
const involved = (m, uid) =>
  String(m.sender) === String(uid) || String(m.receiver) === String(uid);

// GET /api/messages/conversations
router.get("/conversations", auth, async (req, res) => {
  try {
    const me = new mongoose.Types.ObjectId(req.userId);

    const rows = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: me }, { receiver: me }],
          deletedFor: { $ne: me },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ["$sender", me] }, "$receiver", "$sender"],
          },
          last: { $first: "$$ROOT" },
          unread: {
            $sum: {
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

// PUT /api/messages/read/:userId
router.put("/read/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) {
      return res.status(400).json({ message: "Invalid user" });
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

// GET /api/messages/:userId -> chat history
router.get("/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const messages = await Message.find({
      $or: [
        { sender: req.userId, receiver: userId },
        { sender: userId, receiver: req.userId },
      ],
      deletedFor: { $ne: req.userId },
    })
      .sort({ createdAt: 1 })
      .limit(200);

    res.json(messages.map((m) => m.toClient(req.userId)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/messages/:id/info -> delivered / seen times (only for sender)
router.get("/:id/info", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid message" });

    const m = await Message.findById(id);
    if (!m || String(m.sender) !== String(req.userId)) {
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
    if (!m || String(m.sender) !== String(req.userId)) {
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

    const io = req.app.get("io");
    if (String(m.receiver) !== String(m.sender)) {
      io?.to(String(m.receiver)).emit("message:edited", { id, text });
    }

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
      if (String(m.sender) !== String(req.userId)) {
        return res
          .status(403)
          .json({ message: "Only the sender can delete for everyone" });
      }
      m.deletedForEveryone = true;
      m.text = "";
      m.starredBy = [];
      await m.save();

      const io = req.app.get("io");
      if (String(m.receiver) !== String(m.sender)) {
        io?.to(String(m.receiver)).emit("message:deleted", { id });
      }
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


module.exports = router;