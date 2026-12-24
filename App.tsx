import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import { WebView } from "react-native-webview";
import { initLlama, LlamaContext } from "llama.rn";
import { checkRamSafety, LANGUAGES, MODEL_REGISTRY, ModelSpec, ThemePalette, THEMES } from "./src/models";

interface SourceDoc {
  id: string;
  title: string;
  content: string;
  checked: boolean;
}

interface ChatItem {
  id: string;
  role: "user" | "ai";
  text: string;
  meta?: string;
  visualHtml?: string;
  visualTitle?: string;
}

interface NoteItem {
  id: string;
  title: string;
  content: string;
  isVisual?: boolean;
}

const DATA_DIR = FileSystem.documentDirectory || "";
const MODELS_DIR = DATA_DIR + "models/";
const STORE_FILE = DATA_DIR + "ethiostudy_data.json";

function tokenize(s: string): string[] {
  return (s.toLowerCase().match(/[\w\u1200-\u137F]+/g) || []).filter((w) => w.length > 1);
}

function searchSources(query: string, sources: SourceDoc[]): { title: string; snippet: string }[] {
  const active = sources.filter((s) => s.checked);
  if (!active.length) return [];
  const qToks = tokenize(query);
  const scored: { title: string; snippet: string; score: number }[] = [];

  for (const doc of active) {
    const chunks = doc.content.match(/[\s\S]{1,900}/g) || [];
    for (const ch of chunks) {
      const low = ch.toLowerCase();
      let score = 0;
      for (const tok of qToks) {
        if (low.includes(tok)) score += 1;
      }
      if (score > 0) scored.push({ title: doc.title, snippet: ch.trim(), score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map(({ title, snippet }) => ({ title, snippet }));
}

function extractHtmlDoc(raw: string, title: string): string | null {
  const clean = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const m = clean.match(/(<!doctype\s+html[\s\S]*?<\/html>|<html[\s\S]*?<\/html>)/i);
  if (m) return m[1];
  if (/<(svg|canvas|div)/i.test(clean)) {
    return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{margin:0;padding:12px;font-family:sans-serif;background:#0f172a;color:#f8fafc;}</style><title>${title}</title></head><body>${clean}</body></html>`;
  }
  return null;
}

function InlineStyled({ text, theme, baseSize = 14 }: { text: string; theme: ThemePalette; baseSize?: number }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]*p\.\d+[^\]]*\])/gi);
  return (
    <Text selectable style={{ color: theme.ink, fontSize: baseSize, lineHeight: baseSize * 1.48 }}>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) return <Text key={i} style={{ fontWeight: "800", color: theme.accent }}>{p.slice(2, -2)}</Text>;
        if (p.startsWith("`") && p.endsWith("`")) return <Text key={i} style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", backgroundColor: theme.surface, color: theme.accent, fontSize: baseSize - 1 }}> {p.slice(1, -1)} </Text>;
        if (/^\[[^\]]*p\.\d+[^\]]*\]$/i.test(p)) return <Text key={i} style={{ color: theme.accent, fontWeight: "800", backgroundColor: theme.surface, fontSize: baseSize - 1.5 }}> {p} </Text>;
        return <Text key={i}>{p}</Text>;
      })}
    </Text>
  );
}

function FormattedText({ text, theme }: { text: string; theme: ThemePalette }) {
  const [showThink, setShowThink] = useState(false);
  let body = text || "", think = "";
  const tm = body.match(/<think>([\s\S]*?)<\/think>/i);
  if (tm) { think = tm[1].trim(); body = body.replace(tm[0], "").trim(); }
  else if (/<think>/i.test(body)) { const sp = body.split(/<think>/i); think = sp[1].trim(); body = sp[0].trim(); }
  return (
    <View>
      {!!think && (
        <TouchableOpacity onPress={() => setShowThink((v) => !v)} style={{ borderWidth: 1, borderColor: "#a855f7", borderRadius: 8, padding: 7, marginBottom: 7, backgroundColor: theme.surface }}>
          <Text style={{ color: "#7c3aed", fontWeight: "800", fontSize: 12 }}>{showThink ? "▼ Thinking Process" : "▶ Thinking Process"}</Text>
          {showThink && <Text selectable style={{ color: theme.muted, fontSize: 12, marginTop: 4 }}>{think}</Text>}
        </TouchableOpacity>
      )}
      {body.split(/\r?\n/).map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <View key={idx} style={{ height: 5 }} />;
        const hm = line.match(/^(#{2,4})\s+(.+)$/);
        if (hm) return <View key={idx} style={{ borderBottomWidth: 1, borderBottomColor: theme.border, marginTop: idx ? 8 : 0, marginBottom: 4, paddingBottom: 2 }}><Text selectable style={{ color: theme.accent, fontWeight: "800", fontSize: hm[1].length === 2 ? 16 : 14.8 }}>{hm[2].replace(/\*/g, "")}</Text></View>;
        if (/^>\s*/.test(line)) return <View key={idx} style={{ borderLeftWidth: 3, borderLeftColor: theme.accent, backgroundColor: theme.surface, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, marginVertical: 4 }}><InlineStyled text={line.replace(/^>\s*/, "")} theme={theme} baseSize={12.8} /></View>;
        const bl = line.match(/^\s*([-*•]|\d+\.)\s+(.+)$/);
        if (bl) return <View key={idx} style={{ flexDirection: "row", marginVertical: 2, paddingLeft: 4 }}><Text style={{ color: theme.accent, fontWeight: "800", marginRight: 6, minWidth: 16 }}>{bl[1].endsWith(".") ? bl[1] : "•"}</Text><View style={{ flex: 1 }}><InlineStyled text={bl[2]} theme={theme} /></View></View>;
        return <View key={idx} style={{ marginVertical: 1.5 }}><InlineStyled text={line} theme={theme} /></View>;
      })}
    </View>
  );
}

