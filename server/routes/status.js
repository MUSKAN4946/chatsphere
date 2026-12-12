const express = require("express");
const mongoose = require("mongoose");
const Status = require("../models/Status");
const StatusSetting = require("../models/StatusSetting");
const Message = require("../models/Message");
const User = require("../models/User");
const auth = require("../middleware/auth");

const router = express.Router();
const DAY_MS = 24 * 60 * 60 * 1000;
const valid = (id) => mongoose.isValidObjectId(id);
const isCloudinary = (u) =>
  typeof u === "string" && /^https:\/\/res\.cloudinary\.com\//.test(u);

const REACTIONS = ["❤️", "😍", "😂", "😮", "😢", "🙏", "👍", "🔥", "🎉"];

const pub = (s) => ({
  _id: s._id,
  type: s.type,
  text: s.text,
  bg: s.bg,
  font: s.font,
  image: s.image,
  video: s.video,
  trimStart: s.trimStart,
  trimEnd: s.trimEnd,
  fit: s.fit,
  muted: s.muted,
  caption: s.caption,
  createdAt: s.createdAt,
});

const previewOf = (s) =>
  s.type === "text"
    ? `Status: ${s.text.slice(0, 80)}`
    : s.type === "video"
    ? "🎥 Status video"
    : "📷 Status photo";

// block ho toh interact nahi kar sakte
const blockedBetween = async (a, b) => {
  const [ua, ub] = await Promise.all([
    User.findById(a).select("blocked"),
    User.findById(b).select("blocked"),
  ]);
  if (!ub) return { missing: true };
  const blocked =
    (ua?.blocked || []).some((x) => String(x) === String(b)) ||
    ub.blocked.some((x) => String(x) === String(a));
  return { blocked };
};

