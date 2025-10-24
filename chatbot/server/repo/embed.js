// server/repo/embed.js
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const { parseFileToText } = require('../utils/parseFile');
const { chunkText } = require('../utils/chunker');

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const DB_PATH = path.join(__dirname, 'db.json');

// ---- helpers de DB ----
function loadDB() {
  if (!fs.existsSync(DB_PATH)) return [];
  try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')); }
  catch { return []; }
}

function saveDB(entries) {
  fs.writeFileSync(DB_PATH, JSON.stringify(entries, null, 2));
}

// ---- función principal: leer -> trocear -> embebeder -> guardar ----
async function embedAndStoreFile(filePath, fileName) {
  const rawText = await parseFileToText(filePath);      // lee PDF/TXT
  const chunks = chunkText(rawText, 800);               // trocea en ~800 chars (ajústalo)
  if (!chunks.length) return { added: 0 };

  const model = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';

  // Pide embeddings en batch (input: array de strings)
  const embRes = await client.embeddings.create({
    model,
    input: chunks,
  });

  // Empareja cada chunk con su vector
  const entries = embRes.data.map((d, i) => ({
    file: fileName,
    text: chunks[i],
    embedding: d.embedding,
  }));

  // Append a la base local
  const db = loadDB();
  db.push(...entries);
  saveDB(db);

  return { added: entries.length };
}

module.exports = { embedAndStoreFile };
