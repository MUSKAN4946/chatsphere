const express = require("express");
const mongoose = require("mongoose");
const Group = require("../models/Group");
const Message = require("../models/Message");
const User = require("../models/User");
const auth = require("../middleware/auth");

const router = express.Router();
const valid = (id) => mongoose.isValidObjectId(id);
const MAX_MEMBERS = 50;

const idsOf = (g) => g.members.map((m) => String(m._id || m));
const has = (list, id) => list.some((x) => String(x) === String(id));

const load = (id) =>
  Group.findById(id).populate("members", "username avatar");

const shape = (g) => ({
  _id: g._id,
  name: g.name,
  avatar: g.avatar,
  createdBy: String(g.createdBy),
  admins: g.admins.map(String),
  members: g.members.map((m) => ({
    _id: String(m._id),
    username: m.username,
    avatar: m.avatar,
  })),
});

const emitTo = (req, ids, event, data) => {
  const io = req.app.get("io");
  ids.forEach((id) => io?.to(String(id)).emit(event, data));
};

// group ke andar beech wali system line ("friend1 added friend3")
const system = async (req, g, actorId, text) => {
  const ids = idsOf(g);
  const msg = await Message.create({
    sender: actorId,
    receiver: g._id,
    group: g._id,
    audience: ids,
    readBy: ids,
    text,
    system: true,
    delivered: true,
  });
  const io = req.app.get("io");
  ids.forEach((id) => io?.to(id).emit("message:new", msg.toClient(id)));
};

// group milna + member hona zaroori
const getGroup = async (req, res) => {
  const { id } = req.params;
  if (!valid(id)) {
    res.status(400).json({ message: "Invalid group" });
    return null;
  }
  const g = await Group.findById(id);
  if (!g || !has(g.members, req.userId)) {
    res.status(404).json({ message: "Group not found" });
    return null;
  }
  return g;
};

const needAdmin = (g, req, res) => {
  if (!has(g.admins, req.userId)) {
    res.status(403).json({ message: "Only admins can do this" });
    return false;
  }
  return true;
};

const cleanAvatar = (a) =>
  typeof a === "string" && a.startsWith("data:image/") && a.length < 300000
    ? a
    : null;

