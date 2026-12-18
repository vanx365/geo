// Cálculo aproximado del área de un polígono dibujado sobre el mapa.
//
// Idea: la Tierra es curva, pero para figuras pequeñas (un lote, un parque,
// una ciudad) podemos "aplanar" la zona alrededor del polígono y usar
// geometría plana. El resultado es una aproximación con un pequeño error,
// que crece si la figura es muy grande (miles de km).
//
// Pasos:
//   1. Convertir cada punto (lat, lng) a metros (x, y) con una proyección
//      equirectangular centrada en la latitud media del polígono.
//   2. Aplicar la fórmula del área de Gauss (fórmula del "zapato" o shoelace):
//        A = |Σ (x_i * y_(i+1) - x_(i+1) * y_i)| / 2

const R = 6371008.8; // radio medio de la Tierra en metros
const toRad = (d) => (d * Math.PI) / 180;

// Paso 1: (lat, lng) -> (x, y) en metros
function projectToMeters(points) {
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng0 = points[0].lng;
  const cosLat0 = Math.cos(toRad(lat0));
  return points.map((p) => {
    // Diferencia de longitud entre -180 y 180 (por si la figura cruza el antimeridiano)
    let dLng = p.lng - lng0;
    dLng = ((dLng + 540) % 360) - 180;
    return {
      x: R * toRad(dLng) * cosLat0,
      y: R * toRad(p.lat - lat0)
    };
  });
}

// Paso 2: fórmula del área de Gauss (shoelace)
function shoelace(xy) {
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i];
    const b = xy[(i + 1) % xy.length]; // el último punto se une con el primero
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

// Perímetro: suma de los lados en metros
function perimeter(xy) {
  let p = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i];
    const b = xy[(i + 1) % xy.length];
    p += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return p;
}

// ¿Se cruzan los segmentos p1-p2 y p3-p4?
function segmentsCross(p1, p2, p3, p4) {
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

// Si los lados se cruzan (figura en forma de "8"), la fórmula da un área incorrecta
function isSelfIntersecting(xy) {
  const n = xy.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // Saltar lados vecinos (comparten un vértice)
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(xy[i], xy[(i + 1) % n], xy[j], xy[(j + 1) % n])) return true;
    }
  }
  return false;
}

function polygonArea(points) {
  if (!Array.isArray(points) || points.length < 3) {
    throw new Error('Se necesitan al menos 3 puntos (un triángulo).');
  }
  if (points.length > 200) {
    throw new Error('La figura puede tener como máximo 200 puntos.');
  }
  for (const p of points) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) ||
        Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) {
      throw new Error('Coordenadas inválidas.');
    }
  }
  const xy = projectToMeters(points);
  const areaM2 = shoelace(xy);
  return {
    vertices: points.length,
    areaM2,
    areaHa: areaM2 / 10000,
    areaKm2: areaM2 / 1e6,
    perimeterM: perimeter(xy),
    selfIntersecting: isSelfIntersecting(xy)
  };
}

module.exports = { polygonArea, projectToMeters, shoelace };