// POST /api/status  (text / photo)
router.post("/", auth, async (req, res) => {
  try {
    const { type, text, bg, font, image, caption } = req.body;
    const doc = {
      user: req.userId,
      type,
      expiresAt: new Date(Date.now() + DAY_MS),
    };

    if (type === "text") {
      const t = String(text || "").trim();
      if (!t || t.length > 700) {
        return res
          .status(400)
          .json({ message: "Write something (max 700 characters)" });
      }
      doc.text = t;
      doc.bg = String(bg || "s1").slice(0, 20);
      doc.font = String(font || "f2").slice(0, 12);
    } else if (type === "image") {
      if (
        typeof image !== "string" ||
        !image.startsWith("data:image/") ||
        image.length > 800000
      ) {
        return res.status(400).json({ message: "Invalid or too large photo" });
      }
      doc.image = image;
      doc.caption = String(caption || "").trim().slice(0, 200);
    } else {
      return res.status(400).json({ message: "Invalid status type" });
    }

    const s = await Status.create(doc);
    res.status(201).json({ id: s._id });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/status/video  { video, caption, parts: [{start,end}], fit, muted }
router.post("/video", auth, async (req, res) => {
  try {
    const { video, caption, parts, fit, muted } = req.body;

    if (!isCloudinary(video)) {
      return res.status(400).json({ message: "Invalid video link" });
    }
    // ek status = ek hi hissa
    if (!Array.isArray(parts) || parts.length !== 1) {
      return res.status(400).json({ message: "Invalid video range" });
    }

    const start = Number(parts[0].start);
    const end = Number(parts[0].end);
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end - start > 30.5
    ) {
      return res.status(400).json({ message: "Video part must be up to 30 seconds" });
    }

    const s = await Status.create({
      user: req.userId,
      type: "video",
      video,
      caption: String(caption || "").trim().slice(0, 200),
      trimStart: start,
      trimEnd: end,
      fit: fit === "cover" ? "cover" : "contain",
      muted: !!muted,
      expiresAt: new Date(Date.now() + DAY_MS),
    });

    res.status(201).json({ id: s._id });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/status/mine
router.get("/mine", auth, async (req, res) => {
  try {
    const list = await Status.find({
      user: req.userId,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: 1 })
      .populate("viewers.user", "username avatar");

    res.json(
      list.map((s) => ({
        ...pub(s),
        viewers: s.viewers
          .filter((v) => v.user)
          .map((v) => ({
            user: v.user,
            at: v.at,
            reaction: v.reaction || "",
            reactedAt: v.reactedAt || null,
          })),
      }))
    );
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/status/feed
router.get("/feed", auth, async (req, res) => {
  try {
    const me = String(req.userId);
    const [mine, blockedMe, setting, cantSee] = await Promise.all([
      User.findById(me).select("blocked"),
      User.find({ blocked: me }).select("_id"),
      StatusSetting.findOne({ user: me }),
      StatusSetting.find({
        $or: [
          { mode: "except", hiddenFrom: me },
          { mode: { $exists: false }, hiddenFrom: me },
          { mode: "only", onlyWith: { $ne: me } },
        ],
      }).select("user"),
    ]);

    const hidden = [
      ...(mine?.blocked || []).map(String),
      ...blockedMe.map((u) => String(u._id)),
      ...cantSee.map((s) => String(s.user)),
    ];
    const muted = new Set((setting?.muted || []).map(String));

    const list = await Status.find({
      user: { $ne: me, $nin: hidden },
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: 1 })
      .populate("user", "username avatar");

    const groups = new Map();
    list.forEach((s) => {
      if (!s.user) return;
      const key = String(s.user._id);
      if (!groups.has(key)) {
        groups.set(key, { user: s.user, statuses: [] });
      }
      const mineView = s.viewers.find((v) => String(v.user) === me);
      groups.get(key).statuses.push({
        ...pub(s),
        viewed: !!mineView,
        myReaction: mineView?.reaction || "",
      });
    });

    const out = [...groups.values()].map((g) => ({
      ...g,
      latestAt: g.statuses[g.statuses.length - 1].createdAt,
      allViewed: g.statuses.every((x) => x.viewed),
      hidden: muted.has(String(g.user._id)),
    }));
    out.sort((a, b) => new Date(b.latestAt) - new Date(a.latestAt));

    res.json(out);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/status/settings
router.get("/settings", auth, async (req, res) => {
  try {
    const s = await StatusSetting.findOne({ user: req.userId }).populate(
      "hiddenFrom onlyWith",
      "username avatar"
    );
    res.json({
      mode: s?.mode || "all",
      hiddenFrom: s?.hiddenFrom || [],
      onlyWith: s?.onlyWith || [],
      muted: (s?.muted || []).map(String),
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/status/settings/privacy
router.put("/settings/privacy", auth, async (req, res) => {
  try {
    const mode = ["all", "except", "only"].includes(req.body.mode)
      ? req.body.mode
      : null;
    if (!mode) return res.status(400).json({ message: "Invalid privacy mode" });

    const clean = (arr) =>
      Array.isArray(arr)
        ? arr.filter(valid).filter((id) => id !== String(req.userId))
        : [];

    const update = {
      mode,
      hiddenFrom: clean(req.body.hiddenFrom),
      onlyWith: clean(req.body.onlyWith),
    };
    if (mode === "only" && update.onlyWith.length === 0) {
      return res.status(400).json({ message: "Select at least one person" });
    }

    await StatusSetting.findOneAndUpdate(
      { user: req.userId },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/status/mute/:userId
router.put("/mute/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!valid(userId) || typeof req.body.muted !== "boolean") {
      return res.status(400).json({ message: "Invalid request" });
    }
    await StatusSetting.findOneAndUpdate(
      { user: req.userId },
      req.body.muted
        ? { $addToSet: { muted: userId } }
        : { $pull: { muted: userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/status/:id/view
router.post("/:id/view", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid status" });

    const s = await Status.findById(id).select("user expiresAt");
    if (!s || s.expiresAt < new Date()) {
      return res.status(404).json({ message: "Status not found" });
    }

    if (String(s.user) !== String(req.userId)) {
      const now = new Date();
      const r = await Status.updateOne(
        { _id: id, "viewers.user": { $ne: req.userId } },
        { $push: { viewers: { user: req.userId, at: now } } }
      );

      // owner ko live batao
      if (r.modifiedCount) {
        const who = await User.findById(req.userId).select("username avatar");
        req.app.get("io")?.to(String(s.user)).emit("status:viewed", {
          statusId: id,
          user: who,
          at: now,
        });
      }
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/status/:id/react  { emoji }
router.put("/:id/react", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const emoji = String(req.body.emoji || "");
    if (!valid(id) || !REACTIONS.includes(emoji)) {
      return res.status(400).json({ message: "Invalid reaction" });
    }

    const me = String(req.userId);
    const s = await Status.findById(id);
    if (!s || s.expiresAt < new Date()) {
      return res.status(404).json({ message: "Status not found" });
    }
    if (String(s.user) === me) {
      return res
        .status(400)
        .json({ message: "You cannot react to your own status" });
    }

    const b = await blockedBetween(me, s.user);
    if (b.missing) return res.status(404).json({ message: "User not found" });
    if (b.blocked) {
      return res.status(403).json({ message: "You cannot react to this status" });
    }

    const now = new Date();
    const r = await Status.updateOne(
      { _id: id, "viewers.user": me },
      { $set: { "viewers.$.reaction": emoji, "viewers.$.reactedAt": now } }
    );
    if (!r.matchedCount) {
      await Status.updateOne(
        { _id: id },
        {
          $push: {
            viewers: { user: me, at: now, reaction: emoji, reactedAt: now },
          },
        }
      );
    }

    const io = req.app.get("io");
    const who = await User.findById(me).select("username avatar");

    // viewers list mein live
    io?.to(String(s.user)).emit("status:reaction", {
      statusId: id,
      user: who,
      emoji,
      at: now,
    });

    // chat mein bhi message (status ke quote ke saath)
    const ownerOnline = !!io?.onlineUsers?.has(String(s.user));
    const msg = await Message.create({
      sender: me,
      receiver: s.user,
      text: emoji,
      replyTo: {
        id: String(s._id),
        text: previewOf(s),
        sender: String(s.user),
      },
      delivered: ownerOnline,
      deliveredAt: ownerOnline ? now : null,
    });
    io?.to(String(s.user)).emit("message:new", msg.toClient(me));

    res.json({ ok: true, emoji });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/status/:id/react  -> reaction hatao
router.delete("/:id/react", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid status" });

    const me = String(req.userId);
    const s = await Status.findById(id).select("user");
    if (!s) return res.status(404).json({ message: "Status not found" });

    await Status.updateOne(
      { _id: id, "viewers.user": me },
      { $set: { "viewers.$.reaction": "", "viewers.$.reactedAt": null } }
    );

    const who = await User.findById(me).select("username avatar");
    req.app.get("io")?.to(String(s.user)).emit("status:reaction", {
      statusId: id,
      user: who,
      emoji: "",
      at: new Date(),
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/status/:id/reply  { text }
router.post("/:id/reply", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid status" });

    const text = String(req.body.text || "").trim();
    if (!text || text.length > 500) {
      return res.status(400).json({ message: "Invalid reply" });
    }

    const s = await Status.findById(id);
    if (!s || s.expiresAt < new Date()) {
      return res.status(404).json({ message: "Status not found" });
    }
    if (String(s.user) === String(req.userId)) {
      return res
        .status(400)
        .json({ message: "You cannot reply to your own status" });
    }

    const b = await blockedBetween(req.userId, s.user);
    if (b.missing) return res.status(404).json({ message: "User not found" });
    if (b.blocked) {
      return res.status(403).json({ message: "You cannot message this user" });
    }

    const io = req.app.get("io");
    const ownerOnline = !!io?.onlineUsers?.has(String(s.user));
    const now = new Date();

    const msg = await Message.create({
      sender: req.userId,
      receiver: s.user,
      text,
      replyTo: {
        id: String(s._id),
        text: previewOf(s),
        sender: String(s.user),
      },
      delivered: ownerOnline,
      deliveredAt: ownerOnline ? now : null,
    });

    const payload = msg.toClient(req.userId);
    io?.to(String(s.user)).emit("message:new", payload);
    res.status(201).json(payload);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/status/:id
router.delete("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!valid(id)) return res.status(400).json({ message: "Invalid status" });
    const r = await Status.deleteOne({ _id: id, user: req.userId });
    if (!r.deletedCount) {
      return res.status(404).json({ message: "Status not found" });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;