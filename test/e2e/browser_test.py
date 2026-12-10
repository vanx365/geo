"""
Prueba de navegador (opcional). Requiere Python + Playwright con Chromium.
  node server/index.js            (PORT=3100)  -> catálogo real
  node test/e2e/fixture-server.js 3200         -> catálogo de prueba con Perú
  python3 test/e2e/browser_test.py http://localhost:3100 http://localhost:3200 [carpeta_capturas]
Falla si hay errores de consola, excepciones de página o peticiones fallidas.
"""
import sys, re, os
from playwright.sync_api import sync_playwright, expect

REAL, FIXT = sys.argv[1], sys.argv[2]
SHOTS = sys.argv[3] if len(sys.argv) > 3 else None
problems = []

def watch(page, label):
    page.on('console', lambda m: problems.append(f'[{label}] consola {m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: problems.append(f'[{label}] excepción: {e}'))
    page.on('requestfailed', lambda r: problems.append(f'[{label}] petición fallida: {r.url} {r.failure}'))
    page.on('response', lambda r: problems.append(f'[{label}] HTTP {r.status}: {r.url}') if r.status >= 400 and '/api/games' not in r.url else None)

def shot(page, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        page.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def pick(page, label='Elegir', x=0.5, y=0.5):
    page.wait_for_selector('#photo:not([hidden])')
    box = page.locator('#map').bounding_box()
    page.mouse.click(box['x'] + box['width'] * x, box['y'] + box['height'] * y)
    expect(page.locator('#guessBtn')).to_be_enabled()

def play(page, rounds, label, shots_prefix=None):
    """Juega todas las rondas y devuelve el texto de 'Tu marca' de la primera."""
    first_mark = None
    for i in range(1, rounds + 1):
        expect(page.locator('.kicker', has_text=re.compile(rf'Ronda {i} de {rounds}'))).to_be_visible()
        assert page.locator('#progress i').count() == rounds, 'puntos de progreso'
        assert page.locator('#progress i.done').count() == i - 1
        pick(page, x=0.3 + (i % 5) * 0.1, y=0.3 + (i % 4) * 0.1)
        if first_mark is None: first_mark = page.locator('#selection').text_content()
        page.click('#guessBtn')
        expect(page.locator('#result')).to_be_visible()
        if i == 1 and shots_prefix: shot(page, shots_prefix + '-resultado')
        page.click('#nextBtn')
    expect(page.locator('#final')).to_be_visible()
    return first_mark

VALUES = {'Mundo': 'mundo', 'Por país': 'pais', 'Perú': 'PE', 'Fácil': 'facil', 'Intermedio': 'intermedio', 'Difícil': 'dificil'}

def card(page, group, label):
    # Se elige por el valor del radio: el texto "Fácil" también aparece en la descripción de "Difícil".
    return page.locator(f'#{group}List label:has(input[value="{VALUES[label]}"])')

def start(page, mode, difficulty, country=None):
    page.goto(page.url.split('#')[0])
    expect(page.locator('#startBtn')).to_be_disabled()
    card(page, 'mode', mode).click()
    if country:
        card(page, 'country', country).click()
    card(page, 'difficulty', difficulty).click()
    expect(page.locator('#startBtn')).to_be_enabled()
    page.click('#startBtn')

with sync_playwright() as p:
    browser = p.chromium.launch()

    # ---------- Catálogo real: modo Mundo ----------
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    page = ctx.new_page(); watch(page, 'real')
    page.goto(REAL)
    expect(page.locator('#setup')).to_be_visible(); expect(page.locator('#game')).to_be_hidden()
    expect(page.locator('#startBtn')).to_be_disabled()
    expect(page.locator('#difficultyStep')).to_be_hidden()
    shot(page, '01-inicio')

    # Por país: Perú aparece, pero deshabilitado por falta de contenido; sin dificultad hasta elegir país
    card(page, 'mode', 'Por país').click()
    expect(page.locator('#countryStep')).to_be_visible()
    peru = card(page, 'country', 'Perú')
    expect(peru).to_contain_text('Contenido insuficiente')
    expect(peru.locator('input')).to_be_disabled()
    expect(page.locator('#difficultyStep')).to_be_hidden()
    shot(page, '02-pais-sin-contenido')

    for difficulty, rounds in [('Fácil', 5), ('Intermedio', 10), ('Difícil', 20)]:
        start(page, 'Mundo', difficulty)
        expect(page.locator('#game')).to_be_visible()
        info = page.locator('#matchInfo').text_content()
        assert 'Mundo' in info and difficulty in info and str(rounds) in info, info
        expect(page.locator('#mapTitle')).to_have_text('Mapa mundial')
        if rounds == 5: shot(page, '03-juego-mundo')
        play(page, rounds, difficulty, 'mundo' if rounds == 5 else None)
        # Resumen final
        expect(page.locator('#finalScore')).to_be_visible()
        assert page.locator('#history li').count() == rounds, 'filas del resumen'
        assert page.locator('#finalStats div').count() == 4
        expect(page.locator('#finalMax')).to_have_text(re.compile(r'^' + {5: '25', 10: '50', 20: '100'}[rounds] + r'[\s\u202f\u00a0.,]?000$'))
        fin = page.locator('#finalInfo').text_content()
        assert difficulty in fin and str(rounds) in fin
        # El puntaje de cabecera coincide con el final
        assert page.locator('#total').text_content() == page.locator('#finalScore').text_content()
        if rounds == 5: shot(page, '04-final')
        imgs = page.locator('#history img').evaluate_all('els => els.map(e => e.getAttribute("src"))')
        assert len(set(imgs)) == rounds, 'fotos repetidas en el resumen'

    # Jugar otra vez conserva la configuración; Cambiar vuelve al inicio
    page.click('#againBtn')
    expect(page.locator('.kicker', has_text='Ronda 1 de 20')).to_be_visible()
    page.click('#quitBtn')   # sin rondas jugadas: sale directo
    expect(page.locator('#setup')).to_be_visible()

    # Teclado: Enter sobre el mapa marca el centro
    start(page, 'Mundo', 'Fácil')
    page.wait_for_selector('#photo:not([hidden])')
    page.focus('#map'); page.keyboard.press('Enter')
    expect(page.locator('#guessBtn')).to_be_enabled()

    # Créditos
    page.goto(REAL + '/creditos.html')
    body = page.locator('body').text_content()
    for text in ['Edwin Coaguila Suarez', 'Robert Vilca Mendoza', 'Cristhian Chunga Pacheco', 'Uso de Inteligencia Artificial: 60%.']:
        assert text in body, text
    shot(page, '05-creditos')
    ctx.close()

    # ---------- Catálogo de prueba: modo Perú ----------
    ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
    page = ctx.new_page(); watch(page, 'peru')
    page.goto(FIXT)
    card(page, 'mode', 'Por país').click()
    expect(card(page, 'country', 'Perú').locator('input')).to_be_enabled()
    card(page, 'country', 'Perú').click()
    expect(page.locator('#difficultyStep')).to_be_visible()
    for level in ('Fácil', 'Intermedio', 'Difícil'):
        expect(card(page, 'difficulty', level).locator('input')).to_be_enabled()
    shot(page, '06-pais-peru')
    for difficulty, rounds in [('Fácil', 5), ('Intermedio', 10), ('Difícil', 20)]:
        start(page, 'Por país', difficulty, 'Perú')
        expect(page.locator('#game')).to_be_visible()
        info = page.locator('#matchInfo').text_content()
        assert 'Por país' in info and 'Perú' in info and difficulty in info and str(rounds) in info, info
        expect(page.locator('#mapTitle')).to_have_text('Mapa de Perú')
        page.wait_for_selector('#photo:not([hidden])')
        assert re.search(r'prueba-pe-', page.locator('#photo').get_attribute('src')), 'foto de otro país'
        # El centro del mapa en modo país cae dentro de Perú
        pick(page)
        m = re.search(r'(-?\d+\.\d+)°, (-?\d+\.\d+)°', page.locator('#selection').text_content())
        lat, lng = float(m.group(1)), float(m.group(2))
        assert -18.4 <= lat <= 0 and -81.4 <= lng <= -68.6, (lat, lng)
        if rounds == 5: shot(page, '07-juego-peru')
        play(page, rounds, 'Perú ' + difficulty, 'peru' if rounds == 5 else None)
        imgs = page.locator('#history img').evaluate_all('els => els.map(e => e.getAttribute("src"))')
        assert len(imgs) == rounds and len(set(imgs)) == rounds and all('prueba-pe-' in i for i in imgs)
    ctx.close()

    # ---------- Móvil ----------
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = ctx.new_page(); watch(page, 'movil')
    page.goto(FIXT)
    card(page, 'mode', 'Por país').tap()
    card(page, 'country', 'Perú').tap()
    card(page, 'difficulty', 'Difícil').tap()
    shot(page, '08-movil-inicio')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'desbordamiento horizontal (inicio)'
    page.tap('#startBtn')
    page.wait_for_selector('#photo:not([hidden])')
    shot(page, '09-movil-juego')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'desbordamiento horizontal (juego)'
    box = page.locator('#map').bounding_box()
    page.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    expect(page.locator('#guessBtn')).to_be_enabled()
    page.goto(FIXT + '/creditos.html')
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'desbordamiento horizontal (créditos)'
    shot(page, '10-movil-creditos')
    ctx.close()
    browser.close()

if problems:
    print('PROBLEMAS:'); [print(' -', x) for x in problems]; sys.exit(1)
print('OK: navegador sin errores de consola ni peticiones fallidas')
