/*
 * Love Carousel - Defaults, Ready Themes & Schema Helpers
 * Works offline even if Firebase is unreachable.
 */

export const MAX_SLIDES = 30;
export const MIN_SLIDES = 1;

export const FONT_OPTIONS = [
  { label: "Playfair Display (Serif)", value: "Playfair Display" },
  { label: "Cormorant Garamond (Romantic)", value: "Cormorant Garamond" },
  { label: "Great Vibes (Script)", value: "Great Vibes" },
  { label: "Dancing Script (Handwritten)", value: "Dancing Script" },
  { label: "Roboto (Clean Sans)", value: "Roboto" },
  { label: "Poppins (Modern Sans)", value: "Poppins" },
  { label: "Lora (Warm Serif)", value: "Lora" },
  { label: "Inter (Minimal Sans)", value: "Inter" }
];

export const READY_THEMES = {
  midnight: {
    name: "Midnight",
    bg1: "#000000",
    bg2: "#220033",
    text: "#ffffff",
    highlight: "#ff2e88",
    snowColor: "#f0abfc"
  },
  rose: {
    name: "Rose",
    bg1: "#1a0414",
    bg2: "#4a0b2c",
    text: "#fff1f5",
    highlight: "#ff4da6",
    snowColor: "#fbcfe8"
  },
  lavender: {
    name: "Lavender",
    bg1: "#160a2c",
    bg2: "#3b1d6a",
    text: "#f5f3ff",
    highlight: "#d946ef",
    snowColor: "#e9d5ff"
  }
};

export const DEFAULT_SITE_DATA = {
  general: {
    tabTitle: "Love Carousel",
    headerText: "This is for you",
    name: "My Love",
    emoji: "💖",
    faviconUrl: "",
    defaultTheme: "dark"
  },
  slides: [
    { id: "slide-1", imageUrl: "https://i.postimg.cc/nzLdFPH2/img_1.jpg", publicId: "", caption: "Hi 👋", alt: "A lovely picture 1", visible: true },
    { id: "slide-2", imageUrl: "https://i.postimg.cc/bJv6yBzR/img_2.jpg", publicId: "", caption: "I want to tell you Something 😍", alt: "A lovely picture 2", visible: true },
    { id: "slide-3", imageUrl: "https://i.postimg.cc/JnhTr21N/img_4.jpg", publicId: "", caption: "Please Keep Dragging 😊", alt: "A lovely picture 3", visible: true },
    { id: "slide-4", imageUrl: "https://i.postimg.cc/50tP4RxS/img_5.jpg", publicId: "", caption: "You are Amazing 🤩", alt: "A lovely picture 4", visible: true },
    { id: "slide-5", imageUrl: "https://i.postimg.cc/4d38fSJb/img_3.jpg", publicId: "", caption: "Most Beautiful Person on Earth 💯", alt: "A lovely picture 5", visible: true },
    { id: "slide-6", imageUrl: "https://i.postimg.cc/Y9SXrspG/img_7.jpg", publicId: "", caption: "And Cutest 🎀", alt: "A lovely picture 6", visible: true },
    { id: "slide-7", imageUrl: "https://i.postimg.cc/d06HKYKm/img_9.jpg", publicId: "", caption: "And Since I met You 😗", alt: "A lovely picture 7", visible: true },
    { id: "slide-8", imageUrl: "https://i.postimg.cc/bJv6yBzZ/img_8.jpg", publicId: "", caption: "I feel very Lucky Everyday 😇", alt: "A lovely picture 8", visible: true },
    { id: "slide-9", imageUrl: "https://i.postimg.cc/V6N7fVYS/img_10.jpg", publicId: "", caption: "Abhi tak jo bhi galtiyan ki hai uske liye 100 times sorry… tum meri sabse khubsurat wajah ho 🥰", alt: "A lovely picture 9", visible: true },
    { id: "slide-10", imageUrl: "https://i.postimg.cc/qR7mJ5kn/img_6.jpg", publicId: "", caption: "I Love You ❤️", alt: "A lovely picture 10", visible: true }
  ],
  song: {
    url: "song.mp3",
    publicId: "",
    title: "Our Song",
    showTitle: false,
    volume: 0.7,
    loop: true,
    playText: "Play Music",
    pauseText: "Pause Music"
  },
  birthday: {
    enabled: true,
    title: "Will You Be Mine? 💖",
    message: "Jab se tum meri zindagi mein aayi ho, har din pehle se zyada khubsurat lagta hai. Tumhari hassi meri sabse favourite cheez hai. Main zyada bade waade nahi karta, bas itna chahta hoon ki har khushi aur har mushkil mein mera haath hamesha tumhare haath mein ho. Will you be mine forever? ❤️",
    delaySec: 5,
    triggerSlideId: "last",
    closeText: "Close",
    yesText: "Yes! 💕",
    yesReply: "Yay! You just made me the happiest person alive! I Love You Forever ❤️✨"
  },
  footer: {
    text: "Made with ❤️ just for",
    name: "You",
    visible: true
  },
  theme: {
    light: { bg1: "#f5eefc", bg2: "#e9d8ff", text: "#3b0764", highlight: "#c026d3" },
    dark: { bg1: "#000000", bg2: "#220033", text: "#ffffff", highlight: "#ff2e88" },
    headingFont: "Playfair Display",
    bodyFont: "Roboto",
    captionSize: 24
  },
  effects: {
    snow: { on: true, rate: 150, color: "#f0abfc" },
    hearts: { on: true, emoji: "❤️", count: 5 },
    shake: true,
    fireworks: { on: true, durationSec: 20 }
  },
  extra: {
    menuTitle: "Our Little World",
    menuLinks: [],
    countdown: {
      enabled: false,
      unlockAt: "",
      title: "A Special Surprise Awaits",
      message: "Come back when the timer hits zero!"
    }
  },
  updatedAt: null
};

