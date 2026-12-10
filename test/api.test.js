'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('../server/app');
const { loadCatalog, validate } = require('../server/catalog');
const { pointsFor, haversineKm } = require('../server/scoring');
const { DIFFICULTIES } = require('../server/config');
const fixtures = require('./fixtures');

const ROUNDS = { facil: 5, intermedio: 10, dificil: 20 };

/** Levanta una app en un puerto libre y devuelve helpers para llamarla. */
async function start(catalog) {
  const app = createApp({ catalog });
  const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const response = await fetch(base + url, {
      method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json().catch(() => null), response };
  };
  return {
    app, base, store: app.locals.store,
    get: url => call('GET', url), post: (url, body) => call('POST', url, body),
    close: () => { app.locals.store.timer.unref(); return new Promise(resolve => server.close(resolve)); },
  };
}

/** Juega una partida completa. `aim` decide dónde marcar (por defecto, el lugar real). */
async function playAll(api, gameId, aim = place => place) {
  const game = api.store.games.get(gameId);
  const rounds = [];
  for (let i = 0; i < game.order.length; i++) {
    const round = await api.get(`/api/games/${gameId}/round`);
    assert.equal(round.status, 200);
    const place = game.order[i];
    const point = aim(place);
    const result = await api.post('/api/guess', { roundId: round.body.roundId, lat: point.lat, lng: point.lng });
    assert.equal(result.status, 200);
    rounds.push({ round: round.body, result: result.body, place });
  }
  return rounds;
}

/* ---------- Catálogo real ---------- */

test('el catálogo real es válido y tiene contenido suficiente para el modo Mundo', () => {
  const catalog = loadCatalog();
  const world = catalog.availability({ mode: 'mundo' });
  for (const id of Object.keys(ROUNDS)) assert.ok(world[id].ready, `Mundo ${id} debería estar listo`);
  assert.equal(world.facil.rounds, 5);
  assert.equal(world.intermedio.rounds, 10);
  assert.equal(world.dificil.rounds, 20);
});

test('Mundo real: Fácil 5, Intermedio 10 y Difícil 20 rondas, sin repetir lugares', async () => {
  const api = await start(loadCatalog());
  try {
    for (const [difficulty, rounds] of Object.entries(ROUNDS)) {
      const created = await api.post('/api/games', { mode: 'mundo', difficulty });
      assert.equal(created.status, 201);
      assert.equal(created.body.totalRounds, rounds);
      assert.equal(created.body.maxPoints, rounds * 5000);

      const played = await playAll(api, created.body.gameId);
      assert.equal(played.length, rounds);
      assert.equal(new Set(played.map(row => row.round.image)).size, rounds, 'no debe haber fotos repetidas');
      played.forEach((row, i) => {
        assert.equal(row.round.round, i + 1);
        assert.equal(row.round.totalRounds, rounds);
        assert.equal(row.result.points, 5000, 'marcar el punto exacto da el máximo');
        assert.equal(row.result.distanceKm, 0);
      });

      const summary = await api.get(`/api/games/${created.body.gameId}/summary`);
      assert.equal(summary.status, 200);
      assert.equal(summary.body.totalPoints, rounds * 5000);
      assert.equal(summary.body.rounds.length, rounds);
    }
  } finally { await api.close(); }
});

test('Perú real: sin contenido suficiente responde 422 y dice cuánto falta', async () => {
  const api = await start(loadCatalog());
  try {
    for (const [difficulty, rounds] of Object.entries(ROUNDS)) {
      const response = await api.post('/api/games', { mode: 'pais', country: 'PE', difficulty });
      assert.equal(response.status, 422);
      assert.equal(response.body.required, rounds);
      assert.ok(response.body.available < rounds);
    }
    const config = await api.get('/api/config');
    const peru = config.body.countries.find(country => country.code === 'PE');
    assert.ok(Object.values(peru.availability).every(item => !item.ready));
  } finally { await api.close(); }
});

test('Mundo: cada partida muestra variedad de países en las primeras rondas', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    const game = api.store.games.get(created.body.gameId);
    const countries = game.order.map(place => place.countryCode);
    assert.equal(new Set(countries).size, 5, 'las 5 rondas fáciles deben ser de países distintos');
  } finally { await api.close(); }
});

/* ---------- Modo país con catálogo de prueba ---------- */

