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
  const terrain = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    pane: 'detail', noWrap: true, maxZoom: 18,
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

  const marks = L.layerGroup().addTo(map);
  let countries;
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
  map.on('click', event => pick(event.latlng));
  element.addEventListener('keydown', event => {
    if (event.target === element && event.key === 'Enter') {
      event.preventDefault();
      pick(map.getCenter());
    }
  });

  return {
    async prepare() {
      if (countries) return;
      const response = await fetch('/world.json');
      if (!response.ok) throw Error('No se pudo cargar el mapa.');
      countries = L.geoJSON(await response.json(), {
        pane: 'countries',
        style: { color: '#95a991', weight: 1, fillColor: '#f3efda', fillOpacity: 1 },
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
      map.fitBounds([[-58, -175], [78, 175]], { padding: [3, 3], animate: false });
    },
  };
})();
