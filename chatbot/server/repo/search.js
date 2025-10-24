const { search } = require('./repo');
const repoRoutes = require('./routes/Repo');
app.use('/api', repoRoutes);
console.log("Pregunta",question);
console.log("Resultados encontrados", hits.map(h => h.text.slice(0,100)));