'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DIFFICULTIES } = require('./config');

const TIERS = Object.keys(DIFFICULTIES);
const DEFAULT_PLACES = path.join(__dirname, 'data', 'places.json');
const DEFAULT_COUNTRIES = path.join(__dirname, 'data', 'countries.json');
const DEFAULT_PUBLIC = path.join(__dirname, '..', 'public');

const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;

function insideBounds(lat, lng, [[south, west], [north, east]]) {
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

/** Países (códigos ISO) a los que pertenece un lugar. */
function codesOf(place) {
  return [place.countryCode, ...(place.alsoCountryCodes || [])];
}

/**
 * Revisa el catálogo y devuelve la lista de errores. No lanza: así el servidor y el script
 * `npm run validate` pueden mostrarlos todos juntos.
 */
function validate(places, countries, { publicDir = DEFAULT_PUBLIC, checkImages = true } = {}) {
  const errors = [];
  const countryByCode = new Map();

  countries.forEach((country, i) => {
    const label = `País #${i + 1} (${country.code || '?'})`;
    if (!/^[A-Z]{2}$/.test(country.code || '')) errors.push(`${label}: "code" debe ser un código ISO de 2 letras en mayúsculas.`);
    if (countryByCode.has(country.code)) errors.push(`${label}: código duplicado.`);
    if (!isText(country.name) || !isText(country.mapName)) errors.push(`${label}: faltan "name" o "mapName".`);
    const b = country.bounds;
    const validBounds = Array.isArray(b) && b.length === 2 && b.every(p => Array.isArray(p) && p.length === 2 && p.every(isNumber))
      && b[0][0] < b[1][0] && b[0][1] < b[1][1];
    if (!validBounds) errors.push(`${label}: "bounds" debe ser [[sur, oeste], [norte, este]].`);
    if (!isNumber(country.scoreScaleKm) || country.scoreScaleKm <= 0) errors.push(`${label}: "scoreScaleKm" debe ser un número positivo.`);
    if (!Array.isArray(country.regions)) errors.push(`${label}: "regions" debe ser una lista (puede estar vacía).`);
    countryByCode.set(country.code, country);
  });

  const ids = new Set();
  places.forEach((place, i) => {
    const label = `Lugar #${place.id ?? i + 1} (${place.name || '?'})`;
    if (!Number.isInteger(place.id)) errors.push(`${label}: "id" debe ser un entero.`);
    else if (ids.has(place.id)) errors.push(`${label}: "id" repetido.`);
    ids.add(place.id);
    for (const field of ['name', 'country', 'fact', 'hint', 'credit', 'image']) {
      if (!isText(place[field])) errors.push(`${label}: falta el campo "${field}".`);
    }
    if (!isNumber(place.lat) || Math.abs(place.lat) > 90 || !isNumber(place.lng) || Math.abs(place.lng) > 180) {
      errors.push(`${label}: coordenadas inválidas.`);
    }
    if (!/^[A-Z]{2}$/.test(place.countryCode || '')) errors.push(`${label}: "countryCode" debe ser un código ISO de 2 letras.`);
    if (!TIERS.includes(place.difficulty)) errors.push(`${label}: "difficulty" debe ser ${TIERS.join(', ')}.`);
    if (checkImages && isText(place.image) && !fs.existsSync(path.join(publicDir, place.image))) {
      errors.push(`${label}: no existe el archivo de la foto ${place.image}.`);
    }

    // Si el país está registrado, el lugar debe estar dentro de su territorio y tener región válida.
    const country = countryByCode.get(place.countryCode);
    if (country) {
      if (isNumber(place.lat) && isNumber(place.lng) && Array.isArray(country.bounds) && !insideBounds(place.lat, place.lng, country.bounds)) {
        errors.push(`${label}: sus coordenadas caen fuera del territorio de ${country.name}.`);
      }
      if (country.regions.length && !country.regions.includes(place.region)) {
        errors.push(`${label}: "region" debe ser ${country.regions.join(', ')}.`);
      }
      if (place.category && country.categories && !country.categories.includes(place.category)) {
        errors.push(`${label}: "category" debe ser ${country.categories.join(', ')}.`);
      }
    }
  });
  return errors;
}

/** Carga y valida el catálogo. Lanza un Error con todos los problemas si algo está mal. */
function loadCatalog(options = {}) {
  const places = options.places || JSON.parse(fs.readFileSync(options.placesPath || DEFAULT_PLACES, 'utf8'));
  const countries = options.countries || JSON.parse(fs.readFileSync(options.countriesPath || DEFAULT_COUNTRIES, 'utf8'));
  const errors = validate(places, countries, options);
  if (errors.length) throw new Error('Catálogo inválido:\n - ' + errors.join('\n - '));
  return new Catalog(places, countries);
}

class Catalog {
  constructor(places, countries) {
    this.places = places;
    this.countries = countries;
    this.countryByCode = new Map(countries.map(country => [country.code, country]));
  }

  getCountry(code) {
    return this.countryByCode.get(code);
  }

  /** Lugares que pueden aparecer según el modo. En modo país solo los de ese país. */
  placesFor({ mode, countryCode }) {
    if (mode === 'mundo') return this.places;
    return this.places.filter(place => codesOf(place).includes(countryCode));
  }

  /** Cuántos lugares hay para cada dificultad en un modo (propios del nivel y total disponible). */
  availability(scope) {
    const pool = this.placesFor(scope);
    const result = {};
    for (const difficulty of Object.values(DIFFICULTIES)) {
      const native = pool.filter(place => place.difficulty === difficulty.tiers[0]).length;
      const available = pool.filter(place => difficulty.tiers.includes(place.difficulty)).length;
      result[difficulty.id] = {
        rounds: difficulty.rounds,
        available,
        native,
        ready: available >= difficulty.rounds,
        filledFromLowerTiers: available >= difficulty.rounds && native < difficulty.rounds,
      };
    }
    return result;
  }
}

module.exports = { loadCatalog, validate, Catalog, codesOf };
