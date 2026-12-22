const express = require("express");
const mongoose = require("mongoose");
const ChatSetting = require("../models/ChatSetting");
const Message = require("../models/Message");
const Group = require("../models/Group");
const auth = require("../middleware/auth");

const router = express.Router();
const valid = (id) => mongoose.isValidObjectId(id);
const BOOLS = ["muted", "pinned", "archived", "favourite", "listed"];

// dost ki chat ya group: meri taraf se saare messages chhupao
const clearFor = async (me, other) => {
  const isGroup = await Group.exists({ _id: other });
  if (isGroup) {
    return Message.updateMany(
      { group: other, audience: me },
      { $addToSet: { deletedFor: me } }
    );
  }
  return Message.updateMany(
    {
      $or: [
        { sender: me, receiver: other },
        { sender: other, receiver: me },
      ],
    },
    { $addToSet: { deletedFor: me } }
  );
};

// GET /api/chats/settings
router.get("/settings", auth, async (req, res) => {
  try {
    const rows = await ChatSetting.find({ user: req.userId });
    const map = {};
    rows.forEach((r) => {
      map[r.partner] = {
        muted: r.muted,
        pinned: r.pinned,
        archived: r.archived,
        favourite: r.favourite,
        listed: r.listed,
        wallpaper: r.wallpaper,
        bubble: r.bubble,
      };
    });
    res.json(map);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/chats/:userId/settings
router.put("/:userId/settings", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) return res.status(400).json({ message: "Invalid user" });

    const update = {};
    BOOLS.forEach((k) => {
      if (typeof req.body[k] === "boolean") update[k] = req.body[k];
    });
    if (
      typeof req.body.wallpaper === "string" &&
      req.body.wallpaper.length <= 30
    ) {
      update.wallpaper = req.body.wallpaper;
    }
    if (
      typeof req.body.bubble === "string" &&
      (req.body.bubble === "" || /^#[0-9a-fA-F]{6}$/.test(req.body.bubble))
    ) {
      update.bubble = req.body.bubble;
    }

    if (Object.keys(update).length === 0) return res.json({ ok: true });

    await ChatSetting.findOneAndUpdate(
      { user: req.userId, partner: userId },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/chats/:userId/clear
router.post("/:userId/clear", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) return res.status(400).json({ message: "Invalid user" });
    await clearFor(req.userId, userId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/chats/:userId
router.delete("/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId)) return res.status(400).json({ message: "Invalid user" });
    await clearFor(req.userId, userId);
    await ChatSetting.deleteOne({ user: req.userId, partner: userId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;