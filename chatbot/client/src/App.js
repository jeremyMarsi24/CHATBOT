import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import UploadPage from './pages/UploadPage';
import ChatbotPage from './pages/ChatbotPage'; // 👈 nueva importación

function App() {
  return (
    <Router>
      <div>
        <nav style={{ padding: '1rem', background: '#eee' }}>
          <Link to="/">Inicio</Link> |{" "}
          <Link to="/upload">Subir archivo</Link> |{" "}
          <Link to="/chat">Chatbot</Link> {/* 👈 enlace a nueva ruta */}
        </nav>

        <Routes>
          <Route path="/" element={<h2>Página principal</h2>} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/chat" element={<ChatbotPage />} /> {/* 👈 nueva ruta */}
        </Routes>
      </div>
    </Router>
  );
}

export default App;