test('Perú (catálogo de prueba): 5, 10 y 20 rondas, solo lugares peruanos y sin repeticiones', async () => {
  const catalog = loadCatalog({ ...fixtures, checkImages: false });
  const api = await start(catalog);
  try {
    const peruIds = new Set(fixtures.places.filter(place => place.countryCode === 'PE').map(place => place.image));
    for (const [difficulty, rounds] of Object.entries(ROUNDS)) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const created = await api.post('/api/games', { mode: 'pais', country: 'PE', difficulty });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        assert.equal(created.body.country.code, 'PE');
        assert.equal(created.body.totalRounds, rounds);
        const played = await playAll(api, created.body.gameId);
        assert.equal(played.length, rounds);
        assert.equal(new Set(played.map(row => row.round.image)).size, rounds);
        for (const row of played) {
          assert.ok(peruIds.has(row.round.image), 'todas las fotos deben ser de Perú');
          assert.equal(row.place.countryCode, 'PE');
          assert.ok(row.place.lat <= 0 && row.place.lat >= -18.4 && row.place.lng >= -81.4 && row.place.lng <= -68.6);
        }
      }
    }
  } finally { await api.close(); }
});

test('Perú (prueba): Fácil reparte los lugares entre costa, sierra y selva', async () => {
  const api = await start(loadCatalog({ ...fixtures, checkImages: false }));
  try {
    for (let attempt = 0; attempt < 10; attempt++) {
      const created = await api.post('/api/games', { mode: 'pais', country: 'PE', difficulty: 'facil' });
      const regions = new Set(api.store.games.get(created.body.gameId).order.map(place => place.region));
      assert.equal(regions.size, 3);
    }
  } finally { await api.close(); }
});

test('modo país no mezcla países; modo Mundo sí incluye todos', async () => {
  const api = await start(loadCatalog({ ...fixtures, checkImages: false }));
  try {
    const chile = await api.post('/api/games', { mode: 'pais', country: 'CL', difficulty: 'facil' });
    assert.equal(chile.status, 422, 'Chile de prueba solo tiene 3 lugares');
    const world = await api.post('/api/games', { mode: 'mundo', difficulty: 'dificil' });
    assert.equal(world.status, 201);
    const countries = new Set(api.store.games.get(world.body.gameId).order.map(place => place.countryCode));
    assert.ok(countries.size > 3);
  } finally { await api.close(); }
});

/* ---------- Puntaje ---------- */

test('el puntaje decae con la distancia, nunca pasa de 5000 y Difícil exige más precisión', () => {
  assert.equal(pointsFor(0, 1500), 5000);
  assert.ok(pointsFor(100, 1500) < 5000 && pointsFor(100, 1500) > pointsFor(1000, 1500));
  assert.equal(pointsFor(1500, 1500), Math.round(5000 / Math.E));
  assert.ok(pointsFor(500, 1500 * DIFFICULTIES.dificil.precision) < pointsFor(500, 1500 * DIFFICULTIES.facil.precision));
  // Distancia conocida: Lima (−12.0464, −77.0428) a Cusco (−13.5319, −71.9675) ≈ 565 km.
  const km = haversineKm(-12.0464, -77.0428, -13.5319, -71.9675);
  assert.ok(km > 555 && km < 575, `distancia ${km}`);
});

test('el servidor califica con la distancia real y la escala del país', async () => {
  const api = await start(loadCatalog({ ...fixtures, checkImages: false }));
  try {
    const created = await api.post('/api/games', { mode: 'pais', country: 'PE', difficulty: 'intermedio' });
    const game = api.store.games.get(created.body.gameId);
    const round = await api.get(`/api/games/${created.body.gameId}/round`);
    const place = game.order[0];
    const lat = place.lat - 1;   // ≈ 111 km al sur
    const result = await api.post('/api/guess', { roundId: round.body.roundId, lat, lng: place.lng });
    const expectedKm = haversineKm(lat, place.lng, place.lat, place.lng);
    assert.equal(result.body.distanceKm, Math.round(expectedKm));
    assert.equal(result.body.points, pointsFor(expectedKm, fixtures.PERU.scoreScaleKm));
    assert.deepEqual(result.body.game, { round: 1, totalRounds: 10, totalPoints: result.body.points, finished: false });
  } finally { await api.close(); }
});

