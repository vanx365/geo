'use strict';
const crypto = require('node:crypto');
const {
  MAX_POINTS, WORLD_SCALE_KM, DIFFICULTIES, GAME_LIFETIME_MS, ROUND_LIFETIME_MS, MAX_GAMES,
} = require('./config');
const { haversineKm, pointsFor } = require('./scoring');

/** Error con código HTTP, para que las rutas respondan con el estado correcto. */
class GameError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Baraja y reordena para que los primeros lugares sean de "claves" distintas (país o región):
 * así la partida tiene variedad geográfica antes de repetir una clave.
 */
function diversify(list, keyOf) {
  const seen = new Map();
  return shuffle(list)
    .map((place, order) => {
      const key = keyOf(place);
      const rank = seen.get(key) || 0;
      seen.set(key, rank + 1);
      return { place, rank, order };
    })
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(item => item.place);
}

/**
 * Elige los lugares de una partida sin repetir. Toma primero los del nivel de la dificultad
 * y, solo si faltan, completa con los niveles siguientes de `difficulty.tiers`.
 * Devuelve { order, spares }: los lugares de la partida (en orden aleatorio) y los de reserva.
 */
function selectPlaces(pool, difficulty, keyOf) {
  const ranked = difficulty.tiers.flatMap(tier => diversify(pool.filter(place => place.difficulty === tier), keyOf));
  return { order: shuffle(ranked.slice(0, difficulty.rounds)), spares: ranked.slice(difficulty.rounds) };
}

class GameStore {
  constructor(catalog) {
    this.catalog = catalog;
    this.games = new Map();
    this.rounds = new Map();   // roundId -> ronda (de una partida o suelta, ver /api/round)
    this.timer = setInterval(() => this.sweep(), 60000);
    this.timer.unref();
  }

  sweep() {
    const now = Date.now();
    for (const [id, round] of this.rounds) if (round.expires <= now) this.rounds.delete(id);
    for (const [id, game] of this.games) if (game.expires <= now) this.games.delete(id);
  }

  /** Crea una partida: valida la configuración y elige los lugares. */
  createGame({ mode, country: countryCode, difficulty: difficultyId }) {
    const difficulty = DIFFICULTIES[difficultyId];
    if (!difficulty) throw new GameError(400, 'Elige una dificultad válida: facil, intermedio o dificil.');
    if (mode !== 'mundo' && mode !== 'pais') throw new GameError(400, 'Elige un modo válido: mundo o pais.');

    let country = null;
    if (mode === 'pais') {
      country = this.catalog.getCountry(countryCode);
      if (!country) throw new GameError(400, 'Elige un país válido de la lista.');
    }

    const pool = this.catalog.placesFor({ mode, countryCode: country && country.code });
    const available = pool.filter(place => difficulty.tiers.includes(place.difficulty)).length;
    if (available < difficulty.rounds) {
      throw new GameError(422, `Aún no hay suficientes lugares para ${country ? country.name + ' · ' : ''}${difficulty.label}: ${available} de ${difficulty.rounds}.`, {
        available, required: difficulty.rounds,
      });
    }

    const keyOf = mode === 'pais' ? place => place.region || place.countryCode : place => place.countryCode;
    const { order, spares } = selectPlaces(pool, difficulty, keyOf);

    if (this.games.size >= MAX_GAMES) this.games.delete(this.games.keys().next().value);
    const game = {
      id: crypto.randomUUID(),
      mode,
      country,
      difficulty,
      scaleKm: (country ? country.scoreScaleKm : WORLD_SCALE_KM) * difficulty.precision,
      order,
      spares,
      results: [],
      active: null,
      expires: Date.now() + GAME_LIFETIME_MS,
    };
    this.games.set(game.id, game);
    return game;
  }

  getGame(id) {
    const game = this.games.get(id);
    if (!game || game.expires <= Date.now()) throw new GameError(410, 'La partida ha caducado. Empieza una nueva.');
    game.expires = Date.now() + GAME_LIFETIME_MS;
    return game;
  }

