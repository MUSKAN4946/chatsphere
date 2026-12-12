const mongoose = require("mongoose");

const statusSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, enum: ["text", "image", "video"], required: true },
    text: { type: String, default: "", maxlength: 700 },
    bg: { type: String, default: "g1", maxlength: 20 },
    font: { type: String, default: "f1", maxlength: 12 },
    image: { type: String, default: "" },
    video: { type: String, default: "" },
    // video ka kaun sa hissa dikhana hai (second mein)
    trimStart: { type: Number, default: 0 },
    trimEnd: { type: Number, default: 0 },
    fit: { type: String, enum: ["cover", "contain"], default: "contain" },
    muted: { type: Boolean, default: false },
    caption: { type: String, default: "", maxlength: 200 },
    viewers: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
        reaction: { type: String, default: "" },
        reactedAt: { type: Date, default: null },
        _id: false,
      },
    ],
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Status", statusSchema);