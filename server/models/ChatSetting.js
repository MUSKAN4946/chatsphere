const mongoose = require("mongoose");

const chatSettingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    partner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    muted: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false },
    archived: { type: Boolean, default: false },
    favourite: { type: Boolean, default: false },
    listed: { type: Boolean, default: false },
    wallpaper: { type: String, default: "" },
    bubble: { type: String, default: "" },
  },
  { timestamps: true }
);

chatSettingSchema.index({ user: 1, partner: 1 }, { unique: true });

module.exports = mongoose.model("ChatSetting", chatSettingSchema);