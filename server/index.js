require('dotenv').config({ quiet: true });
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;

let app;
try {
  app = createApp();
} catch (error) {
  console.error(error.message);   // Catálogo inválido: se muestran todos los problemas juntos.
  process.exit(1);
}
app.listen(PORT, () => console.log(`GeoLogika en http://localhost:${PORT}`));
