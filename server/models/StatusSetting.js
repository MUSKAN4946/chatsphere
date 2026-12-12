const mongoose = require("mongoose");

const statusSettingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    // all = sab, except = in logon ko chhodke, only = sirf in logon ko
    mode: { type: String, enum: ["all", "except", "only"], default: "all" },
    hiddenFrom: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    onlyWith: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // jinke status maine "Hide" kiye
    muted: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("StatusSetting", statusSettingSchema);