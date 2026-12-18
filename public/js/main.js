const $ = id => document.getElementById(id);
const number = value => value.toLocaleString('es-PE');
const MAX_PER_ROUND = 5000;

let config = null;      // Dificultades, países y contenido disponible (GET /api/config)
let game = null;        // Partida en curso: { gameId, totalRounds, ... }
let choice = { mode: null, country: null, difficulty: null };
let current = null;     // Ronda en curso
let lastSettings = null;
let total = 0;
let played = 0;
let busy = false;
let retryAction;
let photoFailed = false;

/* ---------- Utilidades de pantalla ---------- */

function showScreen(name) {
  for (const id of ['setup', 'game', 'final']) $(id).hidden = id !== name;
  const heading = { setup: 'setupTitle', game: 'title', final: 'finalTitle' }[name];
  $(heading).focus({ preventScroll: true });
}

function setTotal(points) {
  total = points;
  $('total').textContent = number(points);
}

function chip(label, value) {
  const item = document.createElement('li');
  const small = document.createElement('span');
  small.textContent = label;
  const strong = document.createElement('strong');
  strong.textContent = value;
  item.append(small, strong);
  return item;
}

function matchChips(info) {
  const chips = [chip('Modo', info.mode === 'pais' ? 'Por país' : 'Mundo')];
  if (info.country) chips.push(chip('País', info.country.name));
  chips.push(chip('Dificultad', info.difficulty.label), chip('Rondas', String(info.totalRounds)));
  return chips;
}

function buildProgress(totalRounds) {
  const dots = Array.from({ length: totalRounds }, () => document.createElement('i'));
  $('progress').replaceChildren(...dots);
}

/* ---------- Pantalla de selección ---------- */

function choiceCard(group, value, title, detail, { disabled = false, checked = false } = {}) {
  const label = document.createElement('label');
  label.className = 'choice';
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name: group, value, disabled, checked });
  const body = document.createElement('span');
  const strong = document.createElement('strong');
  strong.textContent = title;
  const small = document.createElement('small');
  small.textContent = detail;
  body.append(strong, small);
  label.append(input, body);
  return label;
}

function availabilityFor() {
  if (choice.mode === 'mundo') return config.world.availability;
  const country = config.countries.find(item => item.code === choice.country);
  return country ? country.availability : null;
}

function roundsLabel(rounds) {
  return rounds + ' rondas';
}

function renderSetup() {
  // Los grupos se vuelven a dibujar en cada cambio: se recuerda el foco para no perderlo al usar el teclado.
  const focused = document.activeElement;
  const focusKey = focused && focused.form === $('setupForm') && focused.name ? [focused.name, focused.value] : null;
  const countryMode = choice.mode === 'pais';
  $('countryStep').hidden = !countryMode;
  $('difficultyNum').textContent = countryMode ? '3' : '2';

  $('modeList').replaceChildren(
    choiceCard('mode', 'mundo', 'Mundo', 'Fotos de lugares de todo el planeta.', { checked: choice.mode === 'mundo' }),
    choiceCard('mode', 'pais', 'Por país', 'Solo lugares de un país que tú eliges.', { checked: countryMode }),
  );

  if (countryMode) {
    $('countryList').replaceChildren(...config.countries.map(country => {
      const best = Math.max(...Object.values(country.availability).map(item => item.available));
      const playable = Object.values(country.availability).some(item => item.ready);
      const detail = playable ? 'Disponible' : `Contenido insuficiente (${best} lugar${best === 1 ? '' : 'es'} por ahora)`;
      return choiceCard('country', country.code, country.name, detail, { disabled: !playable, checked: choice.country === country.code });
    }));
  }

  const availability = availabilityFor();
  const showDifficulty = choice.mode === 'mundo' || (countryMode && choice.country);
  $('difficultyStep').hidden = !showDifficulty;
  if (showDifficulty) {
    $('difficultyList').replaceChildren(...config.difficulties.map(level => {
      const info = availability[level.id];
      let detail = `${roundsLabel(level.rounds)} · ${level.description}`;
      if (!info.ready) detail = `${roundsLabel(level.rounds)} · Faltan lugares: hay ${info.available} de ${level.rounds}`;
      else if (info.filledFromLowerTiers) detail += ' Se completa con lugares de niveles más fáciles.';
      return choiceCard('difficulty', level.id, level.label, detail, { disabled: !info.ready, checked: choice.difficulty === level.id });
    }));
  }

  const ready = Boolean(choice.mode && (!countryMode || choice.country) && choice.difficulty);
  $('startBtn').disabled = !ready;
  const country = config.countries.find(item => item.code === choice.country);
  const level = config.difficulties.find(item => item.id === choice.difficulty);
  if (ready) {
    $('setupSummary').textContent = `${countryMode ? country.name : 'Mundo'} · ${level.label} · ${roundsLabel(level.rounds)}`;
  } else if (!choice.mode) {
    $('setupSummary').textContent = 'Elige un modo para continuar.';
  } else if (countryMode && !choice.country) {
    $('setupSummary').textContent = 'Elige un país para continuar.';
  } else {
    $('setupSummary').textContent = 'Elige una dificultad para comenzar.';
  }

  if (focusKey) {
    const same = [...$('setupForm').elements].find(el => el.name === focusKey[0] && el.value === focusKey[1] && !el.disabled);
    if (same) same.focus();
  }
}

