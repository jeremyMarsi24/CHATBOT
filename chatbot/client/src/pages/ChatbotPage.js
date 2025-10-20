// client/src/pages/ChatbotPage.js
import React, { useState, useRef, useEffect } from "react";
import "./ChatbotPage.css";

function Message({ role, text }) {
  const isUser = role === "user";
  return (
    <div className={`msg ${isUser ? "msg-user" : "msg-bot"}`}>
      <div className="msg-author">{isUser ? "Tú" : "Bot"}</div>
      <div className="msg-bubble">{text}</div>
    </div>
  );
}

const SYSTEM_PROMPT =
  "Eres un asistente del SGC de MARSI BIONICS. Responde de forma breve, clara y con pasos si procede.";

export default function ChatbotPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([
    { role: "bot", text: "Hola, soy Marsianito tu bot de confianza. Pregúntame algo." }
  ]);
  const [loading, setLoading] = useState(false);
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
    { useRepo = false, onDelta, onDone, onError } = {}
  ) {
    onDelta = typeof onDelta === "function" ? onDelta : () => {};
    onDone  = typeof onDone  === "function" ? onDone  : () => {};
    onError = typeof onError === "function" ? onError : (e) => console.error(e);

    const resp = await fetch("/api/chat-stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "text/event-stream"
      },
      body: JSON.stringify({ messages: llmMessages, useRepo })
    });

    if (!resp.ok) {
      let txt = "";
      try { txt = await resp.text(); } catch {}
      throw new Error(`HTTP ${resp.status} ${resp.statusText} ${txt || ""}`.trim());
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buf += decoder.decode(value, { stream: true });

        // Eventos SSE separados por \n\n
        let parts = buf.split("\n\n");
        buf = parts.pop() ?? "";

        for (const part of parts) {
          const line = part.split("\n").find(l => l.startsWith("data: "));
          if (!line) continue;

          const payload = line.slice(6).trim(); // quita "data: "
          if (payload === "[DONE]") { onDone(); return; }
          if (payload.startsWith("[ERROR]")) {
            onError(new Error(payload.replace("[ERROR]", "").trim() || "Stream error"));
            return;
          }

          onDelta(payload); // trozo de texto
        }
      }
      onDone();
    } catch (e) {
      onError(e);
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setLoading(true);

    // índice de la burbuja "bot" que vamos a ir actualizando
    const writingIndex = messages.length + 1;

    // pinta user + placeholder del bot
    setMessages(prev => [
      ...prev,
      { role: "user", text },
      { role: "bot",  text: "Escribiendo..." }
    ]);

    let partial = ""; // acumulador local del stream

    try {
      const llmMessages = toLLMMessages(messages, text);

      await enviarAlBackend(llmMessages, {
        useRepo: false, // pon true si quieres activar RAG
        onDelta: (chunk) => {
          partial += chunk;
          // actualiza en caliente la burbuja del bot
          setMessages(prev => {
            const updated = [...prev];
            updated[writingIndex] = { role: "bot", text: partial || "Escribiendo..." };
            return updated;
          });
        },
        onDone: () => {
          setLoading(false);
          // (opcional) asegurar versión final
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
        <button className="chat-send" type="submit" disabled={!input.trim() || loading}>
          {loading ? "..." : "Enviar"}
        </button>
      </form>
    </div>
  );
}
