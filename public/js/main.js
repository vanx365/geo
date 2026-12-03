const TOTAL_ROUNDS = 5;
const $ = id => document.getElementById(id);
const number = value => value.toLocaleString('es-PE');
const historyRows = [];
let current = null;
let failedPhoto = null;
let total = 0;
let busy = false;
let retryAction;

function showError(message, retry) {
  $('errorText').textContent = message;
  $('errorBox').hidden = false;
  retryAction = retry;
  $('retry').focus();
}

async function loadRound() {
  if (busy) return;
  busy = true;
  current = null;
  const index = historyRows.length;
  $('roundNum').textContent = index + 1;
  [...$('progress').children].forEach((dot, i) => {
    dot.className = i < index ? 'done' : i === index ? 'current' : '';
  });
  $('result').hidden = true;
  $('errorBox').hidden = true;
  $('actions').hidden = false;
  $('guessBtn').disabled = true;
  $('enlarge').disabled = true;
  $('selection').textContent = 'Elige un punto en el mapa.';
  $('hint').open = false;
  $('hint').hidden = true;
  $('credit').textContent = '';
  $('photo').hidden = true;
  $('loading').hidden = false;
  $('loading').textContent = 'Cargando fotografía…';
  GeoMap.reset();

  try {
    await GeoMap.prepare();
    const seen = historyRows.map(row => row.placeId);
    if (failedPhoto !== null) seen.push(failedPhoto);
    const response = await fetch('/api/round?seen=' + seen.join(','));
    if (!response.ok) throw Error();
    const round = await response.json();
    $('photo').src = round.image;
    try {
      await $('photo').decode();
    } catch {
      failedPhoto = round.placeId;
      throw Error();
    }
    current = round;
    failedPhoto = null;
    $('photo').hidden = false;
    $('loading').hidden = true;
    $('enlarge').disabled = false;
    $('hintText').textContent = round.hint;
    $('hint').hidden = false;
    $('credit').textContent = round.credit;
    GeoMap.enable();
  } catch {
    $('loading').textContent = 'Ronda pendiente';
    showError('No se pudo cargar la ronda. Comprueba que el servidor esté disponible y vuelve a intentarlo.', loadRound);
  } finally {
    busy = false;
  }
}

GeoMap.onPick(point => {
  $('guessBtn').disabled = false;
  $('selection').textContent = 'Tu marca: ' + point.lat.toFixed(2) + '°, ' + point.lng.toFixed(2) + '°. Puedes moverla.';
});

async function submitGuess() {
  const guess = GeoMap.getGuess();
  if (busy || !current || !guess) return;
  busy = true;
  GeoMap.disable();
  $('guessBtn').disabled = true;
  $('errorBox').hidden = true;
  $('selection').textContent = 'Calculando distancia…';

  try {
    const response = await fetch('/api/guess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roundId: current.roundId, lat: guess.lat, lng: guess.lng }),
    });
    if (response.status === 410 || response.status === 409) {
      $('actions').hidden = true;
      showError('La ronda ya no está disponible. Carga otra foto para continuar con el mismo puntaje.', loadRound);
      return;
    }
    if (!response.ok) throw Error();
    const data = await response.json();
    historyRows.push({ ...data, placeId: current.placeId, image: current.image });
    current = null;
    total += data.points;
    $('total').textContent = number(total);
    $('distance').textContent = number(data.distanceKm) + ' km';
    $('points').textContent = number(data.points);
    $('country').textContent = data.country;
    $('place').textContent = data.name;
    $('fact').textContent = data.fact;
    $('nextBtn').textContent = historyRows.length === TOTAL_ROUNDS ? 'Ver mi recorrido →' : 'Siguiente ronda →';
    $('actions').hidden = true;
    $('result').hidden = false;
    GeoMap.showResult(data.actual);
    $('place').focus({ preventScroll: true });
  } catch {
    $('actions').hidden = true;
    showError('No se recibió el resultado. Reintenta para recuperar el puntaje de tu marca.', submitGuess);
  } finally {
    busy = false;
  }
}

function showFinal() {
  $('game').hidden = true;
  $('finalScore').textContent = number(total);
  const rows = historyRows.map((round, i) => {
    const row = document.createElement('li');
    const thumb = document.createElement('img');
    thumb.src = round.image;
    thumb.alt = '';
    const info = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = round.name;
    const detail = document.createElement('small');
    detail.textContent = `Ronda ${i + 1} · ${round.country} · ${number(round.distanceKm)} km`;
    info.append(name, detail);
    const points = document.createElement('b');
    points.textContent = number(round.points) + ' pts';
    row.append(thumb, info, points);
    return row;
  });
  $('history').replaceChildren(...rows);
  $('final').hidden = false;
  $('finalTitle').focus();
}

$('guessBtn').addEventListener('click', submitGuess);
$('retry').addEventListener('click', () => retryAction());
$('nextBtn').addEventListener('click', () => {
  if (historyRows.length === TOTAL_ROUNDS) return showFinal();
  $('title').focus();
  loadRound();
});
$('againBtn').addEventListener('click', () => {
  historyRows.length = 0;
  total = 0;
  $('total').textContent = '0';
  $('final').hidden = true;
  $('game').hidden = false;
  $('title').focus();
  loadRound();
});
$('enlarge').addEventListener('click', () => {
  $('bigPhoto').src = $('photo').src;
  $('viewer').showModal();
});
$('closeViewer').addEventListener('click', () => $('viewer').close());
loadRound();