test('el total y el resumen coinciden con la suma de las rondas', async () => {
  const api = await start(loadCatalog({ ...fixtures, checkImages: false }));
  try {
    const created = await api.post('/api/games', { mode: 'pais', country: 'PE', difficulty: 'facil' });
    const played = await playAll(api, created.body.gameId, place => ({ lat: place.lat - 2, lng: place.lng + 2 }));
    const sum = played.reduce((acc, row) => acc + row.result.points, 0);
    assert.equal(played.at(-1).result.game.totalPoints, sum);
    assert.equal(played.at(-1).result.game.finished, true);
    const summary = (await api.get(`/api/games/${created.body.gameId}/summary`)).body;
    assert.equal(summary.totalPoints, sum);
    assert.equal(summary.maxPoints, 25000);
    assert.equal(summary.rounds.length, 5);
    assert.deepEqual(summary.rounds.map(row => row.points), played.map(row => row.result.points));
    const distances = played.map(row => row.result.distanceKm);
    assert.equal(summary.averageDistanceKm, Math.round(distances.reduce((a, b) => a + b, 0) / distances.length));
  } finally { await api.close(); }
});

/* ---------- Seguridad y validación de la API ---------- */

test('la ronda nunca revela coordenadas, nombre ni dato antes de adivinar', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    const round = await api.get(`/api/games/${created.body.gameId}/round`);
    assert.deepEqual(Object.keys(round.body).sort(), ['credit', 'hint', 'image', 'round', 'roundId', 'totalRounds']);
    assert.deepEqual(Object.keys(created.body).sort(), ['country', 'difficulty', 'gameId', 'maxPoints', 'mode', 'totalRounds']);
    const again = await api.get(`/api/games/${created.body.gameId}/round`);
    assert.equal(again.body.roundId, round.body.roundId, 'recargar no cambia la foto');
  } finally { await api.close(); }
});

test('el cliente no puede forzar coordenadas ni repetir o saltar rondas', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    const id = created.body.gameId;
    const round = (await api.get(`/api/games/${id}/round`)).body;

    // Coordenadas reales enviadas por el cliente: se ignoran, solo cuenta la marca.
    const first = await api.post('/api/guess', { roundId: round.roundId, lat: 10, lng: 10, actual: { lat: 0, lng: 0 }, points: 5000 });
    assert.equal(first.status, 200);
    assert.ok(first.body.points < 5000);
    // Repetir la misma marca devuelve el mismo resultado sin sumar otra vez.
    const replay = await api.post('/api/guess', { roundId: round.roundId, lat: 10, lng: 10 });
    assert.deepEqual(replay.body, first.body);
    assert.equal(api.store.games.get(id).results.length, 1);
    // Otra marca en la misma ronda: conflicto.
    assert.equal((await api.post('/api/guess', { roundId: round.roundId, lat: 11, lng: 10 })).status, 409);
    // No se puede pedir el resumen antes de terminar.
    assert.equal((await api.get(`/api/games/${id}/summary`)).status, 409);
    // Ni adivinar una ronda de una partida distinta con un id inventado.
    assert.equal((await api.post('/api/guess', { roundId: 'inventado', lat: 0, lng: 0 })).status, 410);
  } finally { await api.close(); }
});

test('rechaza solicitudes inválidas con mensajes claros', async () => {
  const api = await start(loadCatalog());
  try {
    assert.equal((await api.post('/api/games', {})).status, 400);
    assert.equal((await api.post('/api/games', { mode: 'mundo', difficulty: 'imposible' })).status, 400);
    assert.equal((await api.post('/api/games', { mode: 'galaxia', difficulty: 'facil' })).status, 400);
    assert.equal((await api.post('/api/games', { mode: 'pais', country: 'XX', difficulty: 'facil' })).status, 400);
    assert.equal((await api.post('/api/games', { mode: 'pais', difficulty: 'facil' })).status, 400);
    assert.equal((await api.get('/api/games/no-existe/round')).status, 410);
    for (const bad of [{ lat: '1', lng: 1 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: null, lng: null }, {}]) {
      assert.equal((await api.post('/api/guess', { roundId: 'x', ...bad })).status, 400);
    }
    const malformed = await fetch(api.base + '/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{roto' });
    assert.equal(malformed.status, 400);
    assert.equal((await api.get('/api/no-existe')).status, 404);
  } finally { await api.close(); }
});

test('una partida terminada no entrega más rondas', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    await playAll(api, created.body.gameId);
    assert.equal((await api.get(`/api/games/${created.body.gameId}/round`)).status, 409);
  } finally { await api.close(); }
});

test('si una foto no carga, ?replace=1 la cambia por otro lugar sin repetir', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    const id = created.body.gameId;
    const first = (await api.get(`/api/games/${id}/round`)).body;
    const swapped = (await api.get(`/api/games/${id}/round?replace=1`)).body;
    assert.notEqual(swapped.image, first.image);
    const played = await playAll(api, id);
    assert.equal(new Set(played.map(row => row.round.image)).size, 5);
    assert.ok(!played.some(row => row.round.image === first.image), 'la foto reemplazada no vuelve a salir');
  } finally { await api.close(); }
});