async function loadConfig() {
  $('setupError').hidden = true;
  try {
    const response = await fetch('/api/config');
    if (!response.ok) throw Error();
    config = await response.json();
    renderSetup();
  } catch {
    $('setupSummary').textContent = '';
    $('setupErrorText').textContent = 'No se pudieron cargar las opciones. Comprueba que el servidor esté disponible.';
    $('setupError').hidden = false;
  }
}

$('setupForm').addEventListener('change', event => {
  const { name, value } = event.target;
  if (name === 'mode') {
    choice = { mode: value, country: null, difficulty: null };
  } else if (name === 'country') {
    choice.country = value;
    // Si la dificultad elegida no está disponible en este país, se vuelve a pedir.
    if (!availabilityFor()[choice.difficulty]?.ready) choice.difficulty = null;
  } else if (name === 'difficulty') {
    choice.difficulty = value;
  }
  renderSetup();
});

$('setupRetry').addEventListener('click', loadConfig);
$('setupForm').addEventListener('submit', event => {
  event.preventDefault();
  startGame({ mode: choice.mode, country: choice.country, difficulty: choice.difficulty });
});

/* ---------- Partida ---------- */

async function startGame(settings) {
  if (busy) return;
  busy = true;
  $('startBtn').disabled = true;
  $('setupSummary').textContent = 'Preparando la partida…';
  try {
    const response = await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || 'No se pudo crear la partida.');

    lastSettings = settings;
    game = data;
    played = 0;
    setTotal(0);
    $('roundTotal').textContent = game.totalRounds;
    $('matchInfo').replaceChildren(...matchChips(game));
    buildProgress(game.totalRounds);

    const country = config.countries.find(item => item.code === settings.country);
    const region = game.mode === 'pais' && country ? { bounds: country.bounds, mapName: country.mapName } : null;
    $('mapTitle').textContent = region ? 'Mapa de ' + country.name : 'Mapa mundial';
    $('map').setAttribute('aria-label', `${$('mapTitle').textContent}. Usa las flechas para moverte y pulsa Entrar para marcar el centro.`);
    $('lede').textContent = region
      ? `Observa la foto y marca en el mapa en qué parte de ${country.name} se tomó.`
      : 'Observa la foto y marca en el mapa dónde crees que se tomó.';

    showScreen('game');
    GeoMap.configure(region);
    busy = false;
    await loadRound();
  } catch (error) {
    if ($('setup').hidden) backToSetup();   // Por ejemplo, al repetir partida desde el resumen.
    $('setupSummary').textContent = error.message;
    $('startBtn').disabled = !(choice.mode && choice.difficulty);
  } finally {
    busy = false;
  }
}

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
  const index = played;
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
  GeoArea.stop();   // Si se estaba midiendo un área, se cierra al cargar otra ronda
  GeoMap.reset();

  try {
    await GeoMap.prepare();
    // Si la foto anterior no cargó, el servidor la cambia por otro lugar de reserva.
    const replace = photoFailed ? '?replace=1' : '';
    const response = await fetch(`/api/games/${game.gameId}/round${replace}`);
    if (!response.ok) throw Error();
    const round = await response.json();
    $('photo').src = round.image;
    try {
      await $('photo').decode();
    } catch {
      photoFailed = true;
      throw Error();
    }
    current = round;
    photoFailed = false;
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
      showError('La ronda ya no está disponible. Carga la ronda de nuevo para continuar con el mismo puntaje.', loadRound);
      return;
    }
    if (!response.ok) throw Error();
    const data = await response.json();
    current = null;
    played = data.game.round;
    setTotal(data.game.totalPoints);   // El puntaje acumulado lo calcula el servidor.
    $('distance').textContent = number(data.distanceKm) + ' km';
    $('points').textContent = number(data.points);
    $('country').textContent = data.country;
    $('place').textContent = data.name;
    $('fact').textContent = data.fact;
    $('nextBtn').textContent = data.game.finished ? 'Ver mi recorrido →' : 'Siguiente ronda →';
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

