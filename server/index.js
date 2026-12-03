require('dotenv').config({ quiet: true });
const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const places = require('./data/places.json');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use('/vendor/leaflet', express.static(path.dirname(require.resolve('leaflet'))));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const rounds = new Map();
const lifetime = 60 * 60 * 1000;
setInterval(() => {
  for (const [id, round] of rounds) {
    if (round.expires <= Date.now()) rounds.delete(id);
  }
}, 60000).unref();

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = degrees => degrees * Math.PI / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

app.get('/api/round', (req, res) => {
  const seen = new Set(String(req.query.seen || '').split(',').map(Number));
  const remaining = places.filter(place => !seen.has(place.id));
  const pool = remaining.length ? remaining : places;
  const place = pool[crypto.randomInt(pool.length)];
  const roundId = crypto.randomUUID();
  rounds.set(roundId, { place, expires: Date.now() + lifetime });
  res.json({ roundId, placeId: place.id, image: place.image, hint: place.hint, credit: place.credit });
});

app.post('/api/guess', (req, res) => {
  const { roundId, lat, lng } = req.body || {};
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Elige un punto válido del mapa.' });
  }
  const round = rounds.get(roundId);
  if (!round || round.expires <= Date.now()) {
    return res.status(410).json({ error: 'Esta ronda ha caducado. Puedes cargar otra foto para continuar.' });
  }
  if (round.result) {
    if (lat === round.guess.lat && lng === round.guess.lng) return res.json(round.result);
    return res.status(409).json({ error: 'Ya confirmaste otra ubicación en esta ronda.' });
  }

  const { place } = round;
  const distance = haversineKm(lat, lng, place.lat, place.lng);
  round.guess = { lat, lng };
  round.result = {
    distanceKm: Math.round(distance),
    points: Math.round(5000 * Math.exp(-distance / 1500)),
    actual: { lat: place.lat, lng: place.lng },
    name: place.name,
    country: place.country,
    fact: place.fact,
  };
  res.json(round.result);
});

app.listen(PORT, () => console.log(`GeoLogika en http://localhost:${PORT}`));
