const mongoose = require("mongoose");

const CLOUD_KINDS = ["image", "video", "audio", "file", "sticker"];

const isCloudinary = (u) =>
  typeof u === "string" && /^https:\/\/res\.cloudinary\.com\//.test(u);

// client se aayi attachment ko safe banata hai
function sanitizeAttachment(a) {
  if (!a || typeof a !== "object") return null;

  // contact card
  if (a.kind === "contact") {
    const c = a.contact || {};
    if (!mongoose.isValidObjectId(c.id)) return null;
    return {
      kind: "contact",
      contact: {
        id: String(c.id),
        username: String(c.username || "").slice(0, 40),
      },
    };
  }

  // poll
  if (a.kind === "poll") {
    const p = a.poll || {};
    const question = String(p.question || "").trim().slice(0, 200);
    const options = (Array.isArray(p.options) ? p.options : [])
      .map((o) => String(o || "").trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 6);
    if (!question || options.length < 2) return null;
    return { kind: "poll", poll: { question, options, multi: !!p.multi } };
  }

  // photo / video / audio / document / sticker (Cloudinary link ke saath)
  if (!CLOUD_KINDS.includes(a.kind) || !isCloudinary(a.url)) return null;
  return {
    kind: a.kind,
    url: a.url,
    name: String(a.name || "").slice(0, 120),
    size: Number(a.size) || 0,
    mime: String(a.mime || "").slice(0, 60),
    duration: Number(a.duration) || 0,
    voice: !!a.voice,
    // view once sirf photo / video / audio ke liye
    once: !!a.once && ["image", "video", "audio"].includes(a.kind),
  };
}

// chat list / reply mein dikhne wala chhota naam
function attLabel(a) {
  if (!a) return "";
  const once = a.once ? "① " : "";
  if (a.kind === "image") return `${once}📷 Photo`;
  if (a.kind === "video") return `${once}🎥 Video`;
  if (a.kind === "audio") {
    return `${once}🎤 ${a.voice === false ? "Audio" : "Voice message"}`;
  }
  if (a.kind === "sticker") return "✨ Sticker";
  if (a.kind === "poll") return `📊 ${a.poll?.question || "Poll"}`;
  if (a.kind === "contact") return `👤 ${a.contact?.username || "Contact"}`;
  return `📄 ${a.name || "Document"}`;
}

module.exports = { sanitizeAttachment, attLabel };