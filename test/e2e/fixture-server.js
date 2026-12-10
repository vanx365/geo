'use strict';
/**
 * Servidor SOLO para pruebas de navegador: usa el catálogo sintético de test/fixtures.js
 * (con fotos de relleno) para poder jugar Perú de punta a punta mientras el catálogo real
 * no tenga suficientes lugares. Uso:  node test/e2e/fixture-server.js 3200
 */
const { createApp } = require('../../server/app');
const { loadCatalog } = require('../../server/catalog');
const fixtures = require('../fixtures');

const app = createApp({ catalog: loadCatalog({ ...fixtures, checkImages: false }) });
app.get('/photos/prueba-:name', (req, res) => {
  res.type('image/svg+xml').send(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#4d7a6b"/>'
    + '<text x="320" y="215" font-size="28" fill="#fff" text-anchor="middle">Foto de prueba</text></svg>',
  );
});
const port = Number(process.argv[2]) || 3200;
app.listen(port, () => console.log(`Servidor de prueba en http://localhost:${port}`));
