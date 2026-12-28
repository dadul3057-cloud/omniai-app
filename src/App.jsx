import React, { useState, useRef, useEffect } from "react";
import {
  Send, Mic, MicOff, Sparkles, ShieldCheck, Copy, Check,
  Menu, X, Plus, Trash2, Brain, MessageSquare, LogOut,
  Image as ImageIcon, Globe, BookOpen, Volume2, VolumeX, Square,
  ExternalLink, Camera, FileText, Presentation, Code2, Eye,
  Download, ChevronLeft, ChevronRight, Radio, Wand2, Printer
} from "lucide-react";
import { supabase } from "./supabase";

// Works seamlessly both on Vercel Web AND inside the compiled Android APK
const API_BASE =
  typeof window !== "undefined" &&
  (window.location.protocol === "capacitor:" ||
    window.location.hostname === "localhost" ||
    window.location.protocol === "file:")
    ? "https://omniai-app-gamma.vercel.app"
    : "";

const MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  { id: "openai/gpt-4o-mini", label: "ChatGPT (GPT-4o)" },
  { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet" },
  { id: "x-ai/grok-3-mini", label: "Grok" },
  { id: "perplexity/sonar", label: "Perplexity Search" },
];

const SLIDE_THEMES = {
  midnight: {
    label: "Midnight",
    bg: "from-indigo-950 via-zinc-900 to-zinc-950 border-indigo-500/30 text-white",
    accent: "text-indigo-400",
    sub: "text-zinc-400",
  },
  gold: {
    label: "Charcoal Gold",
    bg: "from-zinc-950 via-neutral-900 to-zinc-950 border-amber-500/40 text-zinc-100",
    accent: "text-amber-400",
    sub: "text-zinc-400",
  },
  emerald: {
    label: "Emerald",
    bg: "from-emerald-950 via-zinc-900 to-zinc-950 border-emerald-500/30 text-white",
    accent: "text-emerald-400",
    sub: "text-zinc-400",
  },
  light: {
    label: "Executive Light",
    bg: "from-white via-zinc-50 to-zinc-100 border-zinc-300 text-zinc-900",
    accent: "text-indigo-600",
    sub: "text-zinc-600",
  },
};

