// Herramienta para medir el área de una figura dibujada en el mapa.
// El jugador marca las esquinas (mínimo 3 = un triángulo), se dibuja el
// polígono y el servidor calcula su área aproximada (POST /api/area).
const GeoArea = (() => {
  const $ = id => document.getElementById(id);
  const map = GeoMap.map;

  let points = [];
  let markers = [];
  let polygon = null;
  let active = false;
  let requestId = 0;   // Para ignorar respuestas viejas del servidor
  let hadDetail = false;   // Si "Más detalle" estaba activo antes de medir
  let viewBefore = null;   // Vista del mapa antes de medir

  const fmt = (n, decimals = 0) => n.toLocaleString('es-PE', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });

  function describeArea(r) {
    if (r.areaKm2 >= 1) return `${fmt(r.areaKm2, 2)} km² (${fmt(r.areaHa, 0)} ha)`;
    if (r.areaHa >= 1) return `${fmt(r.areaHa, 2)} ha (${fmt(r.areaM2, 0)} m²)`;
    return `${fmt(r.areaM2, 1)} m²`;
  }

  const describeLength = m => (m >= 1000 ? `${fmt(m / 1000, 2)} km` : `${fmt(m, 1)} m`);

  // Redibuja la figura y pide el área al servidor
  async function update() {
    $('areaCount').textContent = points.length;
    $('areaWarn').hidden = true;
    $('areaPerimeter').textContent = '';
    $('areaUndo').disabled = points.length === 0;
    $('areaClear').disabled = points.length === 0;

    if (polygon) { polygon.remove(); polygon = null; }
    if (points.length >= 2) {
      polygon = L.polygon(points, { color: '#b64d28', weight: 3, fillColor: '#efaa70', fillOpacity: 0.35, interactive: false }).addTo(map);
    }

    const myRequest = ++requestId;
    if (points.length < 3) {
      $('areaValue').textContent = `Marca al menos 3 puntos (faltan ${3 - points.length}).`;
      return;
    }

    try {
      const response = await fetch('/api/area', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: points.map(p => ({ lat: p.lat, lng: p.lng })) }),
      });
      const data = await response.json();
      if (myRequest !== requestId) return;   // El jugador ya cambió la figura
      if (!response.ok) throw Error(data.error);
      const shape = data.vertices === 3 ? 'Triángulo' : `Polígono de ${data.vertices} lados`;
      $('areaValue').textContent = `${shape}: ${describeArea(data)} (aprox.)`;
      $('areaPerimeter').innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = describeLength(data.perimeterM);
      $('areaPerimeter').append(strong, ' de perímetro');
      $('areaWarn').hidden = !data.selfIntersecting;
    } catch (error) {
      if (myRequest !== requestId) return;
      $('areaValue').textContent = error.message || 'No se pudo calcular el área. Comprueba que el servidor esté disponible.';
    }
  }

  function addPoint(latlng) {
    points.push(latlng);
    markers.push(L.circleMarker(latlng, { radius: 6, color: '#fff', weight: 2.5, fillColor: '#b64d28', fillOpacity: 1, interactive: false }).addTo(map));
    update();
  }

  function undo() {
    if (!points.length) return;
    points.pop();
    markers.pop().remove();
    update();
  }

  function clear() {
    markers.forEach(m => m.remove());
    if (polygon) polygon.remove();
    points = []; markers = []; polygon = null;
    update();
  }

  function setBase(name) {
    GeoMap.setBase(name);
    document.querySelector(`input[name="areaBase"][value="${name}"]`).checked = true;
  }

  function start() {
    active = true;
    hadDetail = $('detail').checked;
    viewBefore = { center: map.getCenter(), zoom: map.getZoom() };   // Para volver a la misma vista
    GeoMap.setClickOverride(addPoint);
    map.scrollWheelZoom.enable();
    setBase('calles');
    $('areaPanel').hidden = false;
    $('areaBtn').hidden = true;
    update();
    $('areaTitle').focus({ preventScroll: true });
  }

  function stop() {
    if (!active) return;
    active = false;
    clear();
    GeoMap.setClickOverride(null);
    map.scrollWheelZoom.disable();
    GeoMap.setBase(hadDetail ? 'calles' : 'atlas');
    if (viewBefore) map.setView(viewBefore.center, viewBefore.zoom, { animate: false });
    $('areaPanel').hidden = true;
    $('areaBtn').hidden = false;
  }

  $('areaBtn').addEventListener('click', start);
  $('areaUndo').addEventListener('click', undo);
  $('areaClear').addEventListener('click', clear);
  $('areaClose').addEventListener('click', stop);
  document.querySelectorAll('input[name="areaBase"]').forEach(input => {
    input.addEventListener('change', () => GeoMap.setBase(input.value));
  });

  return { start, stop };
})();
