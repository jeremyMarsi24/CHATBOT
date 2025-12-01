import React, { useState, useRef, useEffect } from "react";
import "./ChatbotPage.css";

// Función para formatear la respuesta del bot
const formatBotMessage = (text) => {
  // Si la respuesta es una lista, podemos formatearla mejor
  const formattedText = text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") // resaltar texto en negrita
    .replace(/\d+\./g, "<br><br>•") // convertir números de lista a viñetas
    .replace(/\n/g, "<br>"); // agregar saltos de línea
  return formattedText;
};

function Message({ role, text }) {
  const isUser = role === "user";
  const formattedText = formatBotMessage(text); // Formateamos el texto

  return (
    <div className={`msg ${isUser ? "msg-user" : "msg-bot"}`}>
      <div className="msg-author">{isUser ? "Tú" : "Bot"}</div>
      <div className="msg-bubble" dangerouslySetInnerHTML={{ __html: formattedText }}></div> {/* Usamos dangerouslySetInnerHTML para inyectar HTML */}
    </div>
  );
}

const SYSTEM_PROMPT =
  "Eres un asistente del SGC de MARSI BIONICS. Responde de forma breve, clara y con pasos si procede. Si no hay evidencia en el repositorio, di 'No encontrado en el repositorio'.";

export default function ChatbotPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    { role: "bot", text: "Hola, soy Marsianito tu bot de confianza. Pregúntame algo." }
  ]);
  const [loading, setLoading] = useState(false);
  const [useRepo, setUseRepo] = useState(true); // <- Toggle RAG por defecto ACTIVADO
  const listRef = useRef(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const toLLMMessages = (uiMessages, nextUserText) => {
    const base = [{ role: "system", content: SYSTEM_PROMPT }];
    const mapped = uiMessages.map(m => ({
      role: m.role === "bot" ? "assistant" : "user",
      content: m.text
    }));
    if (nextUserText?.trim()) {
      mapped.push({ role: "user", content: nextUserText.trim() });
    }
    return [...base, ...mapped];
  };

  async function enviarAlBackend(
    llmMessages,
    { useRepo = true, onDelta, onDone, onError } = {}
  ) {
    onDelta = typeof onDelta === "function" ? onDelta : () => {};
    onDone  = typeof onDone  === "function" ? onDone  : () => {};
    onError = typeof onError === "function" ? onError : (e) => console.error(e);

    try {
      const resp = await fetch("/api/chat-stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream"
        },
        body: JSON.stringify({ messages: llmMessages, useRepo })
      });

      if (!resp.ok || !resp.headers.get("content-type")?.includes("text/event-stream")) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`SSE_FALLBACK ${resp.status} ${resp.statusText} ${txt || ""}`.trim());
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buf = "";

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buf += decoder.decode(value, { stream: true });

          let parts = buf.split("\n\n");
          buf = parts.pop() ?? "";

          for (const part of parts) {
            const line = part.split("\n").find(l => l.startsWith("data: "));
            if (!line) continue;

            const raw = line.slice(6);     
            const check = raw.trim();      

            if (check === "[DONE]") { onDone(); return; }
            if (check.startsWith("[ERROR]")) {
              throw new Error(check.replace("[ERROR]", "").trim() || "Stream error");
            }

            onDelta(raw); 
          }
        }
        onDone();
        return; 
      } finally {
        try { reader.releaseLock(); } catch {}
      }
    } catch (err) {
      try {
        const resp2 = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({ messages: llmMessages, useRepo, stream: false })
        });

        if (!resp2.ok) {
          const txt = await resp2.text().catch(() => "");
          throw new Error(`HTTP ${resp2.status} ${resp2.statusText} ${txt || ""}`.trim());
        }

        const data = await resp2.json();
        const finalText = data?.text ?? data?.answer ?? data?.message ?? "";

        if (finalText) onDelta(finalText);
        onDone();
      } catch (err2) {
        onError(err2);
      }
    }
  }

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setLoading(true);

    const writingIndex = messages.length + 1;

    setMessages(prev => [
      ...prev,
      { role: "user", text },
      { role: "bot", text: "Escribiendo..." }
    ]);

    let partial = "";

    try {
      const llmMessages = toLLMMessages(messages, text);

      await enviarAlBackend(llmMessages, {
        useRepo,
        onDelta: (chunk) => {
          partial += chunk;
          setMessages(prev => {
            const updated = [...prev];
            updated[writingIndex] = { role: "bot", text: partial || "Escribiendo..." };
            return updated;
          });
        },
        onDone: () => {
          setLoading(false);
          setMessages(prev => {
            const updated = [...prev];
            updated[writingIndex] = { role: "bot", text: partial || updated[writingIndex].text };
            return updated;
          });
        },
        onError: (err) => {
          setLoading(false);
          setMessages(prev => {
            const updated = [...prev];
            updated[writingIndex] = { role: "bot", text: `⚠️ Error: ${err.message}` };
            return updated;
          });
        }
      });
    } catch (err) {
      setLoading(false);
      console.error("❌ Error Api Chat:", err);
      setMessages(prev => {
        const updated = [...prev];
        updated[writingIndex] = { role: "bot", text: `⚠️ Error: ${err.message}` };
        return updated;
      });
    }
  };

  return (
    <div className="chat-wrap">
      <header className="chat-header">
        <div className="chat-title">Chatbot MARSI BIONICS</div>
        <div className="chat-subtitle">SGC</div>
      </header>

      <main className="chat-main" ref={listRef}>
        {messages.map((m, i) => <Message key={i} role={m.role} text={m.text} />)}
      </main>

      <form className="chat-inputbar" onSubmit={send}>
        <input
          className="chat-input"
          placeholder="Escribe tu mensaje…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) send(e); }}
          autoFocus
          disabled={loading}
        />
        <label className="rag-toggle" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={useRepo}
            onChange={e => setUseRepo(e.target.checked)}
            disabled={loading}
          />
          Usar RAG
        </label>
        <button className="chat-send" type="submit" disabled={!input.trim() || loading}>
          {loading ? "..." : "Enviar"}
        </button>
      </form>
    </div>
  );
}
