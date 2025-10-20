// server/repo/index.js
const fs = require("fs");
const path = require("path");
const OpenAI = require("openai");
const { parseFileToText } = require("../utils/parseFile");
const { chunkText } = require("../utils/chunker");

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const DB_PATH = path.join(__dirname, "db.json");

// ---------- utilidades de almacenamiento ----------
function loadDB() {
  if (!fs.existsSync(DB_PATH)) return [];
  try { return JSON.parse(fs.readFileSync(DB_PATH, "utf-8")); }
  catch { return []; }
}
function saveDB(entries) {
  fs.writeFileSync(DB_PATH, JSON.stringify(entries, null, 2));
}

// Resumen de archivos y nº de chunks -> GET /api/repo/files
function loadFiles() {
  const db = loadDB();
  const byFile = new Map();
  for (const e of db) byFile.set(e.file, (byFile.get(e.file) || 0) + 1);
  return {
    files: [...byFile.entries()].map(([file, chunks]) => ({ file, chunks })),
    totalChunks: db.length,
  };
}

// ---------- embeddings y búsqueda ----------
async function embed(input, model = process.env.EMBEDDING_MODEL || "text-embedding-3-small") {
  const r = await client.embeddings.create({ model, input });
  return r.data[0].embedding;
}
function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i]*b[i]; na += a[i]*a[i]; nb += b[i]*b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-12);
}

// Búsqueda vectorial -> GET /api/repo/search y RAG del chat
async function search(query, { k = 5 } = {}) {
  const db = loadDB();
  if (!db.length) return [];
  const qemb = await embed(query);
  const scored = db.map(e => ({ ...e, score: 1 - cosine(qemb, e.embedding) })); // menor = mejor
  scored.sort((x, y) => x.score - y.score);
  return scored.slice(0, k).map(({ file, text, score }) => ({ file, text, score }));
}

// ---------- ingesta de archivos ----------
async function embedAndStoreFile(filePath, fileName) {
  const rawText = await parseFileToText(filePath,fileName);
  const chunks = chunkText(rawText, 800); // ajusta tamaño si quieres

  const entries = [];
  for (const chunk of chunks) {
    const emb = await embed(chunk);
    entries.push({ file: fileName, text: chunk, embedding: emb });
  }

  const db = loadDB();
  db.push(...entries);
  saveDB(db);

  return { added: entries.length };
}

// Wrapper que usa la ruta /repo/ingest
async function ingestFile(tmpPath, originalName) {
  return embedAndStoreFile(tmpPath, originalName);
}

module.exports = { loadFiles, search, embedAndStoreFile, ingestFile };
