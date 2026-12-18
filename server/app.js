'use strict';
const express = require('express');
const path = require('node:path');
const { DIFFICULTIES, MAX_POINTS } = require('./config');
const { loadCatalog } = require('./catalog');
const { GameStore, GameError } = require('./games');
const { polygonArea } = require('./area');

/**
 * Crea la aplicación Express. Recibe el catálogo para poder probarla con datos distintos.
 * Rutas nuevas:  GET /api/config · POST /api/games · GET /api/games/:id/round · GET /api/games/:id/summary
 * Rutas que se conservan: GET /api/round · POST /api/guess
 */
function createApp({ catalog = loadCatalog() } = {}) {
  const app = express();
  const store = new GameStore(catalog);
  app.locals.store = store;

  app.use(express.json({ limit: '10kb' }));
  app.use('/vendor/leaflet', express.static(path.dirname(require.resolve('leaflet'))));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Lo que necesita la pantalla inicial: dificultades, países y cuánto contenido hay en cada combinación.
  app.get('/api/config', (req, res) => {
    res.json({
      maxPointsPerRound: MAX_POINTS,
      difficulties: Object.values(DIFFICULTIES).map(({ id, label, rounds, description }) => ({ id, label, rounds, description })),
      world: { availability: catalog.availability({ mode: 'mundo' }) },
      countries: catalog.countries.map(country => ({
        code: country.code,
        name: country.name,
        bounds: country.bounds,
        mapName: country.mapName,
        availability: catalog.availability({ mode: 'pais', countryCode: country.code }),
      })),
    });
  });

  app.post('/api/games', (req, res) => {
    const game = store.createGame(req.body || {});
    res.status(201).json(store.describe(game));
  });

  app.get('/api/games/:id/round', (req, res) => {
    const game = store.getGame(req.params.id);
    const round = store.currentRound(game, { replace: req.query.replace === '1' });
    const { place } = round;
    res.json({
      roundId: round.id,
      round: round.number,
      totalRounds: game.order.length,
      image: place.image,
      hint: place.hint,
      credit: place.credit,
    });
  });

  app.get('/api/games/:id/summary', (req, res) => {
    res.json(store.summary(store.getGame(req.params.id)));
  });

  // Ronda suelta del modo clásico (todo el catálogo, sin partida). Se mantiene por compatibilidad.
  app.get('/api/round', (req, res) => {
    const seen = String(req.query.seen || '').split(',').map(Number);
    const round = store.legacyRound(seen);
    const { place } = round;
    res.json({ roundId: round.id, placeId: place.id, image: place.image, hint: place.hint, credit: place.credit });
  });

  app.post('/api/guess', (req, res) => {
    const { roundId, lat, lng } = req.body || {};
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
      return res.status(400).json({ error: 'Elige un punto válido del mapa.' });
    }
    res.json(store.guess(roundId, lat, lng));
  });

  // Área aproximada de la figura que el jugador dibuja en el mapa (mínimo 3 puntos = un triángulo).
  app.post('/api/area', (req, res) => {
    try {
      res.json(polygonArea((req.body || {}).points));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

  // Errores: los del juego traen su propio estado HTTP; el resto no filtra detalles al cliente.
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error instanceof GameError) return res.status(error.status).json({ error: error.message, ...error.extra });
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      return res.status(400).json({ error: 'La solicitud no es válida.' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error interno del servidor.' });
  });

  return app;
}

module.exports = { createApp };