function evalSci(raw: string, deg: boolean): string {
  const expr = raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\^/g, "**")
    .replace(/π/g, "PI")
    .replace(/√\(/g, "sqrt(")
    .replace(/(\d+(?:\.\d+)?)!/g, "fact($1)")
    .replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");
  const ids = expr.match(/[A-Za-z_]+/g) || [];
  const allowed = new Set(["sin", "cos", "tan", "asin", "acos", "atan", "log", "ln", "sqrt", "abs", "fact", "PI", "E"]);
  if (ids.some((x) => !allowed.has(x)) || !/^[0-9+\-*/().,\sA-Za-z_]+$/.test(expr)) {
    throw new Error("Invalid");
  }
  const k = deg ? Math.PI / 180 : 1;
  const ik = deg ? 180 / Math.PI : 1;
  const fact = (n: number) => {
    const m = Math.floor(n);
    if (m < 0 || m > 170) return NaN;
    let r = 1;
    for (let i = 2; i <= m; i++) r *= i;
    return r;
  };
  const fn = new Function(
    "sin", "cos", "tan", "asin", "acos", "atan", "log", "ln", "sqrt", "abs", "fact", "PI", "E",
    `return (${expr});`
  );
  const res = fn(
    (x: number) => Math.sin(x * k),
    (x: number) => Math.cos(x * k),
    (x: number) => Math.tan(x * k),
    (x: number) => Math.asin(x) * ik,
    (x: number) => Math.acos(x) * ik,
    (x: number) => Math.atan(x) * ik,
    (x: number) => Math.log10(x),
    Math.log,
    Math.sqrt,
    Math.abs,
    fact,
    Math.PI,
    Math.E
  );
  if (typeof res !== "number" || !isFinite(res)) throw new Error("Math Error");
  return String(Number(res.toPrecision(12)));
}

