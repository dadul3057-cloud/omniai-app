export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { model = "gemini-3.5-flash-lite",    messages = [], deepVerify = true } = body;

    const geminiKey = process.env.GEMINI_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;

    const systemPrompt = deepVerify
      ? "You are OmniAI, an ultra-accurate AI assistant. Read the user's prompt carefully, verify facts and logic internally before responding, avoid rushing or guessing, and reply clearly in the user's language."
      : "You are OmniAI, a fast, helpful, and clear AI assistant. Reply in the user's language.";

    const cleanMessages = messages.filter((m) => m?.content && m.content.trim().length > 0);

    // 1. Direct Google Gemini API (Free tier via aistudio.google.com)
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

      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || "No response generated.";
      return res.status(200).json({ reply, provider: "Google Gemini" });
    }

    // 2. OpenRouter API (ChatGPT, Claude, Grok, Perplexity, Gemini)
    if (openRouterKey) {
      const orModel = model === "gemini-3.5-flash-lite" ? "google/gemini-3.5-flash-lite" : model;
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openRouterKey}`,
          "HTTP-Referer": "https://omniai.vercel.app",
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

      const reply = data?.choices?.[0]?.message?.content || "No response generated.";
      return res.status(200).json({ reply, provider: "OpenRouter" });
    }

    return res.status(400).json({
      error: "API Key missing. Vercel Project Settings > Environment Variables mein GEMINI_API_KEY add karke redeploy karein.",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
