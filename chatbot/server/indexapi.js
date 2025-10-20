// server/indexapi.js
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const OpenAI = require('openai');
const fs = require('fs');

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));

// --- API key ---
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  console.error('❌ Falta OPENAI_API_KEY en el .env');
  process.exit(1);
}
const client = new OpenAI({ apiKey });

// --- Diagnóstico de rutas antes de require ---
console.log('PWD:', process.cwd());
console.log('DIRNAME:', __dirname);
console.log('Exists routes/Repo.js?', fs.existsSync(path.join(__dirname, 'routes', 'Repo.js')));
console.log('Exists repo/index.js?', fs.existsSync(path.join(__dirname, 'repo', 'index.js')));

// --- Cargas con mensajes claros ---
let repoRoutes;
try {
  repoRoutes = require('./routes/Repo');
  console.log('✅ Cargado ./routes/Repo');
} catch (e) {
  console.error('❌ No se pudo cargar ./routes/Repo:', e.message);
  process.exit(1);
}

let search;
try {
  ({ search } = require('./repo')); // ← CORRECTO (antes era require('.'))
  console.log('✅ Cargado ./repo (export search)');
} catch (e) {
  console.error('❌ No se pudo cargar ./repo:', e.message);
  process.exit(1);
}

// --- Salud ---
app.get('/health', (_req, res) => res.send('ok'));

// --- Monta rutas del repo ---
app.use('/api', repoRoutes);

// --- Chat SSE con RAG ---
app.post('/api/chat-stream', async (req, res) => {
  try {
    const { messages = [], model, useRepo, query } = req.body;
    const modelToUse = model || process.env.LLM_MODEL || 'gpt-4o-mini';

    let context = '';
    if (useRepo) {
      const question = query || messages[messages.length - 1]?.content || '';
      const hits = await search(question, { k: 5 });
      const maxChars = Number(process.env.MAX_CONTEXT_CHARS || 6000);
      const joined = hits.map(h => h.text).join('\n---\n').slice(0, maxChars);
      console.log('[RAG][SSE] hits:', hits.length, 'joinedLen:', joined.length);
      console.log('[SSE] start', { useRepo, modelToUse })
      context = `\n\n[CONTEXT]\n${joined}\n[/CONTEXT]\n\n`;
    }

    const input = messages.map(m => `${m.role}: ${m.content}`).join('\n') + context;

    // Cabeceras SSE
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const keepAlive = setInterval(() => {
      try { res.write(': keep-alive\n\n'); } catch {}
    }, 15000);

    const stream = await client.responses.stream({ model: modelToUse, input });

    try {
      for await (const event of stream) {
        // Caso 1: texto delta directo
        if (event.type === 'response.output_text.delta' && event.delta) {
          res.write(`data: ${event.delta}\n\n`);
          continue;
        }
        // Caso 2: delta genérico con content[]
        if (event.type === 'response.delta' && event.delta?.content) {
          const chunk = event.delta.content
            .filter(c => c?.type === 'output_text' && typeof c.text === 'string')
            .map(c => c.text)
            .join('');
          if (chunk) res.write(`data: ${chunk}\n\n`);
          continue;
        }
        // Errores del stream
        if (event.type === 'response.error') {
          res.write(`data: [ERROR] ${event.error?.message || 'unknown'}\n\n`);
          continue;
        }
        // Fin
        if (event.type === 'response.completed') {
          res.write('data: [DONE]\n\n');
          break;
        }
      }
    } catch (e) {
      res.write(`data: [ERROR] ${e?.message ?? 'unknown'}\n\n`);
    } finally {
      clearInterval(keepAlive);
      try { res.end(); } catch {}
    }
  } catch (err) {
    if (!res.headersSent) {
      return res.status(500).json({ ok: false, code: 500, error: err?.message ?? 'Server error' });
    }
    try { res.write(`data: [ERROR] ${err?.message ?? 'unknown'}\n\n`); } finally { res.end(); }
  }
});

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ API en http://localhost:${PORT}`);
  console.log('   • GET  /health');
  console.log('   • GET  /api/repo/files');
  console.log('   • POST /api/repo/ingest');
  console.log('   • GET  /api/repo/search?q=...');
  console.log('   • POST /api/chat-stream');

});


