const GeoMap = (() => {
  const element = document.getElementById('map');
  const detail = document.getElementById('detail');
  const notice = document.getElementById('tileNotice');
  const map = L.map(element, {
    minZoom: 0, maxZoom: 18, zoomSnap: 0.25, zoomDelta: 1,
    maxBounds: [[-85, -180], [85, 180]], maxBoundsViscosity: 1,
    scrollWheelZoom: false,
  }).setView([12, 0], 1);

  map.createPane('countries').style.zIndex = 210;
  map.createPane('detail').style.zIndex = 350;
  // Solo se piden teselas dentro del mundo: fuera de él OpenStreetMap responde con error
  // y la capa de detalle se desactivaba sola al ver el mapa entero.
  const TILE_BOUNDS = [[-85.05, -180], [85.05, 180]];
  const terrain = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    pane: 'detail', noWrap: true, maxZoom: 18, bounds: TILE_BOUNDS,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  detail.addEventListener('change', () => {
    notice.hidden = true;
    if (detail.checked) terrain.addTo(map);
    else terrain.remove();
  });
  terrain.on('tileerror', () => {
    if (!detail.checked) return;
    detail.checked = false;
    terrain.remove();
    notice.hidden = false;
  });

  const WORLD_BOUNDS = [[-85, -180], [85, 180]];
  const WORLD_VIEW = [[-58, -175], [78, 175]];
  const marks = L.layerGroup().addTo(map);
  let countries;
  let region = null;   // null = mundo; { bounds, mapName } = un país
  let enabled = false;
  let guess = null;
  let pin = null;
  let onPick = () => {};

  function marker(point, color, radius) {
    return L.circleMarker(point, { radius, color: '#fff', weight: 2.5, fillColor: color, fillOpacity: 1 }).addTo(marks);
  }

  function pick(point) {
    if (!enabled || Math.abs(point.lng) > 180) return;
    guess = point;
    if (pin) pin.setLatLng(point);
    else pin = marker(point, '#196858', 8);
    onPick(point);
  }
  // Mientras se mide un área, los clics marcan esquinas de la figura en vez de la respuesta.
  let clickOverride = null;
  map.on('click', event => (clickOverride ? clickOverride(event.latlng) : pick(event.latlng)));
  element.addEventListener('keydown', event => {
    if (event.target === element && event.key === 'Enter') {
      event.preventDefault();
      if (clickOverride) clickOverride(map.getCenter());
      else pick(map.getCenter());
    }
  });

  // Vista satélite (Esri World Imagery, sin API key): sirve para dibujar el contorno de un lote.
  const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    pane: 'detail', noWrap: true, maxZoom: 19, bounds: TILE_BOUNDS,
    attribution: 'Imágenes &copy; Esri',
  });

  const baseStyle = { color: '#95a991', weight: 1, fillColor: '#f3efda', fillOpacity: 1 };
  function styleFor(feature) {
    if (!region) return baseStyle;
    // En modo país se resalta el país elegido y se atenúan los demás.
    return feature.properties.name === region.mapName
      ? { ...baseStyle, color: '#196858', weight: 2, fillColor: '#e2ecc9' }
      : { ...baseStyle, fillColor: '#ebe8d6' };
  }

  return {
    map,
    setClickOverride(fn) { clickOverride = fn; },
    /** Capa de fondo para medir áreas: 'atlas' (sin capa), 'calles' u 'satelite'. */
    setBase(name) {
      if (name === 'satelite') satellite.addTo(map);
      else satellite.remove();
      const streets = name === 'calles';
      if (detail.checked !== streets) {
        detail.checked = streets;
        detail.dispatchEvent(new Event('change'));
      }
    },
    /** Limita el mapa a un país ({ bounds, mapName }) o lo devuelve al mundo entero (null). */
    configure(nextRegion) {
      region = nextRegion;
      map.invalidateSize();   // El mapa estaba oculto: hay que medir su tamaño antes de calcular el zoom.
      if (countries) countries.setStyle(styleFor);
      if (region) {
        const limits = L.latLngBounds(region.bounds).pad(0.2);
        map.setMaxBounds(limits);
        map.setMinZoom(0);
        map.setMinZoom(Math.max(0, map.getBoundsZoom(limits)));
      } else {
        map.setMaxBounds(WORLD_BOUNDS);
        map.setMinZoom(0);
      }
    },
    async prepare() {
      if (countries) return;
      const response = await fetch('/world.json');
      if (!response.ok) throw Error('No se pudo cargar el mapa.');
      countries = L.geoJSON(await response.json(), {
        pane: 'countries',
        style: styleFor,
        onEachFeature(feature, layer) {
          layer.bindTooltip(feature.properties.name, { sticky: true, direction: 'top' });
        },
        attribution: '<a href="https://www.naturalearthdata.com/">Natural Earth</a>',
      }).addTo(map);
    },
    onPick(fn) { onPick = fn; },
    enable() { enabled = true; },
    disable() { enabled = false; },
    getGuess() { return guess; },
    showResult(actual) {
      const lineStyle = { color: '#424d43', weight: 2, dashArray: '5 6', interactive: false };
      // Si cruzamos el antimeridiano, corta la línea en ambos bordes del atlas.
      if (Math.abs(actual.lng - guess.lng) > 180) {
        const edge = guess.lng > 0 ? 180 : -180;
        const fraction = (edge - guess.lng) / (actual.lng + 2 * edge - guess.lng);
        const lat = guess.lat + fraction * (actual.lat - guess.lat);
        L.polyline([[guess, [lat, edge]], [[lat, -edge], actual]], lineStyle).addTo(marks);
      } else {
        L.polyline([guess, actual], lineStyle).addTo(marks);
      }
      pin.bringToFront().bindTooltip('Tu marca');
      marker(actual, '#c6572d', 7).bindTooltip('Lugar real');
      map.fitBounds(L.latLngBounds(guess, actual), { padding: [30, 30], maxZoom: 9, animate: false });
    },
    reset() {
      enabled = false;
      guess = null;
      pin = null;
      marks.clearLayers();
      map.invalidateSize();
      map.fitBounds(region ? region.bounds : WORLD_VIEW, { padding: region ? [10, 10] : [3, 3], animate: false });
    },
  };
})();
