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
    } = body;

    const geminiKey = process.env.GEMINI_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    const memoryContext =
      Array.isArray(memories) && memories.length > 0
        ? `\n\nLONG-TERM USER MEMORY (Remember and use naturally without saying "according to my memory"):\n${memories
            .map((m) => `- ${m}`)
            .join("\n")}`
        : "";

    const memoryInstruction = `\n\nMEMORY EXTRACTION RULE: If the user shares a lasting personal detail (name, city, study/work, goals, preferences, or standing rules for future chats) NOT already in memory, append each new fact on its own line at the very end using this exact format: [[MEM: short clear fact]]. Only save genuinely lasting facts. Never mention this tag in your normal reply.`;

    const basePrompt = deepVerify
      ? "You are OmniAI, an ultra-accurate AI assistant. Read the prompt carefully, verify facts and logic internally before answering, never rush or guess, and reply naturally in the user's exact language/script."
      : "You are OmniAI, a fast, helpful AI assistant. Reply naturally in the user's exact language/script.";

    const systemPrompt = basePrompt + memoryContext + memoryInstruction;
    const cleanMessages = messages.filter((m) => m?.content && m.content.trim().length > 0);

    let rawReply = "";
    let provider = "";

    if (model.startsWith("gemini-") && geminiKey) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: cleanMessages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({ error: data?.error?.message || "Gemini API error" });
      }
      rawReply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response generated.";
      provider = "Google Gemini";
    } else if (openRouterKey) {
      const orModel = model.startsWith("gemini-") ? `google/${model}` : model;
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
          messages: [{ role: "system", content: systemPrompt }, ...cleanMessages],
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
        error: "API Key missing. Vercel Environment Variables mein GEMINI_API_KEY (ya OPENROUTER_API_KEY) add karein.",
      });
    }

    const newMemories = [];
    const reply = rawReply
      .replace(/\[\[MEM:\s*(.*?)\]\]/g, (_match, fact) => {
        const cleanFact = fact.trim();
        if (cleanFact && !memories.includes(cleanFact)) {
          newMemories.push(cleanFact);
        }
        return "";
      })
      .trim();

    return res.status(200).json({ reply, newMemories, provider });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