export default function App() {
  const [tab, setTab] = useState<"sources" | "chat" | "studio">("chat");
  const [runMode, setRunMode] = useState<"offline" | "online">("offline");
  const [themeKey, setThemeKey] = useState("notebooklm");
  const [offlineTheme, setOfflineTheme] = useState("notebooklm");
  const [language, setLanguage] = useState(LANGUAGES[0]);

  const [onlineProvider, setOnlineProvider] = useState<"gemini" | "openai">("gemini");
  const [geminiModel, setGeminiModel] = useState("gemini-3.1-flash-lite");
  const [openaiModel, setOpenaiModel] = useState("gpt-6-luna");
  const [geminiKey, setGeminiKey] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");

  const [cachedKeys, setCachedKeys] = useState<Record<string, boolean>>({});
  const [activeModelKey, setActiveModelKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState(0);
  const [loadingModel, setLoadingModel] = useState(false);

  const llamaRef = useRef<LlamaContext | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);

  const [sources, setSources] = useState<SourceDoc[]>([]);
  const [loadedStore, setLoadedStore] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: "welcome",
      role: "ai",
      text: "### Welcome to EthioStudy Pro!\n- **Rich Formatting:** Styled headings, bold terms, lists & inline code.\n- **Offline Hakim Models:** Download a model in **Sources** for on-device study help.\n- **Saved Permanently:** Notes, study files, theme & language survive app restarts!",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [studioTopic, setStudioTopic] = useState("");
  const [calcExpr, setCalcExpr] = useState("");
  const [calcOut, setCalcOut] = useState("");
  const [calcDeg, setCalcDeg] = useState(true);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visualModal, setVisualModal] = useState<{ title: string; html: string } | null>(null);

  const theme = THEMES[themeKey] || THEMES.notebooklm;
  const activeSpec = MODEL_REGISTRY.find((m) => m.key === activeModelKey) || null;
  const accent = runMode === "online" ? "#38bdf8" : activeSpec?.accent || theme.accent;
  const ramGB = ((Device.totalMemory ?? 4 * 1024 ** 3) / 1024 ** 3).toFixed(1);

  useEffect(() => {
    (async () => {
      await FileSystem.makeDirectoryAsync(MODELS_DIR, { intermediates: true }).catch(() => {});
      const g = await SecureStore.getItemAsync("gemini_api_key").catch(() => null);
      const o = await SecureStore.getItemAsync("openai_api_key").catch(() => null);
      if (g) setGeminiKey(g);
      if (o) setOpenaiKey(o);
      try {
        const info = await FileSystem.getInfoAsync(STORE_FILE);
        if (info.exists) {
          const p = JSON.parse(await FileSystem.readAsStringAsync(STORE_FILE));
          if (Array.isArray(p.sources)) setSources(p.sources);
          if (Array.isArray(p.notes)) setNotes(p.notes);
          if (p.themeKey && THEMES[p.themeKey]) setThemeKey(p.themeKey);
          if (p.offlineTheme && THEMES[p.offlineTheme]) setOfflineTheme(p.offlineTheme);
          if (p.language) setLanguage(p.language);
          if (p.onlineProvider) setOnlineProvider(p.onlineProvider);
        }
      } catch {}
      setLoadedStore(true);
      await scanCachedModels();
    })();
    return () => {
      llamaRef.current?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!loadedStore) return;
    FileSystem.writeAsStringAsync(STORE_FILE, JSON.stringify({ sources, notes, themeKey, offlineTheme, language, onlineProvider })).catch(() => {});
  }, [loadedStore, sources, notes, themeKey, offlineTheme, language, onlineProvider]);

  async function scanCachedModels() {
    const map: Record<string, boolean> = {};
    for (const m of MODEL_REGISTRY) {
      const info = await FileSystem.getInfoAsync(MODELS_DIR + m.filename);
      map[m.key] = !!info.exists;
    }
    setCachedKeys(map);
  }

  function switchRunMode(next: "offline" | "online") {
    if (next === "online") {
      if (runMode !== "online" && themeKey !== "onlinedark") setOfflineTheme(themeKey);
      setThemeKey("onlinedark");
    } else {
      setThemeKey(offlineTheme || "notebooklm");
    }
    setRunMode(next);
  }

  async function saveKeys() {
    await SecureStore.setItemAsync("gemini_api_key", geminiKey.trim());
    await SecureStore.setItemAsync("openai_api_key", openaiKey.trim());
    Alert.alert("Saved", "API keys saved securely in Android Keystore.");
  }

  async function handleModelPress(spec: ModelSpec) {
    const ram = checkRamSafety(Device.totalMemory, spec.sizeMB);
    if (ram.level === "block") {
      Alert.alert("RAM Limit Protection", ram.message);
      return;
    }
    if (ram.level === "warn") {
      Alert.alert("Memory Notice", ram.message, [
        { text: "Cancel", style: "cancel" },
        { text: "Continue", onPress: () => doDownloadOrLoad(spec) },
      ]);
      return;
    }
    await doDownloadOrLoad(spec);
  }

  async function doDownloadOrLoad(spec: ModelSpec) {
    const targetUri = MODELS_DIR + spec.filename;
    const info = await FileSystem.getInfoAsync(targetUri);

    if (!info.exists) {
      setDownloadingKey(spec.key);
      setDownloadPct(0);
      try {
        const resumable = FileSystem.createDownloadResumable(
          spec.url,
          targetUri,
          {},
          (p) => {
            if (p.totalBytesExpectedToWrite > 0) {
              setDownloadPct(Math.round((p.totalBytesWritten / p.totalBytesExpectedToWrite) * 100));
            }
          }
        );
        const res = await resumable.downloadAsync();
        if (!res?.uri) throw new Error("Download interrupted.");
        await scanCachedModels();
      } catch (e: any) {
        await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
        Alert.alert("Download Failed", e?.message || "Check internet connection.");
        setDownloadingKey(null);
        return;
      }
      setDownloadingKey(null);
    }

    setLoadingModel(true);
    try {
      if (llamaRef.current) {
        await llamaRef.current.release();
        llamaRef.current = null;
      }
      // CPU default (n_gpu_layers: 0) avoids Android OpenCL/flash-attn crashes on budget phones
      const ctx = await initLlama({
        model: targetUri,
        n_ctx: 2048,
        n_threads: 4,
        n_gpu_layers: 0,
      });
      llamaRef.current = ctx;
      setActiveModelKey(spec.key);
      setRunMode("offline");
      Alert.alert("Model Ready Offline", `${spec.name} is loaded and ready for Airplane Mode!`);
    } catch (e: any) {
      Alert.alert("Load Failed", e?.message || "Could not load model.");
    } finally {
      setLoadingModel(false);
    }
  }

  async function deleteModelFile(spec: ModelSpec) {
    if (activeModelKey === spec.key && llamaRef.current) {
      await llamaRef.current.release();
      llamaRef.current = null;
      setActiveModelKey(null);
    }
    await FileSystem.deleteAsync(MODELS_DIR + spec.filename, { idempotent: true });
    await scanCachedModels();
  }

  async function pickSourceFile() {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["text/plain", "text/markdown", "*/*"],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return;
    const f = res.assets[0];
    try {
      if (f.name.toLowerCase().endsWith(".pdf")) {
        Alert.alert(
          "Phase 2 PDF Notice",
          "Plain .txt / .md study notes index natively right now. Binary PDF extraction is scheduled in Phase 2!"
        );
        return;
      }
      const txt = await FileSystem.readAsStringAsync(f.uri, { encoding: FileSystem.EncodingType.UTF8 });
      setSources((prev) => [{ id: String(Date.now()), title: f.name, content: txt, checked: true }, ...prev]);
      Alert.alert("Added", `Loaded ${f.name}`);
    } catch (e: any) {
      Alert.alert("Read Error", e?.message || "Could not read file.");
    }
  }

  async function callOnlineAI(sysPrompt: string, userPrompt: string, maxTokens = 1400): Promise<string> {
    if (onlineProvider === "gemini") {
      if (!geminiKey.trim()) throw new Error("Add your Gemini API key in Settings first.");
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey.trim() },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: maxTokens },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || `Gemini HTTP ${resp.status}`);
      return (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
    } else {
      if (!openaiKey.trim()) throw new Error("Add your OpenAI API key in Settings first.");
      const resp = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey.trim()}` },
        body: JSON.stringify({ model: openaiModel, instructions: sysPrompt, input: userPrompt }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error?.message || `OpenAI HTTP ${resp.status}`);
      const texts: string[] = [];
      for (const item of data.output || []) {
        if (item.type === "message") {
          for (const c of item.content || []) {
            if (c.type === "output_text") texts.push(c.text || "");
          }
        }
      }
      return texts.join("").trim() || data.output_text || "(Empty response)";
    }
  }

  async function sendChat(overridePrompt?: string) {
    const q = (overridePrompt ?? input).trim();
    if (!q || busy) return;
    if (!overridePrompt) setInput("");

    const userId = "u_" + Date.now();
    const aiId = "a_" + (Date.now() + 1);
    setMessages((prev) => [
      ...prev,
      { id: userId, role: "user", text: q },
      { id: aiId, role: "ai", text: "" },
    ]);
    setBusy(true);

    const hits = searchSources(q, sources);
    const srcText = hits.map((h) => `[${h.title}]\n${h.snippet}`).join("\n\n");
    const langRule = language.startsWith("Auto")
      ? "Reply in the same language used."
      : `Reply clearly in ${language}.`;
    const isVisual = /\b(visual|chart|diagram|html|infographic)\b/i.test(q);

    const sysPrompt = isVisual
      ? `Return ONLY a complete self-contained HTML5 document (<!DOCTYPE html>...</html>) with embedded CSS & JS/SVG chart. No external CDNs. ${langRule}\n${srcText}`
      : `You are EthioStudy Pro by Daniel Aschalew (Tanahike School). ${langRule}\nStructure with ### Overview, ### Detailed Explanation, ### Key Takeaways, **bold terms:**, and lists.\n\n${srcText}`;

    try {
      if (runMode === "online") {
        const out = await callOnlineAI(sysPrompt, q, isVisual ? 2200 : 1200);
        const vis = isVisual ? extractHtmlDoc(out, q) : null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? { ...m, text: vis ? `Interactive visual ready: ${q}` : out, visualHtml: vis || undefined, visualTitle: vis ? q : undefined, meta: `Online • ${onlineProvider === "gemini" ? geminiModel : openaiModel}` }
              : m
          )
        );
      } else if (llamaRef.current) {
        let acc = "";
        let count = 0;
        const t0 = Date.now();
        await llamaRef.current.completion(
          {
            messages: [
              { role: "system", content: sysPrompt },
              { role: "user", content: q },
            ],
            n_predict: isVisual ? 900 : 420,
            temperature: 0.25,
            stop: ["<|im_end|>", "</s>"],
          },
          (data: any) => {
            if (data?.token) {
              acc += data.token;
              count += 1;
              setMessages((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: acc } : m)));
            }
          }
        );
        const sec = Math.max(0.1, (Date.now() - t0) / 1000);
        const vis = isVisual ? extractHtmlDoc(acc, q) : null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? {
                  ...m,
                  text: vis ? `Interactive visual ready: ${q}` : acc.trim(),
                  visualHtml: vis || undefined,
                  visualTitle: vis ? q : undefined,
                  meta: `${count} tokens • ${(count / sec).toFixed(1)} tok/s`,
                }
              : m
          )
        );
      } else {
        const fallback = hits.length
          ? `(Extractive Mode — download a Hakim model or switch to Online Mode)\n\n${hits.map((h) => `[${h.title}]\n${h.snippet}`).join("\n\n")}`
          : "No model loaded yet. Open the **Sources** tab to download Hakim (0.5B) for offline AI, or switch to **Online Cloud AI**.";
        setMessages((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: fallback, meta: "Offline Search" } : m)));
      }
    } catch (e: any) {
      setMessages((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: `Error: ${e?.message || "Failed"}` } : m)));
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    await Clipboard.setStringAsync(text);
    Alert.alert("Copied", "Text copied to clipboard.");
  }

  function addNote(title: string, content: string, isVisual = false) {
    setNotes((prev) => [{ id: String(Date.now()), title, content, isVisual }, ...prev]);
    Alert.alert("Pinned", "Saved to Studio Notes.");
  }

  return (
    <SafeAreaView style={[st.root, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.headerBg} />

      {/* HEADER */}
      <View style={[st.header, { backgroundColor: theme.headerBg, borderBottomColor: accent }]}>
        <View style={{ flex: 1 }}>
          <Text style={[st.brand, { color: theme.headerInk }]}>EthioStudy Pro</Text>
          <Text style={{ fontSize: 11, color: "#fde68a", fontWeight: "600" }}>
            {runMode === "online" ? `DARK ONLINE • ${onlineProvider === "gemini" ? geminiModel : openaiModel}` : activeSpec ? `OFFLINE • ${activeSpec.name}` : `OFFLINE READY • ${ramGB} GB RAM`}
          </Text>
        </View>
        <TouchableOpacity style={[st.hdrBtn, { backgroundColor: "rgba(255,255,255,0.2)" }]} onPress={() => setSettingsOpen(true)}>
          <Text style={{ color: theme.headerInk, fontWeight: "700", fontSize: 12 }}>⚙ Settings</Text>
        </TouchableOpacity>
      </View>

      {/* BODY */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {tab === "sources" && (
          <ScrollView style={{ flex: 1, padding: 12 }}>
            <View style={[st.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                <TouchableOpacity style={[st.modeBtn, { backgroundColor: runMode === "offline" ? accent : theme.surface }]} onPress={() => switchRunMode("offline")}>
                  <Text style={{ color: runMode === "offline" ? "#fff" : theme.ink, fontWeight: "700" }}>Offline AI</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[st.modeBtn, { backgroundColor: runMode === "online" ? "#0284c7" : theme.surface }]} onPress={() => switchRunMode("online")}>
                  <Text style={{ color: runMode === "online" ? "#fff" : theme.ink, fontWeight: "700" }}>Online Cloud AI</Text>
                </TouchableOpacity>
              </View>

              {runMode === "offline" ? (
                <View>
                  <Text style={[st.secHdr, { color: theme.ink }]}>4 Local Hakim Models (RAM: {ramGB} GB)</Text>
                  {MODEL_REGISTRY.map((m) => {
                    const cached = !!cachedKeys[m.key];
                    const active = activeModelKey === m.key;
                    const dl = downloadingKey === m.key;
                    const ram = checkRamSafety(Device.totalMemory, m.sizeMB);
                    return (
                      <View key={m.key} style={[st.rowBox, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.ink, fontWeight: "700", fontSize: 13 }}>{m.name}</Text>
                          <Text style={{ color: theme.muted, fontSize: 11 }}>{m.sizeLabel} • {ram.level === "block" ? "Needs more RAM" : cached ? "Cached Offline" : "Hugging Face"}</Text>
                        </View>
                        <TouchableOpacity
                          disabled={dl || loadingModel}
                          style={[st.smBtn, { backgroundColor: active ? "#15803d" : ram.level === "block" ? "#94a3b8" : cached ? m.accent : "#1d4ed8" }]}
                          onPress={() => handleModelPress(m)}
                        >
                          <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>
                            {dl ? `${downloadPct}%` : active ? "Active" : cached ? "Load" : "Get"}
                          </Text>
                        </TouchableOpacity>
                        {cached && (
                          <TouchableOpacity style={[st.smBtn, { backgroundColor: "#fee2e2", marginLeft: 4 }]} onPress={() => deleteModelFile(m)}>
                            <Text style={{ color: "#b91c1c", fontSize: 11, fontWeight: "700" }}>Del</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View>
                  <Text style={[st.secHdr, { color: theme.ink }]}>Cloud Provider</Text>
                  <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
                    <TouchableOpacity style={[st.modeBtn, { backgroundColor: onlineProvider === "gemini" ? accent : theme.surface }]} onPress={() => setOnlineProvider("gemini")}>
                      <Text style={{ color: onlineProvider === "gemini" ? "#fff" : theme.ink, fontWeight: "700" }}>Gemini 3.1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[st.modeBtn, { backgroundColor: onlineProvider === "openai" ? accent : theme.surface }]} onPress={() => setOnlineProvider("openai")}>
                      <Text style={{ color: onlineProvider === "openai" ? "#fff" : theme.ink, fontWeight: "700" }}>OpenAI</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity style={[st.smBtn, { backgroundColor: accent, alignSelf: "flex-start" }]} onPress={() => setSettingsOpen(true)}>
                    <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>Manage API Keys in Settings</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={[st.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
              <Text style={[st.secHdr, { color: theme.ink }]}>Sources &amp; Study Notes (.txt / .md)</Text>
              <TouchableOpacity style={[st.modeBtn, { backgroundColor: "#15803d", marginBottom: 10 }]} onPress={pickSourceFile}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>+ Add Note / File From Phone</Text>
              </TouchableOpacity>
              {sources.length === 0 ? (
                <Text style={{ color: theme.muted, fontSize: 12 }}>No files added yet.</Text>
              ) : (
                sources.map((doc) => (
                  <TouchableOpacity
                    key={doc.id}
                    style={[st.rowBox, { borderColor: theme.border, backgroundColor: theme.surface }]}
                    onPress={() => setSources((prev) => prev.map((x) => (x.id === doc.id ? { ...x, checked: !x.checked } : x)))}
                  >
                    <Text style={{ color: theme.ink, flex: 1, fontWeight: "600" }}>{doc.checked ? "☑ " : "☐ "}{doc.title}</Text>
                    <TouchableOpacity onPress={() => setSources((prev) => prev.filter((x) => x.id !== doc.id))}>
                      <Text style={{ color: "#b91c1c", fontWeight: "800" }}>✕</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </ScrollView>
        )}

        {tab === "chat" && (
          <View style={{ flex: 1 }}>
            <ScrollView
              ref={scrollRef}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              style={{ flex: 1, padding: 12 }}
            >
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    st.bubble,
                    m.role === "user"
                      ? { backgroundColor: theme.userBubble, alignSelf: "flex-end", borderColor: theme.border }
                      : { backgroundColor: theme.panel, alignSelf: "flex-start", borderColor: theme.border },
                  ]}
                >
                  {m.role === "ai" ? (m.text ? <FormattedText text={m.text} theme={theme} /> : <Text style={{ color: theme.accent }}>▍</Text>) : <Text selectable style={{ color: theme.userInk, fontSize: 14 }}>{m.text}</Text>}
                  {m.visualHtml && (
                    <TouchableOpacity
                      style={[st.smBtn, { backgroundColor: "#7c3aed", marginTop: 8, alignSelf: "flex-start" }]}
                      onPress={() => setVisualModal({ title: m.visualTitle || "Visual", html: m.visualHtml! })}
                    >
                      <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>📊 Open Visual Chart</Text>
                    </TouchableOpacity>
                  )}
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <TouchableOpacity onPress={() => copy(m.visualHtml || m.text)}>
                      <Text style={{ color: accent, fontSize: 11, fontWeight: "700" }}>Copy</Text>
                    </TouchableOpacity>
                    {m.role === "ai" && (
                      <TouchableOpacity onPress={() => addNote(m.visualTitle || "Pinned Note", m.visualHtml || m.text, !!m.visualHtml)}>
                        <Text style={{ color: "#d97706", fontSize: 11, fontWeight: "700" }}>+ Pin</Text>
                      </TouchableOpacity>
                    )}
                    {m.meta && <Text style={{ color: theme.muted, fontSize: 10.5 }}>⚡ {m.meta}</Text>}
                  </View>
                </View>
              ))}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38, paddingHorizontal: 10 }}>
              <TouchableOpacity style={[st.chip, { borderColor: theme.border, backgroundColor: theme.panel }]} onPress={() => sendChat("Create an interactive HTML visual bar chart of states of matter")}>
                <Text style={{ color: theme.ink, fontSize: 11.5 }}>📊 Visual Chart</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[st.chip, { borderColor: theme.border, backgroundColor: theme.panel }]} onPress={() => Linking.openURL("https://www.youtube.com/results?search_query=Ethiopian+Grade+12+Biology+photosynthesis")}>
                <Text style={{ color: theme.ink, fontSize: 11.5 }}>▶ YouTube Bio</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[st.chip, { borderColor: theme.border, backgroundColor: theme.panel }]} onPress={() => Linking.openURL("https://kehulum.com")}>
                <Text style={{ color: theme.ink, fontSize: 11.5 }}>🌐 Textbooks</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[st.chip, { borderColor: theme.border, backgroundColor: theme.panel }]} onPress={() => sendChat("Explain this simply in Amharic (በአማርኛ)")}>
                <Text style={{ color: theme.ink, fontSize: 11.5 }}>በአማርኛ</Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={[st.inputRow, { backgroundColor: theme.panel, borderTopColor: theme.border }]}>
              <TextInput
                style={[st.input, { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.border }]}
                placeholder={`Ask in ${language.split(" ")[0]}...`}
                placeholderTextColor={theme.muted}
                value={input}
                onChangeText={setInput}
                onSubmitEditing={() => sendChat()}
              />
              <TouchableOpacity style={[st.sendBtn, { backgroundColor: accent }]} disabled={busy} onPress={() => sendChat()}>
                <Text style={{ color: "#fff", fontWeight: "800" }}>{busy ? "..." : "Send"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === "studio" && (
          <ScrollView style={{ flex: 1, padding: 12 }}>
            <View style={[st.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
              <Text style={[st.secHdr, { color: theme.ink }]}>Studio Generators</Text>
              <TextInput
                style={[st.input, { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.border, marginBottom: 8 }]}
                placeholder="Topic (e.g. atomic structure, cells)"
                placeholderTextColor={theme.muted}
                value={studioTopic}
                onChangeText={setStudioTopic}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity style={[st.modeBtn, { backgroundColor: "#d97706" }]} onPress={() => { setTab("chat"); sendChat(`Create 3 Ethiopian Grade 9-12 ESSLCE MCQs (A-D) with Answer Key about: ${studioTopic || "atomic structure"}`); }}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>ESSLCE Quiz</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[st.modeBtn, { backgroundColor: "#15803d" }]} onPress={() => { setTab("chat"); sendChat(`Create a structured Study Guide on: ${studioTopic || "atomic structure"}`); }}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Study Guide</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* SCIENTIFIC CALCULATOR */}
            <View style={[st.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <Text style={[st.secHdr, { color: theme.ink, marginBottom: 0 }]}>🧮 Scientific Calculator</Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TouchableOpacity style={[st.smBtn, { backgroundColor: theme.surface }]} onPress={() => setCalcDeg((d) => !d)}>
                    <Text style={{ color: theme.ink, fontSize: 11, fontWeight: "700" }}>{calcDeg ? "DEG" : "RAD"}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[st.smBtn, { backgroundColor: "#d97706" }]} onPress={() => calcOut && addNote("Calculation", `${calcExpr} = ${calcOut}`)}>
                    <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>+ Pin</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <TextInput
                style={[st.input, { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.border, textAlign: "right", fontWeight: "700", marginBottom: 4 }]}
                value={calcExpr}
                onChangeText={setCalcExpr}
                placeholder="0"
                placeholderTextColor={theme.muted}
              />
              <Text style={{ textAlign: "right", color: "#16a34a", fontWeight: "800", fontSize: 15, minHeight: 22 }}>{calcOut ? `= ${calcOut}` : ""}</Text>
              {[["sin(", "cos(", "tan(", "log(", "ln("], ["√(", "^", "(", ")", "!"], ["7", "8", "9", "π", "E"], ["4", "5", "6", "×", "÷"], ["1", "2", "3", "+", "-"], ["0", ".", "%", "C", "="]].map((row, ri) => (
                <View key={ri} style={{ flexDirection: "row", gap: 5, marginTop: 5 }}>
                  {row.map((k) => (
                    <TouchableOpacity
                      key={k}
                      style={[st.calcKey, { backgroundColor: k === "=" ? "#15803d" : k === "C" ? "#fee2e2" : theme.surface, borderColor: theme.border }]}
                      onPress={() => {
                        if (k === "C") { setCalcExpr(""); setCalcOut(""); }
                        else if (k === "=") {
                          try { setCalcOut(evalSci(calcExpr, calcDeg)); } catch (e: any) { setCalcOut(e.message); }
                        } else if (k === "π") setCalcExpr((p) => p + "PI");
                        else setCalcExpr((p) => p + k);
                      }}
                    >
                      <Text style={{ color: k === "=" ? "#fff" : k === "C" ? "#b91c1c" : theme.ink, fontWeight: "700", fontSize: 12 }}>{k}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>

            {/* PINNED NOTES */}
            <View style={[st.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
              <Text style={[st.secHdr, { color: theme.ink }]}>Saved Studio Notes ({notes.length})</Text>
              {notes.length === 0 ? (
                <Text style={{ color: theme.muted, fontSize: 12 }}>Pin answers, quizzes, or calculations here.</Text>
              ) : (
                notes.map((n) => (
                  <View key={n.id} style={[st.rowBox, { borderColor: theme.border, backgroundColor: theme.surface, flexDirection: "column", alignItems: "stretch" }]}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ color: theme.ink, fontWeight: "700", flex: 1 }}>{n.title}</Text>
                      <TouchableOpacity onPress={() => setNotes((p) => p.filter((x) => x.id !== n.id))}>
                        <Text style={{ color: "#b91c1c", fontWeight: "800" }}>✕</Text>
                      </TouchableOpacity>
                    </View>
                    {n.isVisual ? (
                      <TouchableOpacity style={[st.smBtn, { backgroundColor: "#7c3aed", alignSelf: "flex-start" }]} onPress={() => setVisualModal({ title: n.title, html: n.content })}>
                        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 11 }}>Open Visual</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text selectable style={{ color: theme.ink, fontSize: 12.5 }}>{n.content}</Text>
                    )}
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* BOTTOM 3-TAB BAR */}
      <View style={[st.tabBar, { backgroundColor: theme.panel, borderTopColor: theme.border }]}>
        {(["sources", "chat", "studio"] as const).map((k) => (
          <TouchableOpacity key={k} style={st.tabItem} onPress={() => setTab(k)}>
            <Text style={{ color: tab === k ? accent : theme.muted, fontWeight: tab === k ? "800" : "600", fontSize: 12.5 }}>
              {k === "sources" ? "📚 Sources" : k === "chat" ? "💬 Chat" : "🧮 Studio"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* SETTINGS MODAL */}
      <Modal visible={settingsOpen} animationType="slide" transparent>
        <View style={st.modalBg}>
          <View style={[st.modalCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: theme.ink }}>⚙ Settings</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)}>
                <Text style={{ color: accent, fontWeight: "800" }}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView>
              <Text style={[st.secHdr, { color: theme.ink }]}>Theme Style</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                {Object.values(THEMES).map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[st.chip, { backgroundColor: themeKey === t.id ? t.accent : theme.surface, borderColor: t.accent }]}
                    onPress={() => { setThemeKey(t.id); if (runMode === "offline") setOfflineTheme(t.id); }}
                  >
                    <Text style={{ color: themeKey === t.id ? "#fff" : theme.ink, fontSize: 11.5, fontWeight: "700" }}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[st.secHdr, { color: theme.ink }]}>Language (Ethiopia &amp; World)</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                {LANGUAGES.map((l) => (
                  <TouchableOpacity key={l} style={[st.chip, { backgroundColor: language === l ? accent : theme.surface, borderColor: theme.border }]} onPress={() => setLanguage(l)}>
                    <Text style={{ color: language === l ? "#fff" : theme.ink, fontSize: 11.5 }}>{l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[st.secHdr, { color: theme.ink }]}>Online API Keys (Android Keystore)</Text>
              <TextInput style={[st.input, { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.border, marginBottom: 8 }]} secureTextEntry placeholder="Google Gemini API key (AIza...)" placeholderTextColor={theme.muted} value={geminiKey} onChangeText={setGeminiKey} />
              <TextInput style={[st.input, { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.border, marginBottom: 8 }]} secureTextEntry placeholder="OpenAI API key (sk-...)" placeholderTextColor={theme.muted} value={openaiKey} onChangeText={setOpenaiKey} />
              <TouchableOpacity style={[st.modeBtn, { backgroundColor: "#15803d" }]} onPress={saveKeys}>
                <Text style={{ color: "#fff", fontWeight: "800" }}>Save API Keys Securely</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* VISUAL HTML MODAL */}
      <Modal visible={!!visualModal} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: "#0f172a" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 12, backgroundColor: "#1e293b" }}>
            <Text style={{ color: "#fff", fontWeight: "700", flex: 1 }} numberOfLines={1}>{visualModal?.title}</Text>
            <TouchableOpacity onPress={() => visualModal && copy(visualModal.html)} style={{ marginRight: 14 }}>
              <Text style={{ color: "#4ade80", fontWeight: "700" }}>Copy HTML</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setVisualModal(null)}>
              <Text style={{ color: "#fde68a", fontWeight: "800" }}>Close</Text>
            </TouchableOpacity>
          </View>
          {visualModal && <WebView originWhitelist={["*"]} javaScriptEnabled source={{ html: visualModal.html }} style={{ flex: 1 }} />}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 2 },
  brand: { fontSize: 16, fontWeight: "800" },
  hdrBtn: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  secHdr: { fontSize: 13, fontWeight: "800", marginBottom: 8 },
  modeBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  smBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7 },
  rowBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 9, padding: 9, marginBottom: 7 },
  bubble: { maxWidth: "88%", borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 9 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginRight: 6, marginBottom: 4 },
  inputRow: { flexDirection: "row", gap: 8, padding: 9, borderTopWidth: 1, alignItems: "center" },
  input: { flex: 1, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8, fontSize: 13.5 },
  sendBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 9 },
  calcKey: { flex: 1, paddingVertical: 9, borderWidth: 1, borderRadius: 7, alignItems: "center" },
  tabBar: { flexDirection: "row", borderTopWidth: 1, paddingVertical: 9 },
  tabItem: { flex: 1, alignItems: "center" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.62)", justifyContent: "center", padding: 16 },
  modalCard: { borderWidth: 1, borderRadius: 14, padding: 16, maxHeight: "86%" },
});