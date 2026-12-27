const mongoose = require("mongoose");

const oid = mongoose.Schema.Types.ObjectId;

// har call ka record (history ke liye)
const callSchema = new mongoose.Schema(
  {
    caller: { type: oid, ref: "User", required: true, index: true },
    callee: { type: oid, ref: "User", required: true, index: true },
    video: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        "ringing",
        "answered",
        "declined",
        "missed",
        "cancelled",
        "busy",
      ],
      default: "ringing",
    },
    answeredAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    duration: { type: Number, default: 0 }, // seconds
    hiddenFor: [{ type: oid }], // jisne "clear call log" kiya
  },
  { timestamps: true }
);

module.exports = mongoose.model("Call", callSchema);