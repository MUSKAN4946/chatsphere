const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const auth = require("../middleware/auth");

const router = express.Router();

// GET /api/users?search=abc  -> people list (blocked users hidden)
router.get("/", auth, async (req, res) => {
  try {
    const me = await User.findById(req.userId).select("blocked");
    const q = (req.query.search || "").trim();

    const filter = {
      _id: { $ne: req.userId, $nin: me?.blocked || [] },
      blocked: { $ne: req.userId },
    };

    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.username = { $regex: safe, $options: "i" };
    }

    const users = await User.find(filter)
      .select("username avatar bio createdAt")
      .sort({ username: 1 })
      .limit(30);

    res.json(users);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/users/blocked -> my blocked list
router.get("/blocked", auth, async (req, res) => {
  try {
    const me = await User.findById(req.userId).populate(
      "blocked",
      "username avatar"
    );
    res.json(me?.blocked || []);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/users/block/:id
router.post("/block/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id) || id === req.userId) {
      return res.status(400).json({ message: "Invalid user" });
    }
    await User.findByIdAndUpdate(req.userId, { $addToSet: { blocked: id } });
    res.json({ message: "User blocked" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/users/block/:id
router.delete("/block/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid user" });
    }
    await User.findByIdAndUpdate(req.userId, { $pull: { blocked: id } });
    res.json({ message: "User unblocked" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/users/profile  { username, bio }
router.put("/profile", auth, async (req, res) => {
  try {
    const { username, bio } = req.body;
    const update = {};

    if (typeof bio === "string") update.bio = bio.trim().slice(0, 120);

    if (username !== undefined) {
      const name = String(username).trim().toLowerCase();
      if (name.length < 3) {
        return res
          .status(400)
          .json({ message: "Username must be at least 3 characters" });
      }
      const taken = await User.findOne({
        username: name,
        _id: { $ne: req.userId },
      });
      if (taken) {
        return res.status(400).json({ message: "Username already taken" });
      }
      update.username = name;
    }

    const user = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
    }).select("-password");

    res.json({
      id: user._id,
      username: user.username,
      email: user.email,
      bio: user.bio,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/users/password  { currentPassword, newPassword }
router.put("/password", auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "New password must be at least 6 characters" });
    }

    const user = await User.findById(req.userId);
    const ok = await bcrypt.compare(currentPassword || "", user.password);
    if (!ok) {
      return res.status(400).json({ message: "Current password is wrong" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ message: "Password updated" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/users/account  { password }
router.delete("/account", auth, async (req, res) => {
  try {
    const { password } = req.body;
    const user = await User.findById(req.userId);
    const ok = await bcrypt.compare(password || "", user.password);
    if (!ok) {
      return res.status(400).json({ message: "Password is wrong" });
    }

    await User.updateMany(
      { blocked: req.userId },
      { $pull: { blocked: req.userId } }
    );
    await User.findByIdAndDelete(req.userId);
    res.json({ message: "Account deleted" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});



// PUT /api/users/avatar  { avatar: "data:image/jpeg;base64,..." or "" }
router.put("/avatar", auth, async (req, res) => {
  try {
    const { avatar } = req.body;
    const valid =
      avatar === "" ||
      (typeof avatar === "string" &&
        avatar.startsWith("data:image/") &&
        avatar.length < 300000);

    if (!valid) {
      return res.status(400).json({ message: "Invalid or too large image" });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { avatar },
      { new: true }
    ).select("avatar");

    res.json({ avatar: user.avatar });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});




module.exports = router;