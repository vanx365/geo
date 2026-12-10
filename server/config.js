'use strict';
/**
 * Configuración central de GeoLogika.
 * Todo lo que define "cómo se juega" (rondas, niveles, puntaje) vive aquí.
 */

// Puntaje máximo por ronda (no cambia con la dificultad).
const MAX_POINTS = 5000;

// Escala de decaimiento del puntaje en el modo Mundo (km). Es el valor original del juego:
// puntos = 5000 * e^(-distancia_km / escala)
const WORLD_SCALE_KM = 1500;

/**
 * Niveles de dificultad.
 *  - rounds:    cantidad de rondas de la partida.
 *  - tiers:     niveles del catálogo (campo `difficulty` de cada lugar) de los que se toman los
 *               lugares, por orden de prioridad. Los niveles siguientes solo se usan si el propio
 *               nivel no alcanza para completar las rondas (ver docs/CONTENIDO.md).
 *  - precision: multiplicador de la escala del puntaje. 1 = igual que el juego original;
 *               menor que 1 exige más precisión para conseguir los mismos puntos.
 */
const DIFFICULTIES = {
  facil: {
    id: 'facil',
    label: 'Fácil',
    rounds: 5,
    tiers: ['facil'],
    precision: 1,
    description: 'Lugares muy reconocibles.',
  },
  intermedio: {
    id: 'intermedio',
    label: 'Intermedio',
    rounds: 10,
    tiers: ['intermedio', 'facil'],
    precision: 1,
    description: 'Lugares más difíciles de identificar y más variedad.',
  },
  dificil: {
    id: 'dificil',
    label: 'Difícil',
    rounds: 20,
    tiers: ['dificil', 'intermedio', 'facil'],
    precision: 0.6,
    description: 'Lugares poco conocidos. El puntaje exige más precisión.',
  },
};

const MODES = ['mundo', 'pais'];

// Vida útil en memoria de rondas y partidas.
const ROUND_LIFETIME_MS = 60 * 60 * 1000;
const GAME_LIFETIME_MS = 3 * 60 * 60 * 1000;
const MAX_GAMES = 5000;

module.exports = {
  MAX_POINTS, WORLD_SCALE_KM, DIFFICULTIES, MODES,
  ROUND_LIFETIME_MS, GAME_LIFETIME_MS, MAX_GAMES,
};