/* ---------- Resultado final ---------- */

async function showFinal() {
  try {
    const response = await fetch(`/api/games/${game.gameId}/summary`);
    if (!response.ok) throw Error();
    const summary = await response.json();

    $('finalRounds').textContent = summary.rounds.length;
    $('finalRoundsTotal').textContent = summary.totalRounds;
    $('finalInfo').replaceChildren(...matchChips(summary));
    $('finalScore').textContent = number(summary.totalPoints);
    $('finalMax').textContent = number(summary.maxPoints);

    const stats = [
      ['Distancia media', number(summary.averageDistanceKm) + ' km'],
      ['Mejor ronda', 'Ronda ' + summary.bestRound],
      ['Peor ronda', 'Ronda ' + summary.worstRound],
      ['Promedio por ronda', number(Math.round(summary.totalPoints / summary.totalRounds)) + ' pts'],
    ].map(([term, value]) => {
      const box = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = value;
      box.append(dt, dd);
      return box;
    });
    $('finalStats').replaceChildren(...stats);

    const rows = summary.rounds.map(round => {
      const row = document.createElement('li');
      const thumb = document.createElement('img');
      thumb.src = round.image;
      thumb.alt = '';
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = round.name;
      const detail = document.createElement('small');
      detail.textContent = `Ronda ${round.round} · ${round.country} · ${number(round.distanceKm)} km`;
      info.append(name, detail);
      const points = document.createElement('b');
      points.textContent = number(round.points) + ' pts';
      row.append(thumb, info, points);
      return row;
    });
    $('history').replaceChildren(...rows);
    showScreen('final');
  } catch {
    showError('No se pudo cargar el resumen. Reintenta.', showFinal);
  }
}

function backToSetup() {
  GeoArea.stop();
  game = null;
  current = null;
  setTotal(0);
  $('result').hidden = true;
  showScreen('setup');
  renderSetup();
}

$('guessBtn').addEventListener('click', submitGuess);
$('retry').addEventListener('click', () => retryAction());
$('nextBtn').addEventListener('click', () => {
  if (played === game.totalRounds) return showFinal();
  $('title').focus();
  loadRound();
});
$('againBtn').addEventListener('click', () => startGame(lastSettings));
$('changeBtn').addEventListener('click', backToSetup);
$('quitBtn').addEventListener('click', () => {
  if (played === 0 || confirm('¿Salir de la partida? Perderás el puntaje de esta partida.')) backToSetup();
});
$('enlarge').addEventListener('click', () => {
  $('bigPhoto').src = $('photo').src;
  $('viewer').showModal();
});
$('closeViewer').addEventListener('click', () => $('viewer').close());
loadConfig();
