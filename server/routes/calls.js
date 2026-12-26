const express = require("express");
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

module.exports = router;