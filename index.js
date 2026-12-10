import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Arayüz dosyaları ana dizindeyse veya public klasöründeyse uyumlu çalışır
const staticDir = process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : __dirname;
app.use(express.static(staticDir));

app.post("/api/chat", async (req, res) => {
  try {
    const { message, voiceEnabled, voiceId, groqApiKey } = req.body;
    const activeGroqKey = process.env.GROQ_API_KEY || groqApiKey;
    const activeVoiceId = voiceId || process.env.ELEVENLABS_VOICE_ID || "inzFHz8szkpSu6oDlL8m";
    const activeElevenKey = process.env.ELEVENLABS_API_KEY;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Mesaj boş olamaz." });
    }

    if (!activeGroqKey) {
      return res.status(400).json({ error: "GROQ_API_KEY bulunamadı." });
    }

    // 1. Groq (Llama 3.3 70B) ile metin yanıtı üret
    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${activeGroqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "system",
            content: "Sen ASİS adlı kişisel yapay zekâ asistanısın. Kısa, net ve yardımcı yanıtlar ver."
          },
          {
            role: "user",
            content: message
          }
        ],
        temperature: 0.7
      })
    });

    const groqData = await groqResponse.json();
    if (!groqResponse.ok) {
      return res.status(groqResponse.status).json({
        error: groqData?.error?.message || "Groq API hatası oluştu."
      });
    }

    const replyText = groqData.choices?.[0]?.message?.content || "Yanıt üretilemedi.";

    // 2. Sesli yanıt açıksa ve ElevenLabs anahtarı varsa ses üret
    let audioBase64 = null;
    if (voiceEnabled && activeElevenKey) {
      const ttsResponse = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${activeVoiceId}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": activeElevenKey,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg"
          },
          body: JSON.stringify({
            text: replyText,
            model_id: "eleven_multilingual_v2"
          })
        }
      );

      if (ttsResponse.ok) {
        const arrayBuffer = await ttsResponse.arrayBuffer();
        audioBase64 = Buffer.from(arrayBuffer).toString("base64");
      }
    }

    res.json({
      reply: replyText,
      voiceId: activeVoiceId,
      audioBase64
    });
  } catch (err) {
    console.error("Sunucu hatası:", err);
    res.status(500).json({ error: "Sunucu tarafında beklenmeyen hata oluştu." });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(staticDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`ASİS sunucusu ${PORT} portunda çalışıyor.`);
});
