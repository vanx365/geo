'use strict';
/**
 * Catálogo SINTÉTICO solo para pruebas automáticas. No se carga nunca en el juego:
 * sirve para comprobar que 5/10/20 rondas, el filtrado por país y la ausencia de repeticiones
 * funcionan aunque el catálogo real todavía no tenga suficientes lugares de Perú.
 * Los nombres y coordenadas son inventados a propósito y están marcados como [PRUEBA].
 */
const real = require('../server/data/countries.json');

const PERU = real.find(country => country.code === 'PE');
const regions = ['costa', 'sierra', 'selva'];
const tiers = ['facil', 'intermedio', 'dificil'];

function peruPlaces() {
  // 22 lugares repartidos en regiones y niveles, con coordenadas dentro de la caja de Perú.
  const [[south, west], [north, east]] = PERU.bounds;
  return Array.from({ length: 22 }, (_, i) => ({
    id: 1000 + i,
    name: `[PRUEBA] Lugar peruano ${i + 1}`,
    country: 'Perú',
    countryCode: 'PE',
    difficulty: i < 7 ? 'facil' : i < 15 ? 'intermedio' : 'dificil',
    region: regions[i % 3],
    lat: south + (north - south) * ((i + 1) / 24),
    lng: west + (east - west) * (((i * 7) % 22 + 1) / 24),
    image: `/photos/prueba-pe-${i}.jpg`,
    hint: 'Pista de prueba', fact: 'Dato de prueba', credit: 'Prueba',
  }));
}

function otherPlaces() {
  // 3 de Chile (país de prueba con contenido insuficiente) y 24 de otros países.
  const chile = Array.from({ length: 3 }, (_, i) => ({
    id: 2000 + i, name: `[PRUEBA] Lugar chileno ${i + 1}`, country: 'Chile', countryCode: 'CL',
    difficulty: tiers[i], region: 'norte', lat: -33 - i, lng: -70.5,
    image: `/photos/prueba-cl-${i}.jpg`, hint: 'Pista de prueba', fact: 'Dato de prueba', credit: 'Prueba',
  }));
  const world = Array.from({ length: 24 }, (_, i) => ({
    id: 3000 + i, name: `[PRUEBA] Lugar mundial ${i + 1}`, country: `País ${i % 12}`,
    countryCode: String.fromCharCode(65 + (i % 12)) + 'X', difficulty: tiers[i % 3],
    lat: -50 + i * 4, lng: -170 + i * 14,
    image: `/photos/prueba-mundo-${i}.jpg`, hint: 'Pista de prueba', fact: 'Dato de prueba', credit: 'Prueba',
  }));
  return [...chile, ...world];
}

const countries = [
  PERU,
  {
    code: 'CL', name: 'Chile', mapName: 'Chile', bounds: [[-56, -76], [-17, -66]],
    scoreScaleKm: 500, regions: ['norte'], categories: [],
  },
];

module.exports = { places: [...peruPlaces(), ...otherPlaces()], countries, PERU };
