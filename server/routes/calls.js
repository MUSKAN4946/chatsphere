const express = require("express");
const Call = require("../models/Call");
const auth = require("../middleware/auth");

const router = express.Router();

const STUN = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

let cache = { at: 0, list: [] };

// GET /api/calls/ice -> WebRTC ke liye STUN (aur agar set ho toh TURN) servers
router.get("/ice", auth, async (req, res) => {
  const iceServers = [...STUN];
  const { METERED_DOMAIN, METERED_API_KEY } = process.env;

  if (METERED_DOMAIN && METERED_API_KEY) {
    try {
      if (Date.now() - cache.at > 10 * 60 * 1000) {
        const r = await fetch(
          `https://${METERED_DOMAIN}/api/v1/turn/credentials?apiKey=${METERED_API_KEY}`
        );
        if (r.ok) {
          const list = await r.json();
          if (Array.isArray(list)) cache = { at: Date.now(), list };
        }
      }
      iceServers.push(...cache.list);
    } catch {
      /* TURN nahi mila toh sirf STUN chalega */
    }
  }

  res.json({ iceServers });
});

// GET /api/calls -> meri recent calls
router.get("/", auth, async (req, res) => {
  try {
    const me = String(req.userId);

    const list = await Call.find({
      $or: [{ caller: me }, { callee: me }],
      hiddenFor: { $ne: me },
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("caller callee", "username avatar");

    const peers = {};
    const calls = [];

    for (const c of list) {
      if (!c.caller || !c.callee) continue;
      const out = String(c.caller._id) === me;
      // busy call samne wale ko pata hi nahi chali
      if (!out && c.status === "busy") continue;

      const peer = out ? c.callee : c.caller;
      peers[String(peer._id)] = {
        _id: String(peer._id),
        username: peer.username,
        avatar: peer.avatar,
      };

      calls.push({
        _id: c._id,
        dir: out ? "out" : "in",
        peerId: String(peer._id),
        video: c.video,
        // server beech mein band hua toh "ringing" reh jata hai, use missed maano
        status: c.status === "ringing" ? "missed" : c.status,
        createdAt: c.createdAt,
        duration: c.duration || 0,
      });
    }

    res.json({ peers, calls });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/calls -> call log saaf (sirf meri taraf se)
router.delete("/", auth, async (req, res) => {
  try {
    const me = String(req.userId);
    await Call.updateMany(
      { $or: [{ caller: me }, { callee: me }] },
      { $addToSet: { hiddenFor: me } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;