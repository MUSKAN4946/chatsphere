const express = require("express");
const mongoose = require("mongoose");
const Message = require("../models/Message");
const auth = require("../middleware/auth");

const router = express.Router();

// GET /api/messages/conversations -> last message + unread count per person
router.get("/conversations", auth, async (req, res) => {
  try {
    const me = new mongoose.Types.ObjectId(req.userId);

    const rows = await Message.aggregate([
      { $match: { $or: [{ sender: me }, { receiver: me }] } },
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
          text: r.last.text,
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

// PUT /api/messages/read/:userId -> mark their messages as read
router.put("/read/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user" });
    }
    await Message.updateMany(
      { sender: userId, receiver: req.userId, read: false },
      { read: true }
    );
    res.json({ message: "Marked as read" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/messages/:userId -> chat history with that person
router.get("/:userId", auth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const messages = await Message.find({
      $or: [
        { sender: req.userId, receiver: userId },
        { sender: userId, receiver: req.userId },
      ],
    })
      .sort({ createdAt: 1 })
      .limit(200);

    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;