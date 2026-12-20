const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    text: { type: String, default: "", trim: true, maxlength: 2000 },
    clientId: { type: String, default: "", index: true },
    attachment: { type: mongoose.Schema.Types.Mixed, default: null },
    pollVotes: { type: mongoose.Schema.Types.Mixed, default: {} },
    reactions: { type: mongoose.Schema.Types.Mixed, default: {} },
    pinnedUntil: { type: Date, default: null },
    forwarded: { type: Boolean, default: false },
    onceOpenedAt: { type: Date, default: null },
    delivered: { type: Boolean, default: false },
    read: { type: Boolean, default: false },
    seen: { type: Boolean, default: false },
    deliveredAt: { type: Date, default: null },
    seenAt: { type: Date, default: null },
    replyTo: { type: mongoose.Schema.Types.Mixed, default: null },
    edited: { type: Boolean, default: false },
    deletedForEveryone: { type: Boolean, default: false },
    deletedFor: [{ type: mongoose.Schema.Types.ObjectId }],
    starredBy: [{ type: mongoose.Schema.Types.ObjectId }],
  },
  { timestamps: true }
);

messageSchema.methods.toClient = function (me) {
  const o = this.toObject();
  const starred = (o.starredBy || []).some((id) => String(id) === String(me));

  // view once: link aur caption dono client ko nahi jaate (open route se milte hain)
  if (o.attachment?.once) {
    o.attachment = {
      kind: o.attachment.kind,
      once: true,
      opened: !!o.onceOpenedAt,
      voice: !!o.attachment.voice,
      duration: o.attachment.duration || 0,
    };
    o.text = "";
  }

  // poll: har option ke votes aur mere votes
  if (o.attachment?.kind === "poll") {
    const votes = o.pollVotes || {};
    const counts = o.attachment.poll.options.map(() => 0);
    Object.values(votes).forEach((arr) =>
      (arr || []).forEach((i) => {
        if (counts[i] !== undefined) counts[i] += 1;
      })
    );
    o.attachment = {
      ...o.attachment,
      poll: {
        ...o.attachment.poll,
        counts,
        mine: votes[String(me)] || [],
        voters: Object.values(votes).filter((a) => (a || []).length).length,
      },
    };
  }

  // reactions: emoji ke hisaab se group
  const grouped = {};
  Object.entries(o.reactions || {}).forEach(([uid, emoji]) => {
    if (!emoji) return;
    if (!grouped[emoji]) grouped[emoji] = { emoji, count: 0, mine: false };
    grouped[emoji].count += 1;
    if (String(uid) === String(me)) grouped[emoji].mine = true;
  });
  o.reactions = Object.values(grouped);

  delete o.pollVotes;
  delete o.onceOpenedAt;
  delete o.starredBy;
  delete o.deletedFor;
  delete o.__v;
  return JSON.parse(JSON.stringify({ ...o, starred }));
};

module.exports = mongoose.model("Message", messageSchema);