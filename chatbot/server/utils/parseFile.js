// server/utils/parseFile.js
const fs = require("fs");
const pdfParse = require("pdf-parse");

async function parseFileToText(filePath, originalName = "") {
  const hint = (originalName || filePath || "").toLowerCase();

  // Soporte PDF
  if (hint.endsWith(".pdf")) {
    const dataBuffer = fs.readFileSync(filePath);
    const pdf = await pdfParse(dataBuffer);
    return pdf.text;
  }

  // Soporte TXT
  if (hint.endsWith(".txt")) {
    return fs.readFileSync(filePath, "utf-8");
  }

  // "Sniffing" por si la extensión falta
  const buf = fs.readFileSync(filePath);
  if (buf.slice(0, 4).toString() === "%PDF") {
    const pdf = await pdfParse(buf);
    return pdf.text;
  }

  throw new Error("Formato de archivo no soportado");
}

module.exports = { parseFileToText };
