export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const {
      model = "gemini-3.5-flash-lite",
      messages = [],
      deepVerify = true,
      memories = [],
      webSearch = false,
      artifactMode = false,
      jsonMode = false,
      systemOverride = "",
    } = body;

    const geminiKey = process.env.GEMINI_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    const memoryContext =
      !systemOverride && !jsonMode && Array.isArray(memories) && memories.length > 0
        ? `\n\nLONG-TERM USER MEMORY (Use naturally without announcing it):\n${memories
            .map((m) => `- ${m}`)
            .join("\n")}`
        : "";

    const memoryInstruction =
      !systemOverride && !jsonMode && !artifactMode
        ? `\n\nMEMORY RULE: If the user shares a lasting personal fact (name, city, study/work, goals, preferences, or standing rules) NOT already in memory, append each new fact on its own line at the very end as [[MEM: short fact]]. Never mention this tag in normal text.`
        : "";

    const artifactInstruction = artifactMode
      ? `\n\nCANVAS ARTIFACT MODE: Whenever the user asks to create, build, or update an app, website, calculator, game, dashboard, or interactive tool, return a brief 1-2 line intro followed by ONE complete, self-contained, responsive HTML file (with inline CSS and JS inside) wrapped in a single \`\`\`html code block. Make the UI modern, polished, mobile-friendly, and 100% functional.`
      : "";

    const basePrompt = systemOverride
      ? systemOverride
      : deepVerify
      ? "You are OmniAI, an ultra-accurate AI assistant. Read the user's prompt and any attached image carefully, verify logic and facts internally before answering, never rush or guess, and reply naturally in the user's exact language/script."
      : "You are OmniAI, a fast, helpful AI assistant. Reply naturally in the user's exact language/script.";

    const systemPrompt = basePrompt + artifactInstruction + memoryContext + memoryInstruction;
    const cleanMessages = messages.filter(
      (m) => (m?.content && m.content.trim().length > 0) || m?.image?.data
    );

    let rawReply = "";
    let sources = [];
    let provider = "";

    if (model.startsWith("gemini-") && geminiKey) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;

      const buildPayload = (useSearch) => ({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: cleanMessages.map((m) => {
          const parts = [];
          if (m.content && m.content.trim()) parts.push({ text: m.content });
          if (m.image?.data) {
            parts.push({
              inlineData: {
                mimeType: m.image.mimeType || "image/jpeg",
                data: m.image.data,
              },
            });
          }
          return { role: m.role === "assistant" ? "model" : "user", parts };
        }),
        ...(jsonMode ? { generationConfig: { responseMimeType: "application/json" } } : {}),
        ...(useSearch && !jsonMode ? { tools: [{ google_search: {} }] } : {}),
      });

      let response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(webSearch)),
      });
      let data = await response.json();

      if (!response.ok && webSearch) {
        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload(false)),
        });
        data = await response.json();
      }

      if (!response.ok) {
        return res.status(response.status).json({ error: data?.error?.message || "Gemini API error" });
      }

      const candidate = data?.candidates?.[0];
      rawReply =
        candidate?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "No response generated.";

      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      sources = chunks
        .filter((c) => c?.web?.uri)
        .map((c) => ({ title: c.web.title || c.web.uri, uri: c.web.uri }))
        .filter((item, idx, arr) => arr.findIndex((x) => x.uri === item.uri) === idx)
        .slice(0, 6);

      provider = "Google Gemini";
    } else if (openRouterKey) {
      const orModel = webSearch
        ? "perplexity/sonar"
        : model.startsWith("gemini-")
        ? `google/${model}`
        : model;

      const orMessages = cleanMessages.map((m) => {
        if (m.image?.data) {
          return {
            role: m.role,
            content: [
              { type: "text", text: m.content || "Analyze this image." },
              {
                type: "image_url",
                image_url: { url: `data:${m.image.mimeType || "image/jpeg"};base64,${m.image.data}` },
              },
            ],
          };
        }
        return { role: m.role, content: m.content };
      });

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openRouterKey}`,
          "HTTP-Referer": "https://omniai-app-gamma.vercel.app",
          "X-Title": "OmniAI",
        },
        body: JSON.stringify({
          model: orModel,
          messages: [{ role: "system", content: systemPrompt }, ...orMessages],
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({ error: data?.error?.message || "OpenRouter API error" });
      }
      rawReply = data?.choices?.[0]?.message?.content || "No response generated.";
      provider = "OpenRouter";
    } else {
      return res.status(400).json({
        error: "API Key missing. Vercel Environment Variables mein GEMINI_API_KEY add karein.",
      });
    }

    const newMemories = [];
    const reply =
      systemOverride || jsonMode
        ? rawReply.trim()
        : rawReply
            .replace(/\[\[MEM:\s*(.*?)\]\]/g, (_match, fact) => {
              const cleanFact = fact.trim();
              if (cleanFact && !memories.includes(cleanFact)) {
                newMemories.push(cleanFact);
              }
              return "";
            })
            .trim();

    return res.status(200).json({ reply, newMemories, sources, provider });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
