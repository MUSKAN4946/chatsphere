const express = require("express");
const User = require("../models/User");
const auth = require("../middleware/auth");

const router = express.Router();

// PUT /api/presence/privacy  { showOnline, showLastSeen, readReceipts }
router.put("/privacy", auth, async (req, res) => {
  try {
    const keys = ["showOnline", "showLastSeen", "readReceipts"];
    const update = {};
    keys.forEach((k) => {
      if (typeof req.body[k] === "boolean") update[`privacy.${k}`] = req.body[k];
    });

    const before = await User.findById(req.userId).select("privacy");
    const after = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
    }).select("privacy");

    const io = req.app.get("io");
    const changedOnline =
      typeof req.body.showOnline === "boolean" &&
      before?.privacy?.showOnline !== after?.privacy?.showOnline;

    if (io && changedOnline && io.onlineUsers?.has(String(req.userId))) {
      io.emit("presence", {
        userId: String(req.userId),
        online: after.privacy.showOnline !== false,
        lastSeen: null,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/presence/lastseen -> { userId: date | null }
router.get("/lastseen", auth, async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.userId } })
      .select("lastSeen privacy")
      .limit(500);

    const map = {};
    users.forEach((u) => {
      map[u._id] =
        u.privacy?.showLastSeen === false ? null : u.lastSeen || null;
    });
    res.json(map);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;