const KINDS = ["image", "video", "audio", "file"];

const isCloudinary = (u) =>
  typeof u === "string" && /^https:\/\/res\.cloudinary\.com\//.test(u);

// client se aayi attachment ko safe banata hai
function sanitizeAttachment(a) {
  if (!a || typeof a !== "object") return null;
  if (!KINDS.includes(a.kind) || !isCloudinary(a.url)) return null;
  return {
    kind: a.kind,
    url: a.url,
    name: String(a.name || "").slice(0, 120),
    size: Number(a.size) || 0,
    mime: String(a.mime || "").slice(0, 60),
    duration: Number(a.duration) || 0,
    voice: !!a.voice,
    // view once sirf photo / video / audio ke liye
    once: !!a.once && a.kind !== "file",
  };
}

// chat list / reply mein dikhne wala chhota naam
function attLabel(a) {
  if (!a) return "";
  const once = a.once ? "① " : "";
  if (a.kind === "image") return `${once}📷 Photo`;
  if (a.kind === "video") return `${once}🎥 Video`;
  if (a.kind === "audio") return `${once}🎤 ${a.voice === false ? "Audio" : "Voice message"}`;
  return `📄 ${a.name || "Document"}`;
}

module.exports = { sanitizeAttachment, attLabel };