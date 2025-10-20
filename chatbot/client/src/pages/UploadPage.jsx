// client/src/pages/UploadPage.js
import React, { useState } from 'react';
import './UploadPage.css'; // 👈 Importar los estilos

const UploadPage = () => {
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState('');

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
    setMessage('');
  };

  const handleUpload = () => {
    if (!file) {
      setMessage('❌ Por favor selecciona un archivo.');
      return;
    }

    // Simulación por ahora
    setTimeout(() => {
      setMessage(`✅ Archivo "${file.name}" subido con éxito (simulado)`);
      setFile(null);
    }, 500);
  };

  return (
    <div className="UploadPage">
      <h2>Subir un archivo</h2>
      <input
        type="file"
        onChange={handleFileChange}
        accept=".pdf,.txt,.csv,.docx"
      />
      <br /><br />
      <button onClick={handleUpload}>Subir</button>
      <br /><br />
      {file && (
        <p>
          Archivo seleccionado: <strong>{file.name}</strong>
        </p>
      )}
      {message && (
        <p className={message.startsWith('✅') ? 'success' : 'error'}>{message}</p>
      )}
    </div>
  );
};

export default UploadPage;
