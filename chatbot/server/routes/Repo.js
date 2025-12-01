// server/routes/Repo.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { loadFiles, search, ingestFile } = require('../repo'); // <- usa ingestFile

const router = express.Router();
const upload = multer({ dest: path.join(__dirname, '..', 'uploads') });

router.get('/repo/files', (_req, res) => {
  try {
    const info = loadFiles();
    res.json({ ok: true, ...info });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/repo/search', async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    if (!q) return res.json({ ok: true, hits: [] });
    const hits = await search(q, { k: Number(req.query.k || 5) });
    res.json({ ok: true, hits });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/repo/ingest', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok:false, error:"provide a file (multipart/form-data, field 'file')" });
    }
    console.log('📄 Ingest:', req.file.originalname, '->', req.file.path);

    const result = await ingestFile(req.file.path, req.file.originalname);

    // (opcional) limpia el archivo temporal
    try { fs.unlinkSync(req.file.path); } catch {}

    res.json({ ok: true, message: 'Archivo embebido y guardado', ...result });
  } catch (e) {
    console.error('❌ ingest error:', e);
    res.status(500).json({ ok:false, error: e.message });
  }
});
router.delete('/repo/files/:filename', (req,res)=> {
  const { filename } =req.params;

  const filePath = path.join(__dirname,'repo/files', filename);
  const chunkPath =path.join(__dirname,'repo/chunks', `${filename}_chunks.json`);


  if (fs.existsSync(filePath)) {
  console.error(`❌ El archivo ${filename} no fue eliminado.`);
  return res.status(500).json({ ok: false, error: `No se pudo eliminar el archivo: ${filename}` });
} else {
  console.log(`✅ El archivo ${filename} ha sido eliminado.`);
}
  if (fs.existsSync(chunkPath)){
    fs.unlinkSync(chunkPath);
  }

  res.json({ok:true, deleted:filename});


});
module.exports = router;