export function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function isSafeUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("./") || !trimmed.includes(":")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function optimizeCloudinaryUrl(url, width = 600) {
  if (typeof url !== "string" || !url.includes("res.cloudinary.com")) return url;
  const marker = "/image/upload/";
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  const after = url.slice(idx + marker.length);
  if (after.startsWith("f_auto") || after.startsWith("q_auto")) return url;
  return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_${width}/${after}`;
}

function mergeObject(base, override) {
  if (!override || typeof override !== "object" || Array.isArray(override)) return base;
  const result = { ...base };
  for (const key of Object.keys(base)) {
    if (Object.prototype.hasOwnProperty.call(override, key) && override[key] !== undefined && override[key] !== null) {
      if (typeof base[key] === "object" && base[key] !== null && !Array.isArray(base[key]) && typeof override[key] === "object" && override[key] !== null && !Array.isArray(override[key])) {
        result[key] = mergeObject(base[key], override[key]);
      } else {
        result[key] = override[key];
      }
    }
  }
  return result;
}

export function normalizeSiteData(raw) {
  const base = cloneData(DEFAULT_SITE_DATA);
  if (!raw || typeof raw !== "object") return base;
  const merged = mergeObject(base, raw);

  if (Array.isArray(raw.slides) && raw.slides.length > 0) {
    merged.slides = raw.slides.slice(0, MAX_SLIDES).map((s, idx) => ({
      id: typeof s?.id === "string" && s.id.trim() ? s.id.trim() : `slide-${idx + 1}`,
      imageUrl: typeof s?.imageUrl === "string" ? s.imageUrl.trim() : "",
      publicId: typeof s?.publicId === "string" ? s.publicId.trim() : "",
      caption: typeof s?.caption === "string" ? s.caption : "",
      alt: typeof s?.alt === "string" ? s.alt : `Slide ${idx + 1}`,
      visible: s?.visible !== false
    }));
  }

  if (Array.isArray(raw.extra?.menuLinks)) {
    merged.extra.menuLinks = raw.extra.menuLinks
      .filter((l) => l && typeof l.label === "string" && typeof l.url === "string")
      .map((l, idx) => ({
        id: typeof l.id === "string" && l.id ? l.id : `link-${idx + 1}`,
        label: l.label.trim(),
        url: l.url.trim()
      }));
  }

  merged.song.volume = Math.max(0, Math.min(1, Number(merged.song.volume ?? 0.7)));
  merged.birthday.delaySec = Math.max(0, Math.min(60, Number(merged.birthday.delaySec ?? 5)));
  merged.effects.snow.rate = Math.max(40, Math.min(1000, Number(merged.effects.snow.rate ?? 150)));
  merged.effects.hearts.count = Math.max(1, Math.min(20, Number(merged.effects.hearts.count ?? 5)));
  merged.effects.fireworks.durationSec = Math.max(3, Math.min(60, Number(merged.effects.fireworks.durationSec ?? 20)));
  merged.theme.captionSize = Math.max(14, Math.min(34, Number(merged.theme.captionSize ?? 24)));
  merged.updatedAt = raw.updatedAt ?? null;
  return merged;
}

export function generateId(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
