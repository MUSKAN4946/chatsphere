export const chatWallpapers = [
  { id: "plain", label: "Plain", style: {} },
  {
    id: "dots",
    label: "Dots",
    style: {
      backgroundImage: "radial-gradient(var(--line) 1.5px, transparent 1.5px)",
      backgroundSize: "22px 22px",
    },
  },
  {
    id: "grid",
    label: "Grid",
    style: {
      backgroundImage:
        "linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)",
      backgroundSize: "28px 28px",
    },
  },
  {
    id: "aurora",
    label: "Aurora",
    style: {
      backgroundImage:
        "linear-gradient(135deg, color-mix(in srgb, var(--primary) 22%, var(--bg)), color-mix(in srgb, var(--accent) 22%, var(--bg)))",
    },
  },
  {
    id: "blossom",
    label: "Blossom",
    style: {
      backgroundImage:
        "linear-gradient(135deg, #ffd6e0 0%, #ffb3c6 50%, #f78fb3 100%)",
    },
  },
  {
    id: "ocean",
    label: "Ocean",
    style: {
      backgroundImage: "linear-gradient(160deg, #bfe3ff 0%, #7cc4f5 100%)",
    },
  },
  {
    id: "sunset",
    label: "Sunset",
    style: {
      backgroundImage: "linear-gradient(135deg, #ffe0b2 0%, #ff9a8b 100%)",
    },
  },
  {
    id: "lavender",
    label: "Lavender",
    style: {
      backgroundImage: "linear-gradient(135deg, #e6d4ff 0%, #a8c0ff 100%)",
    },
  },
  {
    id: "mint",
    label: "Mint",
    style: {
      backgroundImage: "linear-gradient(135deg, #d9f8c4 0%, #8fe3b0 100%)",
    },
  },
  {
    id: "sunshine",
    label: "Sunshine",
    style: {
      backgroundImage: "linear-gradient(135deg, #fff6b7 0%, #ffd166 100%)",
    },
  },
  {
    id: "cherry",
    label: "Cherry",
    style: {
      backgroundImage: "linear-gradient(135deg, #ffc9c9 0%, #ff8787 100%)",
    },
  },
  {
    id: "midnight",
    label: "Midnight",
    style: {
      backgroundImage:
        "linear-gradient(160deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
    },
  },
];

export const bubbleColors = [
  { name: "Indigo", value: "#4f46e5" },
  { name: "Blue", value: "#2563eb" },
  { name: "Teal", value: "#0d9488" },
  { name: "Green", value: "#16a34a" },
  { name: "Rose", value: "#e11d48" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Gold", value: "#b45309" },
  { name: "Purple", value: "#7c3aed" },
  { name: "Slate", value: "#334155" },
];

// wallpaper + bubble color, ek click mein dono badlenge
export const chatThemes = [
  { id: "blossom", label: "Blossom", wallpaper: "blossom", bubble: "#e11d48" },
  { id: "ocean", label: "Sky blue", wallpaper: "ocean", bubble: "#2563eb" },
  { id: "sunset", label: "Sunset", wallpaper: "sunset", bubble: "#ea580c" },
  { id: "lavender", label: "Lavender", wallpaper: "lavender", bubble: "#7c3aed" },
  { id: "mint", label: "Mint", wallpaper: "mint", bubble: "#16a34a" },
  { id: "sunshine", label: "Sunshine", wallpaper: "sunshine", bubble: "#b45309" },
  { id: "cherry", label: "Cherry", wallpaper: "cherry", bubble: "#dc2626" },
  { id: "midnight", label: "Midnight", wallpaper: "midnight", bubble: "#0d9488" },
  { id: "doodle", label: "Doodle", wallpaper: "dots", bubble: "#4f46e5" },
  { id: "blueprint", label: "Blueprint", wallpaper: "grid", bubble: "#334155" },
];