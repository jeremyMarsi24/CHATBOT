import React, { useState } from 'react';

const FileUpload =() =>{
    const [file,setFile] = useState(null);

    const handleFileChange=(event)=>{
        const selectedFile = event.target.files[0];
        if(selectedFile){
            setFile(selectedFile);
        }

    };


    const handleUpload = () => {

        if (file){
        console.log("Archivo seleccionado: ", file.name);
        alert(`Archivo cargado: ${file.name}`);
    } else {
      alert("Por favor, selecciona un archivo.");
    }
  };

  return (
    <div>
      <h2>Subir un archivo</h2>
      <input
        type="file"
        onChange={handleFileChange}  // Llama a esta función cuando el usuario seleccione un archivo
        accept="application/pdf"  // Puedes especificar los tipos de archivos permitidos
      />
      {file && <p>Archivo seleccionado: {file.name}</p>}  {/* Muestra el nombre del archivo seleccionado */}
      <button onClick={handleUpload}>Subir archivo</button>
    </div>
  );
};

export default FileUpload;