// GET /api/groups -> meri groups
router.get("/", auth, async (req, res) => {
  try {
    const list = await Group.find({ members: req.userId })
      .populate("members", "username avatar")
      .sort({ updatedAt: -1 });
    res.json(list.map(shape));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/groups  { name, memberIds, avatar }
router.post("/", auth, async (req, res) => {
  try {
    const me = String(req.userId);
    const name = String(req.body.name || "").trim().slice(0, 40);
    if (!name) {
      return res.status(400).json({ message: "Group name is required" });
    }

    const wanted = [
      ...new Set(
        (Array.isArray(req.body.memberIds) ? req.body.memberIds : [])
          .filter(valid)
          .map(String)
      ),
    ].filter((id) => id !== me);

    const found = await User.find({ _id: { $in: wanted } }).select("_id");
    const members = [me, ...found.map((u) => String(u._id))];

    if (members.length < 2) {
      return res.status(400).json({ message: "Add at least one member" });
    }
    if (members.length > MAX_MEMBERS) {
      return res
        .status(400)
        .json({ message: `A group can have up to ${MAX_MEMBERS} members` });
    }

    const g = await Group.create({
      name,
      avatar: cleanAvatar(req.body.avatar) || "",
      members,
      admins: [me],
      createdBy: me,
    });

    const actor = await User.findById(me).select("username");
    await system(req, g, me, `${actor.username} created group "${name}"`);
    emitTo(req, members, "group:updated", { groupId: String(g._id) });

    res.status(201).json(shape(await load(g._id)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/groups/:id  { name?, avatar? }  (admin)
router.put("/:id", auth, async (req, res) => {
  try {
    const g = await getGroup(req, res);
    if (!g || !needAdmin(g, req, res)) return;

    const me = String(req.userId);
    let renamed = false;

    if (typeof req.body.name === "string") {
      const name = req.body.name.trim().slice(0, 40);
      if (!name) {
        return res.status(400).json({ message: "Group name is required" });
      }
      renamed = name !== g.name;
      g.name = name;
    }
    if (req.body.avatar === "") g.avatar = "";
    else if (req.body.avatar !== undefined) {
      const a = cleanAvatar(req.body.avatar);
      if (!a) return res.status(400).json({ message: "Invalid photo" });
      g.avatar = a;
    }
    await g.save();

    if (renamed) {
      const actor = await User.findById(me).select("username");
      await system(
        req,
        g,
        me,
        `${actor.username} changed the group name to "${g.name}"`
      );
    }
    emitTo(req, idsOf(g), "group:updated", { groupId: String(g._id) });

    res.json(shape(await load(g._id)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/groups/:id/members  { ids: [] }  (admin)
router.post("/:id/members", auth, async (req, res) => {
  try {
    const g = await getGroup(req, res);
    if (!g || !needAdmin(g, req, res)) return;

    const me = String(req.userId);
    const wanted = [
      ...new Set(
        (Array.isArray(req.body.ids) ? req.body.ids : []).filter(valid).map(String)
      ),
    ].filter((id) => !has(g.members, id));

    const found = await User.find({ _id: { $in: wanted } }).select(
      "_id username"
    );
    if (!found.length) {
      return res.status(400).json({ message: "No new members to add" });
    }
    if (g.members.length + found.length > MAX_MEMBERS) {
      return res
        .status(400)
        .json({ message: `A group can have up to ${MAX_MEMBERS} members` });
    }

    g.members.push(...found.map((u) => u._id));
    await g.save();

    const actor = await User.findById(me).select("username");
    await system(
      req,
      g,
      me,
      `${actor.username} added ${found.map((u) => u.username).join(", ")}`
    );
    emitTo(req, idsOf(g), "group:updated", { groupId: String(g._id) });

    res.json(shape(await load(g._id)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/groups/:id/members/:uid  (admin)
router.delete("/:id/members/:uid", auth, async (req, res) => {
  try {
    const g = await getGroup(req, res);
    if (!g || !needAdmin(g, req, res)) return;

    const me = String(req.userId);
    const target = req.params.uid;

    if (!valid(target) || !has(g.members, target)) {
      return res.status(404).json({ message: "Member not found" });
    }
    if (target === me) {
      return res.status(400).json({ message: "Use Leave group instead" });
    }
    if (String(g.createdBy) === target) {
      return res.status(403).json({ message: "The group creator cannot be removed" });
    }
    if (has(g.admins, target) && String(g.createdBy) !== me) {
      return res
        .status(403)
        .json({ message: "Only the creator can remove an admin" });
    }

    const [actor, gone] = await Promise.all([
      User.findById(me).select("username"),
      User.findById(target).select("username"),
    ]);

    g.members = g.members.filter((m) => String(m) !== target);
    g.admins = g.admins.filter((m) => String(m) !== target);
    await g.save();

    await system(req, g, me, `${actor.username} removed ${gone?.username || "a member"}`);
    emitTo(req, [target], "group:removed", { groupId: String(g._id) });
    emitTo(req, idsOf(g), "group:updated", { groupId: String(g._id) });

    res.json(shape(await load(g._id)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/groups/:id/admins/:uid  { admin: true|false }  (admin)
router.put("/:id/admins/:uid", auth, async (req, res) => {
  try {
    const g = await getGroup(req, res);
    if (!g || !needAdmin(g, req, res)) return;

    const target = req.params.uid;
    if (!valid(target) || !has(g.members, target)) {
      return res.status(404).json({ message: "Member not found" });
    }
    if (typeof req.body.admin !== "boolean") {
      return res.status(400).json({ message: "Invalid request" });
    }

    if (req.body.admin) {
      if (!has(g.admins, target)) g.admins.push(target);
    } else {
      if (String(g.createdBy) === target) {
        return res
          .status(403)
          .json({ message: "The group creator is always an admin" });
      }
      g.admins = g.admins.filter((m) => String(m) !== target);
    }
    await g.save();

    emitTo(req, idsOf(g), "group:updated", { groupId: String(g._id) });
    res.json(shape(await load(g._id)));
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/groups/:id/leave
router.post("/:id/leave", auth, async (req, res) => {
  try {
    const g = await getGroup(req, res);
    if (!g) return;

    const me = String(req.userId);
    const remaining = g.members.filter((m) => String(m) !== me);

    // aakhri banda gaya toh group khatam
    if (!remaining.length) {
      await Group.deleteOne({ _id: g._id });
      emitTo(req, [me], "group:removed", { groupId: String(g._id) });
      return res.json({ ok: true });
    }

    g.members = remaining;
    g.admins = g.admins.filter((m) => String(m) !== me);
    if (!g.admins.length) g.admins = [remaining[0]];
    await g.save();

    const actor = await User.findById(me).select("username");
    await system(req, g, me, `${actor.username} left`);
    emitTo(req, [me], "group:removed", { groupId: String(g._id) });
    emitTo(req, idsOf(g), "group:updated", { groupId: String(g._id) });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;