function compressImage(file, maxSize = 1024, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({ preview: dataUrl, mimeType: "image/jpeg", data: dataUrl.split(",")[1] });
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

function downloadFile(filename, content, type = "text/html") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function MessageContent({ text, onOpenArtifact }) {
  const [copiedIdx, setCopiedIdx] = useState(null);
  const parts = (text || "").split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed break-words">
      {parts.map((part, idx) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const langMatch = part.match(/^```([a-zA-Z0-9]*)\n?/);
          const lang = (langMatch?.[1] || "").toLowerCase();
          const code = part.replace(/^```[a-zA-Z0-9]*\n?/, "").replace(/```$/, "").trim();
          const isPreviewableHtml =
            lang === "html" ||
            code.startsWith("<!DOCTYPE html") ||
            code.startsWith("<html") ||
            (code.includes("<body") && code.includes("</body>"));

          if (isPreviewableHtml && onOpenArtifact) {
            const titleMatch = code.match(/<title>(.*?)<\/title>/i);
            const title = titleMatch?.[1]?.trim() || "Interactive App Preview";
            return (
              <div
                key={idx}
                onClick={() => onOpenArtifact({ title, code })}
                className="cursor-pointer rounded-2xl bg-gradient-to-br from-indigo-950/90 to-zinc-950 border border-indigo-500/40 hover:border-indigo-400 p-3.5 transition shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center shrink-0">
                      <Wand2 className="w-4 h-4 text-indigo-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{title}</div>
                      <div className="text-[11px] text-indigo-300">Tap to open Live Preview & Code Studio</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-medium shrink-0 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> Open
                  </span>
                </div>
              </div>
            );
          }

          return (
            <div key={idx} className="rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-xs text-zinc-400">
                <span>{lang || "Code"}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(code);
                    setCopiedIdx(idx);
                    setTimeout(() => setCopiedIdx(null), 1500);
                  }}
                  className="flex items-center gap-1 text-zinc-300 hover:text-white"
                >
                  {copiedIdx === idx ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedIdx === idx ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="p-3 overflow-x-auto text-xs text-emerald-300 font-mono">{code}</pre>
            </div>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {part}
          </p>
        );
      })}
    </div>
  );
}

export default function App() {
  // Auth
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [guestMode, setGuestMode] = useState(!supabase);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation
  const [workspace, setWorkspace] = useState("chat"); // 'chat' | 'live' | 'notebook' | 'slides'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState("chats");
  const [toast, setToast] = useState("");

  // OmniChat State
  const [model, setModel] = useState(MODELS[0].id);
  const [deepVerify, setDeepVerify] = useState(true);
  const [webSearch, setWebSearch] = useState(false);
  const [artifactMode, setArtifactMode] = useState(false);
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [memories, setMemories] = useState([]);
  const [manualMemory, setManualMemory] = useState("");
  const [pendingImage, setPendingImage] = useState(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);
  const imageInputRef = useRef(null);

  // Artifact Live Preview Studio State
  const [activeArtifact, setActiveArtifact] = useState(null); // { title, code }
  const [artifactTab, setArtifactTab] = useState("preview"); // 'preview' | 'code'
  const [iterateInput, setIterateInput] = useState("");
  const [iterating, setIterating] = useState(false);

  // Live Voice & Camera Studio State
  const [liveListening, setLiveListening] = useState(false);
  const [liveThinking, setLiveThinking] = useState(false);
  const [liveSpeaking, setLiveSpeaking] = useState(false);
  const [liveAutoSpeak, setLiveAutoSpeak] = useState(true);
  const [liveStatus, setLiveStatus] = useState("Tap the orb to start talking");
  const [liveTranscript, setLiveTranscript] = useState([]);
  const [liveInput, setLiveInput] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [liveShot, setLiveShot] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const liveRecRef = useRef(null);
  const liveShotRef = useRef(null);

  // NotebookLM State
  const [sources, setSources] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("omni_notebook_sources") || "[]");
    } catch {
      return [];
    }
  });
  const [noteInput, setNoteInput] = useState("");
  const [nbQuestion, setNbQuestion] = useState("");
  const [nbAnswer, setNbAnswer] = useState("");
  const [nbLoading, setNbLoading] = useState(false);
  const [nbSpeaking, setNbSpeaking] = useState(false);
  const nbPhotoRef = useRef(null);
  const nbFileRef = useRef(null);

  // Gamma Slide Builder State
  const [deckTopic, setDeckTopic] = useState("");
  const [deckTheme, setDeckTheme] = useState("gold");
  const [slides, setSlides] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [deckLoading, setDeckLoading] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  useEffect(() => {
    localStorage.setItem("omni_notebook_sources", JSON.stringify(sources));
  }, [sources]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user && supabase) {
      loadCloudData();
    } else if (guestMode) {
      try {
        setChats(JSON.parse(localStorage.getItem("omni_chats") || "[]"));
        setMemories(JSON.parse(localStorage.getItem("omni_memories") || "[]"));
      } catch {
        setChats([]);
        setMemories([]);
      }
    }
  }, [user, guestMode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Stop camera cleanly if leaving Live workspace
  useEffect(() => {
    if (workspace !== "live" && cameraOn) {
      stopCamera();
    }
  }, [workspace]);

  const loadCloudData = async () => {
    if (!supabase || !user) return;
    const [{ data: chatRows }, { data: memRows }] = await Promise.all([
      supabase.from("chats").select("*").order("updated_at", { ascending: false }),
      supabase.from("memories").select("*").order("created_at", { ascending: false }),
    ]);
    if (chatRows) setChats(chatRows);
    if (memRows) setMemories(memRows);
  };

  const handleAuth = async (mode) => {
    if (!supabase || !email.trim() || !password.trim()) return;
    setAuthLoading(true);
    setAuthMsg("");
    try {
      const res =
        mode === "signup"
          ? await supabase.auth.signUp({ email: email.trim(), password })
          : await supabase.auth.signInWithPassword({ email: email.trim(), password });

      if (res.error) setAuthMsg(res.error.message);
      else if (mode === "signup" && !res.data.session) {
        setAuthMsg("Account ban gaya! Email check karein ya Supabase mein Confirm Email OFF karein.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const sanitizeForStorage = (msgs) =>
    msgs.map(({ image, imagePreview, ...rest }) => ({
      ...rest,
      hadImage: Boolean(image || imagePreview || rest.hadImage),
    }));

  const saveChatToStore = async (nextMessages, existingId) => {
    const clean = sanitizeForStorage(nextMessages);
    const title = (clean.find((m) => m.role === "user")?.content || "New Chat").slice(0, 42);
    const now = new Date().toISOString();

    if (user && supabase) {
      if (existingId) {
        await supabase.from("chats").update({ messages: clean, model, updated_at: now }).eq("id", existingId);
        setChats((prev) =>
          prev
            .map((c) => (c.id === existingId ? { ...c, messages: clean, model, updated_at: now } : c))
            .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        );
        return existingId;
      } else {
        const { data } = await supabase
          .from("chats")
          .insert({ user_id: user.id, title, model, messages: clean, updated_at: now })
          .select()
          .single();
        if (data) {
          setChats((prev) => [data, ...prev]);
          setCurrentChatId(data.id);
          return data.id;
        }
      }
    } else {
      const id = existingId || `local-${Date.now()}`;
      setChats((prev) => {
        const exists = prev.some((c) => c.id === id);
        const updated = exists
          ? prev.map((c) => (c.id === id ? { ...c, messages: clean, model, updated_at: now } : c))
          : [{ id, title, model, messages: clean, updated_at: now }, ...prev];
        try {
          localStorage.setItem("omni_chats", JSON.stringify(updated));
        } catch {}
        return updated;
      });
      if (!existingId) setCurrentChatId(id);
      return id;
    }
  };

  const addMemories = async (facts) => {
    const existingLower = new Set(memories.map((m) => m.fact.toLowerCase()));
    const fresh = facts.filter((f) => f && !existingLower.has(f.toLowerCase()));
    if (fresh.length === 0) return;

    if (user && supabase) {
      const rows = fresh.map((fact) => ({ user_id: user.id, fact }));
      const { data } = await supabase.from("memories").insert(rows).select();
      if (data) setMemories((prev) => [...data, ...prev]);
    } else {
      const rows = fresh.map((fact, i) => ({ id: `mem-${Date.now()}-${i}`, fact }));
      setMemories((prev) => {
        const updated = [...rows, ...prev];
        localStorage.setItem("omni_memories", JSON.stringify(updated));
        return updated;
      });
    }
    showToast(`Memory saved (${fresh.length})`);
  };

  const deleteMemory = async (id) => {
    if (user && supabase) await supabase.from("memories").delete().eq("id", id);
    setMemories((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      if (!user) localStorage.setItem("omni_memories", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteChat = async (id, e) => {
    e.stopPropagation();
    if (user && supabase) await supabase.from("chats").delete().eq("id", id);
    setChats((prev) => {
      const updated = prev.filter((c) => c.id !== id);
      if (!user) localStorage.setItem("omni_chats", JSON.stringify(updated));
      return updated;
    });
    if (currentChatId === id) {
      setCurrentChatId(null);
      setMessages([]);
    }
  };

  const startNewChat = () => {
    setWorkspace("chat");
    setCurrentChatId(null);
    setMessages([]);
    setPendingImage(null);
    setDrawerOpen(false);
  };

  const openChat = (chat) => {
    setWorkspace("chat");
    setCurrentChatId(chat.id);
    setMessages(chat.messages || []);
    if (chat.model && MODELS.some((m) => m.id === chat.model)) setModel(chat.model);
    setDrawerOpen(false);
  };

  const handleChatPhotoPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPendingImage(await compressImage(file));
    } catch {
      showToast("Photo load nahi ho payi");
    }
  };

  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return showToast("Voice input supported nahi hai");
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const t = e.results?.[0]?.[0]?.transcript || "";
      setInput((prev) => (prev ? `${prev} ${t}` : t));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if ((!text && !pendingImage) || loading) return;

    const autoArtifact =
      artifactMode ||
      /\b(build|create|bana|banao|make)\b.*\b(app|website|game|calculator|page|dashboard|landing|timer|portfolio)\b/i.test(
        text
      );

    const userMsg = {
      role: "user",
      content: text || "Is photo ko dhyan se samjhao.",
      ...(pendingImage
        ? {
            image: { mimeType: pendingImage.mimeType, data: pendingImage.data },
            imagePreview: pendingImage.preview,
          }
        : {}),
    };

    const afterUser = [...messages, userMsg];
    setMessages(afterUser);
    setInput("");
    setPendingImage(null);
    setLoading(true);

    const activeChatId = await saveChatToStore(afterUser, currentChatId);

    try {
      const apiMessages = afterUser.slice(-14).map((m, i, arr) => ({
        role: m.role,
        content: m.content,
        ...(i === arr.length - 1 && m.image ? { image: m.image } : {}),
      }));

      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: apiMessages,
          deepVerify,
          webSearch,
          artifactMode: autoArtifact,
          memories: memories.map((m) => m.fact),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      const afterAI = [
        ...afterUser,
        { role: "assistant", content: data.reply, model, sources: data.sources || [] },
      ];
      setMessages(afterAI);
      await saveChatToStore(afterAI, activeChatId);

      if (Array.isArray(data.newMemories) && data.newMemories.length > 0) {
        await addMemories(data.newMemories);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err.message}`, isError: true },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // --- Artifact Live Iteration ---
  const iterateArtifact = async () => {
    if (!iterateInput.trim() || !activeArtifact || iterating) return;
    setIterating(true);
    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          systemOverride:
            "Update the given HTML app according to the user's request. Return ONLY the complete updated HTML code starting with <!DOCTYPE html> and nothing else (no markdown fences).",
          messages: [
            {
              role: "user",
              content: `CURRENT HTML:\n${activeArtifact.code}\n\nREQUESTED CHANGE:\n${iterateInput.trim()}`,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      const cleanHtml = data.reply
        .replace(/^```html\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      setActiveArtifact((prev) => ({ ...prev, code: cleanHtml }));
      setIterateInput("");
      showToast("Preview updated!");
    } catch (err) {
      showToast(`Update error: ${err.message}`);
    } finally {
      setIterating(false);
    }
  };

  // --- Live Voice & Camera Studio ---
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
    } catch {
      showToast("Camera permission nahi mili");
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const captureCameraFrame = () => {
    if (!videoRef.current || !cameraOn) return null;
    const v = videoRef.current;
    const canvas = document.createElement("canvas");
    const w = Math.min(v.videoWidth || 640, 720);
    const h = Math.round(((v.videoHeight || 480) * w) / (v.videoWidth || 640));
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(v, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return { mimeType: "image/jpeg", data: dataUrl.split(",")[1], preview: dataUrl };
  };

  const speakText = (text, onDone) => {
    if (!window.speechSynthesis || !liveAutoSpeak) {
      onDone?.();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, ""));
    utter.lang = "hi-IN";
    utter.rate = 1.03;
    utter.onstart = () => setLiveSpeaking(true);
    utter.onend = () => {
      setLiveSpeaking(false);
      onDone?.();
    };
    utter.onerror = () => {
      setLiveSpeaking(false);
      onDone?.();
    };
    window.speechSynthesis.speak(utter);
  };

  const sendLiveTurn = async (spokenText) => {
    const prompt = (spokenText || liveInput).trim();
    if (!prompt || liveThinking) return;
    setLiveInput("");
    setLiveThinking(true);
    setLiveStatus("Thinking...");

    const frame = cameraOn ? captureCameraFrame() : liveShot;
    const nextHistory = [...liveTranscript, { role: "user", content: prompt }];
    setLiveTranscript(nextHistory);

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          systemOverride:
            "You are OmniAI Live, a warm, natural voice assistant. Keep replies concise (2-4 crisp sentences), spoken-friendly (no markdown symbols or bullet lists), and reply in the user's exact language/Hinglish.",
          messages: [
            ...nextHistory.slice(-8, -1),
            {
              role: "user",
              content: prompt,
              ...(frame ? { image: { mimeType: frame.mimeType, data: frame.data } } : {}),
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Live error");

      setLiveTranscript((prev) => [...prev, { role: "assistant", content: data.reply }]);
      setLiveStatus("Speaking...");
      speakText(data.reply, () => setLiveStatus("Tap the orb to talk again"));
    } catch (err) {
      setLiveStatus(`Error: ${err.message}`);
    } finally {
      setLiveThinking(false);
    }
  };

  const toggleLiveOrb = () => {
    if (liveSpeaking) {
      window.speechSynthesis?.cancel();
      setLiveSpeaking(false);
      setLiveStatus("Stopped. Tap to speak");
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setLiveStatus("Voice mic unavailable here — niche type karke bhejein");
      return;
    }
    if (liveListening) {
      liveRecRef.current?.stop();
      setLiveListening(false);
      setLiveStatus("Tap the orb to start talking");
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onstart = () => {
      setLiveListening(true);
      setLiveStatus("Listening... Boliye");
    };
    rec.onresult = (e) => {
      const t = e.results?.[0]?.[0]?.transcript || "";
      setLiveListening(false);
      if (t) sendLiveTurn(t);
    };
    rec.onerror = () => {
      setLiveListening(false);
      setLiveStatus("Mic sun nahi paya — dobara tap karein");
    };
    rec.onend = () => setLiveListening(false);
    liveRecRef.current = rec;
    rec.start();
  };

  // --- NotebookLM Handlers ---
  const addNoteSource = () => {
    if (!noteInput.trim()) return;
    setSources((prev) => [{ id: Date.now(), name: `Note #${prev.length + 1}`, content: noteInput.trim() }, ...prev]);
    setNoteInput("");
    showToast("Note added");
  };

  const handleNbTextFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setSources((prev) => [{ id: Date.now(), name: file.name, content: text.slice(0, 30000) }, ...prev]);
    showToast(`${file.name} added`);
  };

  const handleNbPhotoOCR = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setNbLoading(true);
    try {
      const compressed = await compressImage(file, 1280, 0.82);
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          systemOverride:
            "You are a precise OCR engine. Extract ALL readable text cleanly in its original language. Output only extracted text.",
          messages: [
            {
              role: "user",
              content: "Extract all text from this page cleanly.",
              image: { mimeType: compressed.mimeType, data: compressed.data },
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "OCR failed");
      setSources((prev) => [{ id: Date.now(), name: `Book Scan #${prev.length + 1}`, content: data.reply }, ...prev]);
      showToast("Book photo scanned!");
    } catch (err) {
      showToast(`Scan error: ${err.message}`);
    } finally {
      setNbLoading(false);
    }
  };

  const runNotebookTask = async (customTask) => {
    const query = customTask || nbQuestion.trim();
    if (!query || sources.length === 0 || nbLoading) return;
    setNbLoading(true);
    try {
      const combined = sources
        .map((s) => `=== SOURCE: ${s.name} ===\n${s.content}`)
        .join("\n\n")
        .slice(0, 45000);
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          systemOverride:
            "You are Notebook Studio AI. Answer strictly based on the provided sources and cite source names in brackets.",
          messages: [{ role: "user", content: `${combined}\n\nTASK:\n${query}` }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Notebook error");
      setNbAnswer(data.reply);
      if (!customTask) setNbQuestion("");
    } catch (err) {
      setNbAnswer(`Error: ${err.message}`);
    } finally {
      setNbLoading(false);
    }
  };

  const toggleNbSpeak = () => {
    if (!nbAnswer || !window.speechSynthesis) return;
    if (nbSpeaking) {
      window.speechSynthesis.cancel();
      setNbSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(nbAnswer.replace(/[*#`]/g, ""));
    utter.lang = "hi-IN";
    utter.onend = () => setNbSpeaking(false);
    utter.onerror = () => setNbSpeaking(false);
    window.speechSynthesis.speak(utter);
    setNbSpeaking(true);
  };

  // --- Gamma Slide Builder ---
  const generateDeck = async () => {
    if (!deckTopic.trim() || deckLoading) return;
    setDeckLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          jsonMode: true,
          systemOverride:
            'Return ONLY valid JSON: {"slides":[{"title":"...","subtitle":"...","bullets":["...","...","..."]}]}. Create 6 crisp, impactful slides.',
          messages: [{ role: "user", content: `Create a presentation on: ${deckTopic.trim()}` }],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Deck error");
      const parsed = JSON.parse(data.reply.replace(/```json|```/g, "").trim());
      setSlides(parsed.slides || []);
      setSlideIdx(0);
    } catch (err) {
      showToast(`Slide error: ${err.message}`);
    } finally {
      setDeckLoading(false);
    }
  };

  if (!authReady) {
    return <div className="h-[100dvh] bg-zinc-950 flex items-center justify-center text-zinc-400 text-sm">Loading OmniAI...</div>;
  }

  if (!user && !guestMode) {
    return (
      <div className="min-h-[100dvh] bg-zinc-950 text-zinc-100 flex items-center justify-center p-5">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-white leading-tight">OmniAI</h1>
              <p className="text-xs text-zinc-400">All-in-One AI Super App</p>
            </div>
          </div>
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500" />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAuth("login")} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500" />
          <div className="flex gap-2">
            <button disabled={authLoading} onClick={() => handleAuth("login")} className="flex-1 bg-indigo-600 hover:bg-indigo-500 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50">Log In</button>
            <button disabled={authLoading} onClick={() => handleAuth("signup")} className="flex-1 bg-zinc-800 hover:bg-zinc-700 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50">Sign Up</button>
          </div>
          {authMsg && <p className="text-xs text-amber-400">{authMsg}</p>}
          <button onClick={() => setGuestMode(true)} className="w-full text-xs text-zinc-400 hover:text-zinc-200 underline pt-1">Continue in Device Mode</button>
        </div>
      </div>
    );
  }

  const themeObj = SLIDE_THEMES[deckTheme] || SLIDE_THEMES.gold;

  return (
    <div className="flex h-[100dvh] bg-zinc-950 text-zinc-100 overflow-hidden relative">
      {drawerOpen && <div onClick={() => setDrawerOpen(false)} className="fixed inset-0 bg-black/60 z-30 md:hidden" />}

      {/* Sidebar Drawer */}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-72 bg-zinc-900 border-r border-zinc-800 flex flex-col transition-transform duration-200 ${drawerOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <div className="p-3.5 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-white">
            <Sparkles className="w-4 h-4 text-amber-400" /> OmniAI OS
          </div>
          <button onClick={() => setDrawerOpen(false)} className="md:hidden text-zinc-400"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-2 pt-2 grid grid-cols-2 gap-1">
          <button onClick={() => setSidebarTab("chats")} className={`py-1.5 rounded-lg text-xs font-medium ${sidebarTab === "chats" ? "bg-indigo-600 text-white" : "text-zinc-400"}`}>
            Chats ({chats.length})
          </button>
          <button onClick={() => setSidebarTab("memory")} className={`py-1.5 rounded-lg text-xs font-medium ${sidebarTab === "memory" ? "bg-indigo-600 text-white" : "text-zinc-400"}`}>
            Memory ({memories.length})
          </button>
        </div>

        {sidebarTab === "chats" ? (
          <div className="flex-1 flex flex-col overflow-hidden p-2.5 space-y-2">
            <button onClick={startNewChat} className="w-full flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white py-2 rounded-xl text-xs font-medium">
              <Plus className="w-4 h-4" /> New Chat
            </button>
            <div className="flex-1 overflow-y-auto space-y-1">
              {chats.length === 0 && <p className="text-xs text-zinc-500 text-center py-6">No saved chats yet.</p>}
              {chats.map((c) => (
                <div key={c.id} onClick={() => openChat(c)} className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs ${currentChatId === c.id && workspace === "chat" ? "bg-indigo-600/20 border border-indigo-500/40 text-white" : "text-zinc-300 hover:bg-zinc-800/80"}`}>
                  <span className="truncate pr-2">{c.title}</span>
                  <button onClick={(e) => deleteChat(c.id, e)} className="text-zinc-500 hover:text-red-400 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden p-2.5 space-y-2">
            <div className="flex gap-1.5">
              <input value={manualMemory} onChange={(e) => setManualMemory(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && manualMemory.trim()) { addMemories([manualMemory.trim()]); setManualMemory(""); } }} placeholder="Add memory..." className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs outline-none" />
              <button onClick={() => { if (!manualMemory.trim()) return; addMemories([manualMemory.trim()]); setManualMemory(""); }} className="bg-indigo-600 px-2.5 rounded-lg text-xs"><Plus className="w-3.5 h-3.5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {memories.length === 0 && <p className="text-xs text-zinc-500 text-center py-6">Chat mein apna naam ya goals batayein — auto save hoga.</p>}
              {memories.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-2 bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5 text-xs text-zinc-300">
                  <span>{m.fact}</span>
                  <button onClick={() => deleteMemory(m.id)} className="text-zinc-500 hover:text-red-400 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <span className="truncate pr-2">{user ? user.email : "Local Mode"}</span>
          {user ? (
            <button onClick={() => supabase?.auth.signOut()} className="flex items-center gap-1 text-red-400 shrink-0"><LogOut className="w-3.5 h-3.5" /> Logout</button>
          ) : (
            supabase && <button onClick={() => setGuestMode(false)} className="text-indigo-400 shrink-0">Log In</button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 max-w-3xl mx-auto w-full">
        {/* Top Header */}
        <header className="flex items-center justify-between px-3 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setDrawerOpen(true)} className="md:hidden p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 shrink-0">
              <Menu className="w-4 h-4" />
            </button>
            {workspace === "chat" ? (
              <select value={model} onChange={(e) => setModel(e.target.value)} className="bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-100 outline-none max-w-[155px] truncate">
                {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            ) : (
              <span className="text-sm font-semibold text-white capitalize">{workspace} Studio</span>
            )}
          </div>

          {workspace === "chat" && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button onClick={() => setArtifactMode(!artifactMode)} className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition ${artifactMode ? "bg-amber-500/15 border-amber-500/40 text-amber-300" : "bg-zinc-900 border-zinc-800 text-zinc-400"}`}>
                <Wand2 className="w-3.5 h-3.5" /> Build
              </button>
              <button onClick={() => setWebSearch(!webSearch)} className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition ${webSearch ? "bg-sky-500/15 border-sky-500/40 text-sky-300" : "bg-zinc-900 border-zinc-800 text-zinc-400"}`}>
                <Globe className="w-3.5 h-3.5" /> Web
              </button>
              <button onClick={() => setDeepVerify(!deepVerify)} title="Zero-Mistake Verify" className={`p-1.5 rounded-lg border transition ${deepVerify ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "bg-zinc-900 border-zinc-800 text-zinc-400"}`}>
                <ShieldCheck className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </header>

        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-indigo-600 text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" /> {toast}
          </div>
        )}

        {/* TAB 1: OMNICHAT */}
        {workspace === "chat" && (
          <>
            <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-amber-400" />
                  </div>
                  <h1 className="text-xl font-semibold text-white">OmniAI Ready</h1>
                  <p className="text-xs text-zinc-400 max-w-xs">
                    Chat, Photo Vision, Live Web Search, aur "Build" button se interactive apps bana kar live preview dekhein.
                  </p>
                </div>
              )}

              {messages.map((m, idx) => (
                <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[90%] rounded-2xl px-4 py-3 space-y-2 ${m.role === "user" ? "bg-indigo-600 text-white rounded-br-sm" : m.isError ? "bg-red-950/50 border border-red-800/60 text-red-200 rounded-bl-sm" : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-sm"}`}>
                    {m.role === "assistant" && !m.isError && (
                      <div className="text-[11px] text-amber-400 font-medium">
                        {MODELS.find((x) => x.id === m.model)?.label || "OmniAI"}
                      </div>
                    )}
                    {m.imagePreview && <img src={m.imagePreview} alt="Upload" className="rounded-xl max-h-56 w-auto object-cover border border-white/15" />}
                    {!m.imagePreview && m.hadImage && <div className="text-[11px] opacity-75 italic">[Photo attached]</div>}
                    <MessageContent text={m.content} onOpenArtifact={(art) => { setActiveArtifact(art); setArtifactTab("preview"); }} />
                    {Array.isArray(m.sources) && m.sources.length > 0 && (
                      <div className="pt-2 border-t border-zinc-800 flex flex-wrap gap-1.5">
                        {m.sources.map((s, i) => (
                          <a key={i} href={s.uri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-zinc-950 border border-zinc-800 text-[11px] text-sky-300 px-2.5 py-1 rounded-lg max-w-[200px]">
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{s.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 text-xs text-zinc-400 animate-pulse">
                    {artifactMode ? "Interactive App build kar raha hoon..." : webSearch ? "Live web search kar raha hoon..." : "Soch kar verify kar raha hoon..."}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </main>

            <div className="px-3 pb-2 pt-1.5 border-t border-zinc-800/80 bg-zinc-950 space-y-2">
              {pendingImage && (
                <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl p-2 w-fit">
                  <img src={pendingImage.preview} alt="Preview" className="w-11 h-11 rounded-lg object-cover" />
                  <span className="text-xs text-zinc-300">Photo ready</span>
                  <button onClick={() => setPendingImage(null)} className="p-1 text-zinc-400"><X className="w-4 h-4" /></button>
                </div>
              )}
              <div className="flex items-end gap-1.5 bg-zinc-900 border border-zinc-800 rounded-2xl p-1.5 focus-within:border-indigo-500/60">
                <input ref={imageInputRef} type="file" accept="image/*" onChange={handleChatPhotoPick} className="hidden" />
                <button onClick={() => imageInputRef.current?.click()} className="p-2.5 rounded-xl text-zinc-400 hover:text-white"><ImageIcon className="w-4 h-4" /></button>
                <button onClick={toggleVoice} className={`p-2.5 rounded-xl ${listening ? "bg-red-600 text-white" : "text-zinc-400 hover:text-white"}`}>{listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}</button>
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                  placeholder={artifactMode ? "Koi bhi app ya website describe karo..." : "Kuch bhi puchho..."}
                  className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none resize-none py-2 max-h-28"
                />
                <button onClick={sendMessage} disabled={loading || (!input.trim() && !pendingImage)} className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: LIVE VOICE & CAMERA STUDIO */}
        {workspace === "live" && (
          <main className="flex-1 flex flex-col items-center justify-between p-4 overflow-y-auto">
            {cameraOn ? (
              <div className="relative w-full max-w-sm rounded-2xl overflow-hidden border border-zinc-800 bg-black">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-48 object-cover" />
                <button onClick={stopCamera} className="absolute top-2 right-2 bg-black/70 text-white p-1.5 rounded-full"><X className="w-4 h-4" /></button>
              </div>
            ) : liveShot ? (
              <div className="relative w-full max-w-sm rounded-2xl overflow-hidden border border-zinc-800">
                <img src={liveShot.preview} alt="Screen" className="w-full h-40 object-cover" />
                <button onClick={() => setLiveShot(null)} className="absolute top-2 right-2 bg-black/70 text-white p-1.5 rounded-full"><X className="w-4 h-4" /></button>
              </div>
            ) : <div />}

            <div className="flex flex-col items-center space-y-5 my-4">
              <button
                onClick={toggleLiveOrb}
                className={`w-36 h-36 rounded-full flex flex-col items-center justify-center transition-all shadow-2xl border-2 ${
                  liveListening
                    ? "bg-gradient-to-br from-rose-600 to-indigo-600 border-rose-300 scale-105 animate-pulse"
                    : liveSpeaking
                    ? "bg-gradient-to-br from-emerald-500 to-indigo-600 border-emerald-300 animate-pulse"
                    : "bg-gradient-to-br from-indigo-600 via-purple-600 to-amber-500 border-white/20"
                }`}
              >
                <Radio className="w-10 h-10 text-white mb-1" />
                <span className="text-[11px] font-semibold tracking-wide text-white uppercase">
                  {liveListening ? "Listening" : liveSpeaking ? "Speaking" : liveThinking ? "Thinking" : "Tap to Talk"}
                </span>
              </button>
              <p className="text-xs text-zinc-400 text-center max-w-xs">{liveStatus}</p>

              {liveTranscript.length > 0 && (
                <div className="w-full max-w-md bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3 max-h-32 overflow-y-auto space-y-2 text-xs">
                  {liveTranscript.slice(-4).map((m, i) => (
                    <div key={i} className={m.role === "user" ? "text-indigo-300" : "text-zinc-200"}>
                      <b>{m.role === "user" ? "You: " : "OmniAI: "}</b>{m.content}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="w-full max-w-md space-y-2.5">
              <div className="flex items-center justify-center gap-2">
                <input ref={liveShotRef} type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { stopCamera(); setLiveShot(await compressImage(f)); } }} className="hidden" />
                <button onClick={cameraOn ? stopCamera : startCamera} className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border ${cameraOn ? "bg-indigo-600 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-800 text-zinc-300"}`}>
                  <Camera className="w-3.5 h-3.5" /> {cameraOn ? "Camera ON" : "Live Camera"}
                </button>
                <button onClick={() => liveShotRef.current?.click()} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-zinc-900 border border-zinc-800 text-zinc-300">
                  <ImageIcon className="w-3.5 h-3.5" /> Screenshot
                </button>
                <button onClick={() => setLiveAutoSpeak(!liveAutoSpeak)} className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300">
                  {liveAutoSpeak ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
                </button>
              </div>
              <div className="flex gap-2">
                <input value={liveInput} onChange={(e) => setLiveInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendLiveTurn()} placeholder="Ya type karke Live AI se baat karein..." className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none" />
                <button onClick={() => sendLiveTurn()} disabled={liveThinking || !liveInput.trim()} className="bg-indigo-600 px-4 rounded-xl text-white disabled:opacity-40"><Send className="w-4 h-4" /></button>
              </div>
            </div>
          </main>
        )}

        {/* TAB 3: NOTEBOOK STUDIO */}
        {workspace === "notebook" && (
          <main className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-semibold text-white">Sources ({sources.length})</h2>
                <div className="flex gap-2">
                  <input ref={nbPhotoRef} type="file" accept="image/*" onChange={handleNbPhotoOCR} className="hidden" />
                  <input ref={nbFileRef} type="file" accept=".txt,.md,.csv" onChange={handleNbTextFile} className="hidden" />
                  <button disabled={nbLoading} onClick={() => nbPhotoRef.current?.click()} className="flex items-center gap-1.5 bg-indigo-600 px-3 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-50"><Camera className="w-3.5 h-3.5" /> Scan Book</button>
                  <button onClick={() => nbFileRef.current?.click()} className="flex items-center gap-1.5 bg-zinc-800 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-200"><FileText className="w-3.5 h-3.5" /> .txt</button>
                </div>
              </div>
              <div className="flex gap-2">
                <textarea rows={2} value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="Notes paste karein..." className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-xs outline-none" />
                <button onClick={addNoteSource} className="bg-zinc-800 px-3 rounded-xl text-xs font-medium">Add</button>
              </div>
              {sources.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sources.map((s) => (
                    <div key={s.id} className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-lg text-xs text-zinc-300">
                      <span className="max-w-[140px] truncate">{s.name}</span>
                      <button onClick={() => setSources((p) => p.filter((x) => x.id !== s.id))}><X className="w-3 h-3 text-zinc-500" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button disabled={nbLoading || !sources.length} onClick={() => runNotebookTask("Create a crisp exam revision summary with bullet points.")} className="bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-40">Smart Summary</button>
              <button disabled={nbLoading || !sources.length} onClick={() => runNotebookTask("Create 6 important exam Q&A flashcards from these sources.")} className="bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-40">Exam Quiz</button>
              <button disabled={nbLoading || !sources.length} onClick={() => runNotebookTask("Explain these notes like a friendly teacher in a 2-minute spoken audio lesson.")} className="bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl text-xs font-medium disabled:opacity-40">Audio Lesson</button>
              {nbAnswer && (
                <button onClick={toggleNbSpeak} className="ml-auto flex items-center gap-1.5 bg-indigo-600 px-3 py-2 rounded-xl text-xs font-medium text-white">
                  {nbSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />} {nbSpeaking ? "Stop" : "Listen"}
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input value={nbQuestion} onChange={(e) => setNbQuestion(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runNotebookTask()} placeholder="Apne notes se kuch bhi puchho..." className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none" />
              <button disabled={nbLoading || !sources.length || !nbQuestion.trim()} onClick={() => runNotebookTask()} className="bg-indigo-600 px-4 rounded-xl text-sm font-medium disabled:opacity-40">Ask</button>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 min-h-[200px]">
              {nbLoading ? <p className="text-xs text-zinc-400 animate-pulse">Sources analyze kar raha hoon...</p> : nbAnswer ? <MessageContent text={nbAnswer} /> : <p className="text-xs text-zinc-500">Book photo scan karein ya notes paste karein.</p>}
            </div>
          </main>
        )}

        {/* TAB 4: GAMMA SLIDE BUILDER */}
        {workspace === "slides" && (
          <main className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="flex gap-2">
              <input value={deckTopic} onChange={(e) => setDeckTopic(e.target.value)} onKeyDown={(e) => e.key === "Enter" && generateDeck()} placeholder="Presentation topic likhein..." className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm outline-none" />
              <button onClick={generateDeck} disabled={deckLoading || !deckTopic.trim()} className="bg-indigo-600 px-4 rounded-xl text-sm font-medium disabled:opacity-40">
                {deckLoading ? "Building..." : "Generate"}
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {Object.entries(SLIDE_THEMES).map(([key, t]) => (
                <button key={key} onClick={() => setDeckTheme(key)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border shrink-0 ${deckTheme === key ? "bg-indigo-600 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-800 text-zinc-400"}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {slides.length > 0 ? (
              <div className="space-y-4">
                <div className={`bg-gradient-to-br ${themeObj.bg} border rounded-2xl p-6 md:p-8 min-h-[300px] flex flex-col justify-center`}>
                  <div className={`text-xs font-semibold mb-2 ${themeObj.accent}`}>Slide {slideIdx + 1} / {slides.length}</div>
                  <h2 className="text-2xl font-bold mb-1.5">{slides[slideIdx]?.title}</h2>
                  <p className={`text-sm mb-5 ${themeObj.sub}`}>{slides[slideIdx]?.subtitle}</p>
                  <ul className="space-y-2 text-sm list-disc pl-5">
                    {slides[slideIdx]?.bullets?.map((b, i) => <li key={i}>{b}</li>)}
                  </ul>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button disabled={slideIdx === 0} onClick={() => setSlideIdx((i) => i - 1)} className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 px-3.5 py-2 rounded-xl text-xs disabled:opacity-40"><ChevronLeft className="w-4 h-4" /> Prev</button>
                  <button onClick={() => window.print()} className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 px-3.5 py-2 rounded-xl text-xs"><Printer className="w-3.5 h-3.5" /> Print / PDF</button>
                  <button disabled={slideIdx === slides.length - 1} onClick={() => setSlideIdx((i) => i + 1)} className="flex items-center gap-1 bg-indigo-600 px-3.5 py-2 rounded-xl text-xs disabled:opacity-40">Next <ChevronRight className="w-4 h-4" /></button>
                </div>
              </div>
            ) : (
              <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-500">
                Upar koi bhi topic likhein — 6 visual slides seconds mein ready ho jayengi.
              </div>
            )}
          </main>
        )}

        {/* Bottom Mobile Navigation Bar */}
        <nav className="grid grid-cols-4 border-t border-zinc-800/90 bg-zinc-950 px-2 py-1.5">
          {[
            { id: "chat", label: "Chat", icon: MessageSquare },
            { id: "live", label: "Live", icon: Radio },
            { id: "notebook", label: "Notebook", icon: BookOpen },
            { id: "slides", label: "Slides", icon: Presentation },
          ].map((item) => {
            const Icon = item.icon;
            const active = workspace === item.id;
            return (
              <button key={item.id} onClick={() => setWorkspace(item.id)} className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition ${active ? "text-amber-400" : "text-zinc-500"}`}>
                <Icon className="w-4 h-4 mb-0.5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* CLAUDE ARTIFACTS / LIVE PREVIEW STUDIO MODAL */}
      {activeArtifact && (
        <div className="fixed inset-0 z-50 bg-zinc-950 flex flex-col">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-zinc-800 bg-zinc-900">
            <div className="flex items-center gap-2 min-w-0">
              <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-sm font-semibold text-white truncate">{activeArtifact.title}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button onClick={() => setArtifactTab("preview")} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${artifactTab === "preview" ? "bg-indigo-600 text-white" : "bg-zinc-800 text-zinc-300"}`}>Preview</button>
              <button onClick={() => setArtifactTab("code")} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${artifactTab === "code" ? "bg-indigo-600 text-white" : "bg-zinc-800 text-zinc-300"}`}>Code</button>
              <button onClick={() => downloadFile("omniai-app.html", activeArtifact.code)} className="p-1.5 rounded-lg bg-zinc-800 text-zinc-200"><Download className="w-4 h-4" /></button>
              <button onClick={() => setActiveArtifact(null)} className="p-1.5 rounded-lg bg-zinc-800 text-zinc-200"><X className="w-4 h-4" /></button>
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            {artifactTab === "preview" ? (
              <iframe title="Artifact Live Preview" sandbox="allow-scripts allow-forms allow-modals" srcDoc={activeArtifact.code} className="w-full h-full bg-white border-0" />
            ) : (
              <textarea
                value={activeArtifact.code}
                onChange={(e) => setActiveArtifact((prev) => ({ ...prev, code: e.target.value }))}
                className="w-full h-full bg-zinc-950 text-emerald-300 font-mono text-xs p-3 outline-none resize-none"
              />
            )}
          </div>

          <div className="p-2.5 border-t border-zinc-800 bg-zinc-900 flex gap-2">
            <input
              value={iterateInput}
              onChange={(e) => setIterateInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && iterateArtifact()}
              placeholder="Isme kuch change karwana ho toh likhein (e.g. color dark gold kar do)..."
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
            <button onClick={iterateArtifact} disabled={iterating || !iterateInput.trim()} className="bg-indigo-600 px-3.5 rounded-xl text-xs font-medium text-white disabled:opacity-40">
              {iterating ? "Updating..." : "Update"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
