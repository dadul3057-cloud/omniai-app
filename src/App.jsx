import React, { useState, useRef, useEffect } from "react";
import { Send, Mic, MicOff, Sparkles, ShieldCheck, Copy, Check, RotateCcw } from "lucide-react";

const MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", tag: "Free Ready" },
  { id: "openai/gpt-4o-mini", label: "ChatGPT (GPT-4o)", tag: "OpenRouter" },
  { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet", tag: "OpenRouter" },
  { id: "x-ai/grok-3-mini", label: "Grok", tag: "OpenRouter" },
  { id: "perplexity/sonar", label: "Perplexity Search", tag: "OpenRouter" },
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
  const [model, setModel] = useState(MODELS[0].id);
  const [deepVerify, setDeepVerify] = useState(true);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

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

    const updated = [...messages, { role: "user", content: text }];
    setMessages(updated);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: updated, deepVerify }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");

      setMessages((prev) => [...prev, { role: "assistant", content: data.reply, model }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err.message}`, isError: true },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] bg-zinc-950 text-zinc-100 max-w-3xl mx-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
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
            onClick={() => setMessages([])}
            title="New Chat"
            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-indigo-400" />
            </div>
            <h1 className="text-xl font-semibold text-white">OmniAI Ready</h1>
            <p className="text-sm text-zinc-400 max-w-sm">
              Phase 1 Live Core: Real backend API, multi-model switcher, aur zero-mistake verification mode.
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

      {/* Bottom Input */}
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
  );
}