test('una ronda caducada se vuelve a pedir con el mismo lugar', async () => {
  const api = await start(loadCatalog());
  try {
    const created = await api.post('/api/games', { mode: 'mundo', difficulty: 'facil' });
    const id = created.body.gameId;
    const first = (await api.get(`/api/games/${id}/round`)).body;
    api.store.rounds.get(first.roundId).expires = Date.now() - 1;
    assert.equal((await api.post('/api/guess', { roundId: first.roundId, lat: 0, lng: 0 })).status, 410);
    const again = (await api.get(`/api/games/${id}/round`)).body;
    assert.notEqual(again.roundId, first.roundId);
    assert.equal(again.image, first.image);
  } finally { await api.close(); }
});

/* ---------- Compatibilidad con la API anterior ---------- */

test('/api/round y /api/guess siguen funcionando como antes', async () => {
  const api = await start(loadCatalog());
  try {
    const round = (await api.get('/api/round?seen=1,2,3')).body;
    assert.deepEqual(Object.keys(round).sort(), ['credit', 'hint', 'image', 'placeId', 'roundId']);
    assert.ok(![1, 2, 3].includes(round.placeId));
    const result = (await api.post('/api/guess', { roundId: round.roundId, lat: 0, lng: 0 })).body;
    assert.deepEqual(Object.keys(result).sort(), ['actual', 'country', 'distanceKm', 'fact', 'name', 'points']);
    const place = loadCatalog().places.find(item => item.id === round.placeId);
    assert.equal(result.points, pointsFor(haversineKm(0, 0, place.lat, place.lng), 1500));
  } finally { await api.close(); }
});

/* ---------- Validación del catálogo ---------- */

test('el validador detecta fotos que no existen, lugares fuera del país y regiones inválidas', () => {
  const { places, countries } = fixtures;
  const base = places.find(place => place.countryCode === 'PE');
  const check = patch => validate([{ ...base, ...patch }], countries, { checkImages: patch.__images });

  assert.deepEqual(check({ __images: false }), []);
  assert.ok(check({ __images: true }).some(error => error.includes('no existe el archivo')));
  assert.ok(check({ lat: 40.4, lng: -3.7, __images: false }).some(error => error.includes('fuera del territorio')));
  assert.ok(check({ region: 'luna', __images: false }).some(error => error.includes('"region"')));
  assert.ok(check({ difficulty: 'extremo', __images: false }).some(error => error.includes('"difficulty"')));
  assert.ok(check({ lat: 120, __images: false }).some(error => error.includes('coordenadas')));
  assert.ok(validate([base, { ...base }], countries, { checkImages: false }).some(error => error.includes('repetido')));
});

test('loadCatalog lanza un error legible si el catálogo es inválido', () => {
  assert.throws(() => loadCatalog({ places: [{ id: 1 }], countries: [], checkImages: false }), /Catálogo inválido/);
});

/* ---------- Frontend estático ---------- */

test('la pantalla de créditos muestra a los tres integrantes, el 60% de IA y conserva las fotos', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'creditos.html'), 'utf8');
  for (const name of ['Edwin Coaguila Suarez', 'Robert Vilca Mendoza', 'Cristhian Chunga Pacheco']) {
    assert.ok(html.includes(name), name);
  }
  assert.ok(html.includes('Uso de Inteligencia Artificial: 60%.'));
  assert.equal((html.match(/commons\.wikimedia\.org\/wiki\/File:/g) || []).length, 21, 'se conservan los 21 créditos de fotos');
  assert.ok(html.includes('Natural Earth') && html.includes('OpenStreetMap') && html.includes('Leaflet'));
});

test('cada foto del catálogo real tiene su crédito en la pantalla de créditos', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'creditos.html'), 'utf8');
  for (const place of loadCatalog().places) {
    assert.ok(html.includes(`>${place.name}</a>`), `falta el crédito de ${place.name}`);
  }
});

test('el servidor entrega la página principal, los scripts y Leaflet', async () => {
  const api = await start(loadCatalog());
  try {
    for (const url of ['/', '/js/main.js', '/js/map.js', '/css/style.css', '/creditos.html', '/world.json', '/vendor/leaflet/leaflet.js']) {
      const response = await fetch(api.base + url);
      assert.equal(response.status, 200, url);
    }
  } finally { await api.close(); }
});
