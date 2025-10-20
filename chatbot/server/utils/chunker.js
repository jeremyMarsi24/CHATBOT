function chunkText(text, chunkSize = 500) {
  const clean = text.replace(/\s+/g, " ").trim();
  const chunks = [];

  for (let i = 0; i < clean.length; i += chunkSize) {
    chunks.push(clean.slice(i, i + chunkSize));
  }

  return chunks;
}

module.exports = { chunkText };
