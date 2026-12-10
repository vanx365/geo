'use strict';
const { MAX_POINTS } = require('./config');

/** Distancia entre dos coordenadas sobre la esfera terrestre (fórmula de Haversine), en km. */
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = degrees => degrees * Math.PI / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

/** Puntos de una ronda: 5000 * e^(-distancia / escala). Con distancia 0 siempre da 5000. */
function pointsFor(distanceKm, scaleKm) {
  return Math.round(MAX_POINTS * Math.exp(-distanceKm / scaleKm));
}

module.exports = { haversineKm, pointsFor };
