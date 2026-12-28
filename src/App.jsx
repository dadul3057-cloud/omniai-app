import React, { useState, useRef, useEffect } from "react";
import {
  Send, Mic, MicOff, Sparkles, ShieldCheck, Copy, Check,
  Menu, X, Plus, Trash2, Brain, MessageSquare, LogOut
} from "lucide-react";
import { supabase } from "./supabase";

const MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  { id: "openai/gpt-4o-mini", label: "ChatGPT (GPT-4o)" },
  { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet" },
  { id: "x-ai/grok-3-mini", label: "Grok" },
  { id: "perplexity/sonar", label: "Perplexity Search" },
];

function MessageContent({ text }) {
  const [copiedIdx, setCopiedIdx] = useState(null);
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed break-words">
      {parts.map((part, idx) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const code = part.replace(/^```[a-zA-Z0-9]*\n?/, "").replace(/```$/, "");
          return (
            <div key={idx} className="rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 text-xs text-zinc-400">
                <span>Code</span>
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
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [guestMode, setGuestMode] = useState(!supabase);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState("chats");

  const [model, setModel] = useState(MODELS[0].id);
  const [deepVerify, setDeepVerify] = useState(true);
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [memories, setMemories] = useState([]);
  const [manualMemory, setManualMemory] = useState("");
  const [toast, setToast] = useState("");

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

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

      if (res.error) {
        setAuthMsg(res.error.message);
      } else if (mode === "signup" && !res.data.session) {
        setAuthMsg("Account ban gaya! Email check karein ya Supabase mein Confirm Email OFF karein.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const saveChatToStore = async (nextMessages, existingId) => {
    const title = (nextMessages.find((m) => m.role === "user")?.content || "New Chat").slice(0, 42);
    const now = new Date().toISOString();

    if (user && supabase) {
      if (existingId) {
        await supabase
          .from("chats")
          .update({ messages: nextMessages, model, updated_at: now })
          .eq("id", existingId);
        setChats((prev) =>
          prev
            .map((c) => (c.id === existingId ? { ...c, messages: nextMessages, model, updated_at: now } : c))
            .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        );
        return existingId;
      } else {
        const { data } = await supabase
          .from("chats")
          .insert({ user_id: user.id, title, model, messages: nextMessages, updated_at: now })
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
          ? prev.map((c) => (c.id === id ? { ...c, messages: nextMessages, model, updated_at: now } : c))
          : [{ id, title, model, messages: nextMessages, updated_at: now }, ...prev];
        localStorage.setItem("omni_chats", JSON.stringify(updated));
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
    if (user && supabase) {
      await supabase.from("memories").delete().eq("id", id);
    }
    setMemories((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      if (!user) localStorage.setItem("omni_memories", JSON.stringify(updated));
      return updated;
    });
  };

  const deleteChat = async (id, e) => {
    e.stopPropagation();
    if (user && supabase) {
      await supabase.from("chats").delete().eq("id", id);
    }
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
    setCurrentChatId(null);
    setMessages([]);
    setDrawerOpen(false);
  };

  const openChat = (chat) => {
    setCurrentChatId(chat.id);
    setMessages(chat.messages || []);
    if (chat.model && MODELS.some((m) => m.id === chat.model)) {
      setModel(chat.model);
    }
    setDrawerOpen(false);
  };

  const toggleVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const afterUser = [...messages, { role: "user", content: text }];
    setMessages(afterUser);
    setInput("");
    setLoading(true);

    const activeChatId = await saveChatToStore(afterUser, currentChatId);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: afterUser,
          deepVerify,
          memories: memories.map((m) => m.fact),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      const afterAI = [...afterUser, { role: "assistant", content: data.reply, model }];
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
              <p className="text-xs text-zinc-400">Cloud Login & Long-Term Memory</p>
            </div>
          </div>

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500"
          />
          <input
            type="password"
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAuth("login")}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500"
          />

          <div className="flex gap-2">
            <button
              disabled={authLoading}
              onClick={() => handleAuth("login")}
              className="flex-1 bg-indigo-600 hover:bg-indigo-500 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
            >
              Log In
            </button>
            <button
              disabled={authLoading}
              onClick={() => handleAuth("signup")}
              className="flex-1 bg-zinc-800 hover:bg-zinc-700 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
            >
              Sign Up
            </button>
          </div>

          {authMsg && <p className="text-xs text-amber-400">{authMsg}</p>}

          <button
            onClick={() => setGuestMode(true)}
            className="w-full text-xs text-zinc-400 hover:text-zinc-200 underline pt-1"
          >
            Continue without Login (Device Storage)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] bg-zinc-950 text-zinc-100 overflow-hidden relative">
      {drawerOpen && (
        <div
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 bg-black/60 z-30 md:hidden"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-72 bg-zinc-900 border-r border-zinc-800 flex flex-col transition-transform duration-200 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-3.5 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-white">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            OmniAI
          </div>
          <button onClick={() => setDrawerOpen(false)} className="md:hidden text-zinc-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-2 grid grid-cols-2 gap-1 border-b border-zinc-800">
          <button
            onClick={() => setSidebarTab("chats")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium ${
              sidebarTab === "chats" ? "bg-indigo-600 text-white" : "text-zinc-400 hover:bg-zinc-800"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Chats ({chats.length})
          </button>
          <button
            onClick={() => setSidebarTab("memory")}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium ${
              sidebarTab === "memory" ? "bg-indigo-600 text-white" : "text-zinc-400 hover:bg-zinc-800"
            }`}
          >
            <Brain className="w-3.5 h-3.5" /> Memory ({memories.length})
          </button>
        </div>

        {sidebarTab === "chats" ? (
          <div className="flex-1 flex flex-col overflow-hidden p-2.5 space-y-2">
            <button
              onClick={startNewChat}
              className="w-full flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white py-2.5 rounded-xl text-xs font-medium"
            >
              <Plus className="w-4 h-4" /> New Chat
            </button>
            <div className="flex-1 overflow-y-auto space-y-1">
              {chats.length === 0 && (
                <p className="text-xs text-zinc-500 text-center py-6">No saved chats yet.</p>
              )}
              {chats.map((c) => (
                <div
                  key={c.id}
                  onClick={() => openChat(c)}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs ${
                    currentChatId === c.id
                      ? "bg-indigo-600/20 border border-indigo-500/40 text-white"
                      : "text-zinc-300 hover:bg-zinc-800/80"
                  }`}
                >
                  <span className="truncate pr-2">{c.title}</span>
                  <button
                    onClick={(e) => deleteChat(c.id, e)}
                    className="text-zinc-500 hover:text-red-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden p-2.5 space-y-2.5">
            <div className="flex gap-1.5">
              <input
                value={manualMemory}
                onChange={(e) => setManualMemory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && manualMemory.trim()) {
                    addMemories([manualMemory.trim()]);
                    setManualMemory("");
                  }
                }}
                placeholder="Add memory manually..."
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs outline-none"
              />
              <button
                onClick={() => {
                  if (!manualMemory.trim()) return;
                  addMemories([manualMemory.trim()]);
                  setManualMemory("");
                }}
                className="bg-indigo-600 px-2.5 rounded-lg text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {memories.length === 0 && (
                <p className="text-xs text-zinc-500 text-center py-6">
                  Chat mein apna naam, goals ya pasand batayein — OmniAI khud yaad rakh lega.
                </p>
              )}
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-2 bg-zinc-950 border border-zinc-800/80 rounded-xl p-2.5 text-xs text-zinc-300"
                >
                  <span>{m.fact}</span>
                  <button onClick={() => deleteMemory(m.id)} className="text-zinc-500 hover:text-red-400 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-3 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
          <span className="truncate pr-2">{user ? user.email : "Guest (Local)"}</span>
          {user ? (
            <button
              onClick={() => supabase?.auth.signOut()}
              className="flex items-center gap-1 text-red-400 hover:text-red-300 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          ) : (
            supabase && (
              <button
                onClick={() => setGuestMode(false)}
                className="text-indigo-400 hover:text-indigo-300 shrink-0"
              >
                Log In
              </button>
            )
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 max-w-3xl mx-auto w-full">
        <header className="flex items-center justify-between px-3.5 py-3 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-100 outline-none"
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setDeepVerify(!deepVerify)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                deepVerify
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : "bg-zinc-900 border-zinc-800 text-zinc-400"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Verify
            </button>
            <button
              onClick={startNewChat}
              className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
              title="New Chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-indigo-600 text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" /> {toast}
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-indigo-400" />
              </div>
              <h1 className="text-xl font-semibold text-white">OmniAI v2 Ready</h1>
              <p className="text-sm text-zinc-400 max-w-sm">
                Saved chats + Auto Long-Term Memory ({memories.length} active) + Zero-Mistake Verification.
              </p>
            </div>
          )}

          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                  m.role === "user"
                    ? "bg-indigo-600 text-white rounded-br-sm"
                    : m.isError
                    ? "bg-red-950/50 border border-red-800/60 text-red-200 rounded-bl-sm"
                    : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-sm"
                }`}
              >
                {m.role === "assistant" && !m.isError && (
                  <div className="text-[11px] text-indigo-400 font-medium mb-1">
                    {MODELS.find((x) => x.id === m.model)?.label || "OmniAI"}
                  </div>
                )}
                <MessageContent text={m.content} />
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-400 animate-pulse">
                Soch kar verify kar raha hoon...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </main>

        <footer className="p-3 border-t border-zinc-800/80 bg-zinc-950">
          <div className="flex items-end gap-2 bg-zinc-900 border border-zinc-800 rounded-2xl p-2 focus-within:border-indigo-500/60 transition">
            <button
              onClick={toggleVoice}
              className={`p-2.5 rounded-xl transition ${
                listening ? "bg-red-600 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Kuch bhi puchho..."
              className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 outline-none resize-none py-2 max-h-32"
            />

            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