  /**
   * Devuelve la ronda activa de la partida (la crea si hace falta). Si `replace` es true y la
   * ronda aún no se respondió, cambia su lugar por uno de reserva (por ejemplo, si la foto no cargó).
   */
  currentRound(game, { replace = false } = {}) {
    if (game.results.length >= game.order.length) throw new GameError(409, 'La partida ya terminó.');
    const index = game.results.length;
    if (replace && game.active && !game.active.result) {
      if (!game.spares.length) throw new GameError(503, 'No hay otro lugar disponible para reemplazar esta foto.');
      game.order[index] = game.spares.shift();
      this.rounds.delete(game.active.id);
      game.active = null;
    }
    if (!game.active || game.active.expires <= Date.now()) {
      if (game.active) this.rounds.delete(game.active.id);
      game.active = this.makeRound(game.order[index], game.scaleKm, { game, number: index + 1 });
    }
    return game.active;
  }

  makeRound(place, scaleKm, extra = {}) {
    const round = { id: crypto.randomUUID(), place, scaleKm, expires: Date.now() + ROUND_LIFETIME_MS, ...extra };
    this.rounds.set(round.id, round);
    return round;
  }

  /** Ronda suelta del modo clásico (/api/round), compatible con la versión anterior. */
  legacyRound(seenIds) {
    const seen = new Set(seenIds);
    const remaining = this.catalog.places.filter(place => !seen.has(place.id));
    const pool = remaining.length ? remaining : this.catalog.places;
    return this.makeRound(pool[crypto.randomInt(pool.length)], WORLD_SCALE_KM);
  }

  /** Califica una jugada. Las coordenadas reales nunca salen del servidor antes de este paso. */
  guess(roundId, lat, lng) {
    const round = this.rounds.get(roundId);
    if (!round || round.expires <= Date.now()) {
      throw new GameError(410, 'Esta ronda ha caducado. Puedes cargar otra foto para continuar.');
    }
    if (round.result) {
      if (lat === round.guess.lat && lng === round.guess.lng) return this.withProgress(round);
      throw new GameError(409, 'Ya confirmaste otra ubicación en esta ronda.');
    }
    if (round.game && round.game.active !== round) {
      throw new GameError(409, 'Esta ronda ya no está activa en la partida.');
    }

    const { place } = round;
    const distance = haversineKm(lat, lng, place.lat, place.lng);
    round.guess = { lat, lng };
    round.result = {
      distanceKm: Math.round(distance),
      points: pointsFor(distance, round.scaleKm),
      actual: { lat: place.lat, lng: place.lng },
      name: place.name,
      country: place.country,
      fact: place.fact,
    };
    if (round.game) {
      round.game.results.push({
        round: round.number, ...round.result, image: place.image, guess: round.guess,
      });
      round.game.active = null;
    }
    return this.withProgress(round);
  }

  withProgress(round) {
    if (!round.game) return round.result;
    return { ...round.result, game: this.progress(round.game) };
  }

  progress(game) {
    return {
      round: game.results.length,
      totalRounds: game.order.length,
      totalPoints: game.results.reduce((sum, row) => sum + row.points, 0),
      finished: game.results.length === game.order.length,
    };
  }

  /** Resumen de una partida terminada. Todos los números los calcula el servidor. */
  summary(game) {
    if (game.results.length < game.order.length) throw new GameError(409, 'La partida aún no termina.');
    const rows = game.results;
    const totalPoints = rows.reduce((sum, row) => sum + row.points, 0);
    const best = rows.reduce((a, b) => (b.points > a.points ? b : a));
    const worst = rows.reduce((a, b) => (b.points < a.points ? b : a));
    return {
      ...this.describe(game),
      totalPoints,
      averageDistanceKm: Math.round(rows.reduce((sum, row) => sum + row.distanceKm, 0) / rows.length),
      bestRound: best.round,
      worstRound: worst.round,
      rounds: rows.map(({ round, name, country, distanceKm, points, image, fact }) => ({
        round, name, country, distanceKm, points, image, fact,
      })),
    };
  }

  describe(game) {
    return {
      gameId: game.id,
      mode: game.mode,
      country: game.country ? { code: game.country.code, name: game.country.name } : null,
      difficulty: { id: game.difficulty.id, label: game.difficulty.label },
      totalRounds: game.order.length,
      maxPoints: game.order.length * MAX_POINTS,
    };
  }
}

module.exports = { GameStore, GameError, selectPlaces, diversify };
