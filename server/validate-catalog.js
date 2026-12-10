'use strict';
// Uso: npm run validate  ->  revisa places.json y countries.json y resume el contenido disponible.
const { loadCatalog } = require('./catalog');
const { DIFFICULTIES } = require('./config');

try {
  const catalog = loadCatalog();
  console.log(`Catálogo válido: ${catalog.places.length} lugares, ${catalog.countries.length} país(es) registrado(s).\n`);
  const show = (title, scope) => {
    console.log(title);
    const availability = catalog.availability(scope);
    for (const difficulty of Object.values(DIFFICULTIES)) {
      const a = availability[difficulty.id];
      const state = a.ready ? (a.filledFromLowerTiers ? 'OK (completa con niveles inferiores)' : 'OK') : `FALTAN ${a.rounds - a.available}`;
      console.log(`  ${difficulty.label.padEnd(11)} ${String(a.available).padStart(2)}/${a.rounds} lugares (propios del nivel: ${a.native})  ${state}`);
    }
  };
  show('Mundo', { mode: 'mundo' });
  for (const country of catalog.countries) show(`\n${country.name}`, { mode: 'pais', countryCode: country.code });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
