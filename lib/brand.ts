// From the Zinga's visual identity guide.
export const BRAND_COLORS = [
  { name: "Deep Shade", hex: "#0A1621", rgb: "10, 22, 33", cmyk: "85, 73, 58, 74", role: "Primary dark background" },
  { name: "Warm Gold", hex: "#B08D57", rgb: "176, 141, 87", cmyk: "20, 35, 65, 10", role: "Signature accent: logo mark, buttons" },
  { name: "Patina Green", hex: "#2F5D5B", rgb: "47, 93, 91", cmyk: "49, 0, 2, 64", role: "Secondary cool neutral" },
  { name: "Storm Cloud", hex: "#3F5563", rgb: "63, 85, 99", cmyk: "75, 58, 46, 26", role: "Supporting dark tone" },
  { name: "Ocean Slate", hex: "#798998", rgb: "121, 137, 152", cmyk: "57, 40, 31, 2", role: "Mid-range cool neutral" },
  { name: "Architectural Gray", hex: "#A2ABB9", rgb: "162, 171, 185", cmyk: "38, 27, 19, 0", role: "Subtle neutral support" },
  { name: "Tungsten", hex: "#F9A870", rgb: "249, 168, 112", cmyk: "0, 40, 60, 0", role: "Warm mid-tone accent" },
  { name: "Daylight", hex: "#FAEEE4", rgb: "250, 238, 228", cmyk: "1, 5, 8, 0", role: "Warm light background" },
  { name: "Sanctuary White", hex: "#FDF9FD", rgb: "253, 249, 253", cmyk: "0, 2, 0, 0", role: "Clean white space" },
];

// The words of the brand guide. The Brand page shows them, and Ask the hub answers from them.

export const LOGO_RULE =
  "Use the gold mark on Deep Shade whenever you can. On light backgrounds, use the dark wordmark. Leave clear space around it, and never stretch, recolor or add effects.";
export const LOGO_FILES = "PNG for screens and documents. SVG for websites. EPS or AI for printers, sign shops and embroidery.";
export const COLOR_RULE = "Use CMYK values for print and RGB or hex for screens.";
export const TYPE_RULE =
  "Headlines are always Essonnes. Everything else is Alfabet. If you don\u2019t have the brand fonts installed, Georgia and Arial are acceptable substitutes for documents.";
export const VOICE_RULE = "The calm expert who understands how a home behaves. Start with what the homeowner notices, then say what changes. Recommend; don\u2019t just describe.";
export const VOICE_PAIRS = [
  { good: "Cut glare in the west-facing family room without darkening it.", weak: "Deliver a seamless shading solution." },
  { good: "Make the patio usable when bugs and heat would normally send you inside.", weak: "Transform your outdoor lifestyle." },
];
export const WORDS_TO_USE = [
  "Room, patio, morning light, afternoon glare, privacy, comfort, season",
  "Expertly shaded, better light, less glare, inside and out",
  "Use the patio more often, planned around how you live",
];
export const WORDS_TO_SKIP = [
  "Seamless, elevated, transform, luxury, white-glove, best-in-class",
  "Outdoor oasis, touch of a button, style and function",
  "Price-led or discount language",
];
