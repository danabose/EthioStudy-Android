export interface ModelSpec {
  key: string;
  name: string;
  persona: string;
  accent: string;
  filename: string;
  url: string;
  sizeMB: number;
  sizeLabel: string;
}

export const MODEL_REGISTRY: ModelSpec[] = [
  {
    key: "hakim-0.5b",
    name: "1. Hakim (0.5B) — Fast",
    persona: "Lightning Mode • Best for 4 GB RAM phones & quick answers",
    accent: "#16a34a",
    filename: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    sizeMB: 491,
    sizeLabel: "~491 MB",
  },
  {
    key: "hakim-0.6b",
    name: "2. Hakim (0.6B) — Think",
    persona: "Deep Thinker • Step-by-step reasoning for Physics & Math",
    accent: "#7c3aed",
    filename: "Qwen3-0.6B-Q4_K_M.gguf",
    url: "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf",
    sizeMB: 409,
    sizeLabel: "~409 MB",
  },
  {
    key: "hakim-1.5b",
    name: "3. Hakim (1.5B) — Balanced",
    persona: "Balanced Scholar • Stronger English & Amharic (6 GB+ RAM)",
    accent: "#2563eb",
    filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
    sizeMB: 1120,
    sizeLabel: "~1.1 GB",
  },
  {
    key: "hakim-3b",
    name: "4. Hakim (3B) — Pro",
    persona: "Pro Tier • Flagship phones (8 GB+ RAM only)",
    accent: "#d97706",
    filename: "qwen2.5-3b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf",
    sizeMB: 2050,
    sizeLabel: "~2.0 GB",
  },
];

export type RamCheck = {
  level: "ok" | "warn" | "block";
  estRamMB: number;
  deviceMB: number;
  message: string;
};

export function checkRamSafety(totalBytes: number | null, modelSizeMB: number): RamCheck {
  const deviceMB = totalBytes ? Math.round(totalBytes / (1024 * 1024)) : 4096;
  const estRamMB = Math.round(modelSizeMB * 1.5);
  const ratio = estRamMB / Math.max(deviceMB, 1024);

  if (ratio > 0.6) {
    return {
      level: "block",
      estRamMB,
      deviceMB,
      message: `Blocked: Needs ~${estRamMB} MB RAM (${Math.round(ratio * 100)}% of your ${(deviceMB / 1024).toFixed(1)} GB phone). Use a smaller model or Online Mode.`,
    };
  }
  if (ratio > 0.5) {
    return {
      level: "warn",
      estRamMB,
      deviceMB,
      message: `Warning: Uses ~${estRamMB} MB RAM (${Math.round(ratio * 100)}%). Close other apps first.`,
    };
  }
  return {
    level: "ok",
    estRamMB,
    deviceMB,
    message: `Fits safely (~${estRamMB} MB of ${(deviceMB / 1024).toFixed(1)} GB RAM).`,
  };
}

export interface ThemePalette {
  id: string;
  label: string;
  bg: string;
  panel: string;
  surface: string;
  ink: string;
  muted: string;
  border: string;
  headerBg: string;
  headerInk: string;
  accent: string;
  userBubble: string;
  userInk: string;
}

export const THEMES: Record<string, ThemePalette> = {
  notebooklm: {
    id: "notebooklm", label: "NotebookLM",
    bg: "#edeff3", panel: "#ffffff", surface: "#f6f8fc", ink: "#1f1f1f", muted: "#5f6368", border: "#dadce0",
    headerBg: "#15803d", headerInk: "#ffffff", accent: "#1a73e8", userBubble: "#e8f0fe", userInk: "#1f1f1f",
  },
  classic: {
    id: "classic", label: "EthioStudy",
    bg: "#f1f5f9", panel: "#ffffff", surface: "#f8fafc", ink: "#0f172a", muted: "#64748b", border: "#cbd5e1",
    headerBg: "#14532d", headerInk: "#ffffff", accent: "#15803d", userBubble: "#dcfce7", userInk: "#0f172a",
  },
  instagram: {
    id: "instagram", label: "Instagram",
    bg: "#fafafa", panel: "#ffffff", surface: "#fafafa", ink: "#262626", muted: "#737373", border: "#dbdbdb",
    headerBg: "#dc2743", headerInk: "#ffffff", accent: "#e1306c", userBubble: "#fce7f3", userInk: "#262626",
  },
  facebook: {
    id: "facebook", label: "Facebook",
    bg: "#f0f2f5", panel: "#ffffff", surface: "#f0f2f5", ink: "#050505", muted: "#65676b", border: "#ced0d4",
    headerBg: "#1877f2", headerInk: "#ffffff", accent: "#1877f2", userBubble: "#e7f3ff", userInk: "#050505",
  },
  chatgpt: {
    id: "chatgpt", label: "ChatGPT Dark",
    bg: "#212121", panel: "#171717", surface: "#2f2f2f", ink: "#ececec", muted: "#9b9b9b", border: "#3a3a3a",
    headerBg: "#171717", headerInk: "#ececec", accent: "#10a37f", userBubble: "#2f2f2f", userInk: "#ececec",
  },
  onlinedark: {
    id: "onlinedark", label: "Online Dark",
    bg: "#0b1120", panel: "#0f172a", surface: "#1e293b", ink: "#f1f5f9", muted: "#94a3b8", border: "#334155",
    headerBg: "#020617", headerInk: "#f8fafc", accent: "#38bdf8", userBubble: "#1e3a8a", userInk: "#f8fafc",
  },
  whatsapp: {
    id: "whatsapp", label: "WhatsApp",
    bg: "#efeae2", panel: "#ffffff", surface: "#f0f2f5", ink: "#111b21", muted: "#54656f", border: "#d1d7db",
    headerBg: "#075e54", headerInk: "#ffffff", accent: "#008069", userBubble: "#d9fdd3", userInk: "#111b21",
  },
  youtube: {
    id: "youtube", label: "YouTube Dark",
    bg: "#0f0f0f", panel: "#181818", surface: "#272727", ink: "#f1f1f1", muted: "#aaaaaa", border: "#383838",
    headerBg: "#0f0f0f", headerInk: "#ffffff", accent: "#ff0000", userBubble: "#272727", userInk: "#ffffff",
  },
};

export const LANGUAGES = [
  "Auto (Match Question)",
  "Amharic (አማርኛ)",
  "Afaan Oromo",
  "Tigrigna (ትግርኛ)",
  "Somali (Af-Soomaali)",
  "Sidama (Sidaamu Afoo)",
  "Wolaytta",
  "Hadiyya",
  "Afar (Qafar af)",
  "Gurage (Guragigna)",
  "English",
  "Arabic",
  "French",
  "Swahili",
];