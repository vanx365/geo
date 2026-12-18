# GeoLogika

Juego web educativo inspirado en GeoGuessr. El jugador ve la foto de un lugar del mundo, lo ubica en un mapa interactivo y, al terminar cada ronda, aprende un dato sobre ese lugar. Cuanto más cerca esté de la ubicación real, más puntos gana. Se puede jugar con todo el mundo o por país, en tres dificultades.

Proyecto del curso **Lenguaje de Programación I** 
Docente: Richart Escobedo Quispe.

## Integrantes

| Integrante | Rol |
|---|---|
| Edwin Coaguila Suarez | Backend: servidor, rondas, cálculo de distancia y puntaje |
| Robert Vilca Mendoza | Frontend: interfaz, mapa y estilos |
| Cristhian Chunga Pacheco | Contenido: lugares, fotos y datos educativos · Medición de áreas en el mapa |

Cada integrante trabaja en su propia rama y une sus cambios a `main` mediante Pull Request.

## Modos de juego y dificultades

Al entrar eliges cómo jugar:

1. **Modo**: **Mundo** (lugares de todo el planeta) o **Por país** (solo lugares de un país).
2. **País** (solo en modo por país): el selector muestra los países registrados.
3. **Dificultad**: la cantidad de rondas se ajusta sola.

| Dificultad | Rondas | Lugares | Puntaje |
|---|---|---|---|
| Fácil | 5 | Muy reconocibles, de países variados | Escala original |
| Intermedio | 10 | Más difíciles de identificar y con más variedad | Escala original |
| Difícil | 20 | Poco conocidos, con pocas referencias visuales | Más exigente (la escala baja a 0,6) |

En una partida **no se repite ningún lugar**. La pantalla muestra siempre el modo, el país, la dificultad, el número de rondas, el progreso (`Ronda 3 de 10`) y el puntaje acumulado. Al terminar verás el puntaje total, el resultado de cada ronda y un resumen (distancia media, mejor y peor ronda).

### Modo por país

Todas las fotos pertenecen al país elegido y el mapa se limita a ese país. El puntaje usa la distancia entre tu marca y el lugar real, con una escala propia de cada país (Perú: 350 km). Perú reparte los lugares entre **costa, sierra y selva**.

> **Estado del contenido:** el catálogo tiene 21 lugares y solo uno es peruano, así que **Perú aparece desactivado hasta completar los lugares necesarios** (5, 10 y 20 según el nivel). El modo Mundo funciona en los tres niveles, aunque en Difícil solo hay 3 lugares propios del nivel y el resto se completa con lugares de niveles más fáciles hasta que se amplíe el catálogo. Qué falta y cómo ampliarlo: [docs/CONTENIDO.md](docs/CONTENIDO.md).

### Cómo se juega una ronda

1. Observa la foto. Puedes ampliarla o abrir **Pista del lugar**. La pista es opcional y mantiene el mismo puntaje.
2. Haz clic o toca el mapa para colocar tu marca. Puedes moverla antes de confirmar. Con el teclado, enfoca el mapa, usa las flechas para desplazarte y pulsa **Entrar** para marcar el centro. Los controles **+** y **−** ajustan el zoom.
3. Pulsa **Confirmar ubicación**. El mapa muestra tu marca y el lugar real, junto con la distancia, los puntos y un dato sobre el sitio.
4. Completa todas las rondas. Al final puedes revisar tu recorrido, jugar otra vez con la misma configuración o cambiar de modo.

El puntaje de cada ronda se calcula con la distancia entre tu clic y el lugar real (fórmula de Haversine): `puntos = 5000 * e^(-distancia_km / escala)`. El máximo es **5 000 puntos por ronda**. La escala es 1 500 km en el modo Mundo, la del país en el modo por país, y en Difícil se multiplica por 0,6.

## Medir el área de una figura (por ejemplo, tu lote)

> **Aporte de Cristhian Chunga Pacheco** · rama [`cristhian-chunga`](https://github.com/vanx365/geo/tree/cristhian-chunga)

<p align="center"><img src="docs/img/medir-area.jpg" width="360" alt="Herramienta Medir área: polígono de 4 lados dibujado en vista satélite sobre la Plaza de Armas de Arequipa, con su área (1,12 ha) y perímetro"></p>

### Qué se agregó

Una herramienta dentro del juego para **dibujar una figura sobre el mapa y calcular su área aproximada**, por ejemplo la de un lote, una plaza o un terreno. La figura debe tener como mínimo un triángulo (3 puntos) y puede tener tantos lados como se quiera.

| Parte | Archivo | Qué hace |
|---|---|---|
| Cálculo | [`server/area.js`](server/area.js) | Convierte las coordenadas a metros, calcula el área con la fórmula de Gauss, el perímetro y detecta lados cruzados. |
| API | [`server/app.js`](server/app.js) | Nueva ruta `POST /api/area`: recibe los puntos y responde con el área. |
| Herramienta | [`public/js/area.js`](public/js/area.js) | Panel **Medir área**: marcar esquinas, dibujar el polígono, deshacer, limpiar y volver al juego. |
| Mapa | [`public/js/map.js`](public/js/map.js) | Vista **satélite**, clics para marcar esquinas y arreglo para que la capa de calles no se desactive al ver el mundo entero. |
| Interfaz | [`public/index.html`](public/index.html), [`public/css/style.css`](public/css/style.css) | Botón y panel con los colores del juego. |
| Pruebas | [`test/area.test.js`](test/area.test.js) | 8 pruebas del cálculo y de la API (`npm test`). |

### Cómo se usa

Debajo del mapa está el botón **Medir área de una figura**. Sirve para dibujar un polígono sobre el mapa y saber cuánto mide su superficie.

1. Pulsa **Medir área de una figura**. Se abre el panel y el mapa pasa a mostrar las calles.
2. Acerca el mapa a la zona con **+** o con la rueda del ratón. Elige **Satélite** para ver los terrenos desde arriba.
3. Haz clic en cada esquina, en orden alrededor de la figura. Con **3 puntos** se forma un triángulo; con más, un polígono de cualquier número de lados.
4. El juego dibuja la figura y muestra su **área aproximada** (m², hectáreas o km²) y su **perímetro**.
5. **Deshacer punto** quita la última esquina, **Limpiar** borra la figura y **Volver al juego** regresa a la ronda sin perder tu marca y con el mapa como estaba.

### Cómo se calcula

El cálculo está en [`server/area.js`](server/area.js):

1. **De grados a metros.** Cada punto `(lat, lng)` se convierte a metros `(x, y)` con una proyección equirectangular centrada en la figura:
   `x = R · Δlng · cos(lat_media)` y `y = R · Δlat`, con `R = 6 371 km`. El coseno corrige que los meridianos se juntan hacia los polos.
2. **Fórmula del área de Gauss** (fórmula del zapato o *shoelace*):
   `A = | Σ (xᵢ · yᵢ₊₁ − xᵢ₊₁ · yᵢ) | / 2`. El último punto se une con el primero para cerrar la figura.
3. **Perímetro:** suma de la longitud de cada lado (Pitágoras).
4. **Validaciones:** mínimo 3 puntos, coordenadas válidas y aviso si los lados se cruzan (figura en forma de "8"), porque en ese caso el área no es correcta.

Es una **aproximación**: aplanar la Tierra introduce un pequeño error que crece con el tamaño de la figura. Para un lote o una plaza el error es menor al 0,1 %.

| Ejemplo | Resultado |
|---|---|
| Lote de 20 m × 20 m | 400 m² |
| Triángulo rectángulo de catetos 100 m | 5 000 m² |
| Plaza de Armas de Arequipa (4 esquinas) | ≈ 1,12 ha |
| Tres puntos en línea recta | 0 m² |

## Tecnologías

| Tecnología | Para qué se usa |
|---|---|
| HTML, CSS y JavaScript | Interfaz del juego |
| Node.js | Entorno de ejecución del servidor |
| Express | Servidor web y API |
| Leaflet + Natural Earth | Atlas mundial interactivo servido desde el proyecto |
| OpenStreetMap | Capa opcional de detalle con conexión a Internet |
| Esri World Imagery | Vista satélite para medir áreas (con conexión a Internet) |
| dotenv | Lectura de variables de entorno desde `.env` |

## Estructura del proyecto

```
geo/
├── public/                  # Frontend
│   ├── css/style.css        # Estilos
│   ├── js/main.js           # Flujo del juego (selección, rondas, puntaje, pantallas)
│   ├── js/map.js            # Mapa de Leaflet (clics, marcadores, línea, límites por país, vista satélite)
│   ├── js/area.js           # Herramienta para dibujar una figura y medir su área
│   ├── photos/              # Fotografías de las rondas
│   ├── world.json           # Fronteras del mapa base
│   ├── creditos.html        # Equipo, fuentes, autores y licencias
│   └── index.html
├── server/                  # Backend
│   ├── data/places.json     # Lugares: foto, coordenadas, país, dificultad y dato educativo
│   ├── data/countries.json  # Países disponibles para el modo por país
│   ├── config.js            # Dificultades, rondas y puntaje máximo
│   ├── catalog.js           # Carga y validación del catálogo
│   ├── games.js             # Partidas: selección sin repetir, rondas y puntaje
│   ├── scoring.js           # Distancia (Haversine) y puntos
│   ├── area.js              # Área aproximada y perímetro de un polígono
│   ├── app.js               # Rutas de la API
│   ├── index.js             # Arranque del servidor
│   └── validate-catalog.js  # npm run validate
├── test/                    # Pruebas automáticas (y e2e/ para navegador)
├── docs/CONTENIDO.md        # Cómo ampliar el catálogo y qué contenido falta
├── package.json
├── .gitignore
└── README.md
```

## Requisitos

- [Node.js](https://nodejs.org) (versión LTS)
- Git
- Conexión a Internet para clonar e instalar. Una vez instalado, el juego funciona con el servidor local. Activa **Más detalle** para ver las calles de OpenStreetMap cuando tengas conexión.

## Cómo ejecutarlo

```
git clone https://github.com/vanx365/geo.git
cd geo
npm ci
npm start
```

Abre **http://localhost:3000** en el navegador. Para detener el servidor, presiona `Ctrl + C`.

> En Windows, si PowerShell tiene los scripts bloqueados, usa la terminal **Command Prompt** o escribe `npm.cmd ci` y `npm.cmd start`. Para cambiar de puerto, crea un archivo `.env` con, por ejemplo, `PORT=3001`.

## API del servidor

El servidor elige los lugares, guarda las coordenadas reales y calcula el puntaje: el navegador solo envía su marca. Las coordenadas, el nombre y el dato de un lugar se revelan únicamente después de confirmar la jugada.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/config` | Dificultades, países y cuántos lugares hay disponibles para cada combinación. |
| POST | `/api/games` | Crea una partida. Recibe `mode` (`mundo` o `pais`), `difficulty` (`facil`, `intermedio`, `dificil`) y `country` (código ISO, solo en modo `pais`). Responde `422` si el país aún no tiene suficientes lugares. |
| GET | `/api/games/:id/round` | Devuelve la ronda actual (foto, pista y crédito). Recargar devuelve la misma foto. Con `?replace=1` cambia una foto que no cargó por otro lugar. |
| POST | `/api/guess` | Recibe `roundId`, `lat` y `lng`. Devuelve distancia, puntos, coordenadas reales, nombre, país, dato educativo y, si la ronda pertenece a una partida, el progreso (`game`). Reenviar la misma marca recupera el resultado si se perdió la conexión. |
| GET | `/api/games/:id/summary` | Resumen de una partida terminada: total, resultado de cada ronda y estadísticas. |
| GET | `/api/round` | Ronda suelta del modo clásico (se conserva por compatibilidad). Acepta `seen` con los identificadores ya jugados. |
| POST | `/api/area` | Recibe `points: [{ lat, lng }, …]` (mínimo 3). Devuelve `areaM2`, `areaHa`, `areaKm2`, `perimeterM`, `vertices` y `selfIntersecting`. Responde `400` si hay menos de 3 puntos o coordenadas inválidas. |

Las rondas y partidas se conservan en memoria (1 y 3 horas). Si una ronda caduca o se reinicia el servidor, la interfaz permite cargar la ronda de nuevo y conserva los puntos de las rondas terminadas mientras la partida siga activa.

## Pruebas

```
npm test            # Pruebas de la API, el catálogo, el puntaje, los créditos y el cálculo de áreas
npm run validate    # revisa places.json / countries.json y muestra el contenido disponible
```

Las pruebas usan un catálogo **sintético** (`test/fixtures.js`, lugares marcados como `[PRUEBA]`) para comprobar Perú con 5, 10 y 20 rondas aunque el catálogo real aún no tenga suficientes lugares peruanos. Ese catálogo nunca se carga en el juego.

Prueba opcional en navegador real (necesita Python y Playwright con Chromium):

```
PORT=3100 node server/index.js &
node test/e2e/fixture-server.js 3200 &
python3 test/e2e/browser_test.py http://localhost:3100 http://localhost:3200
```

## Video de demostración
https://youtu.be/z0DNGYuGWpU?si=L2gpYnJdZ9oN6yb6

## Video código backend
https://youtu.be/K3OK9XQPtVk?si=Na6Vq05zW9QIqhD5

## Próximas mejoras

- [x] Niveles de dificultad (Fácil, Intermedio y Difícil).
- [x] Modo por países con selector escalable.
- Ampliar el catálogo de Perú y de otros países (ver [docs/CONTENIDO.md](docs/CONTENIDO.md)).
- [x] Temporizador por ronda. 
- [x] Pistas con IA que ayuden a razonar sin revelar la respuesta. 
- [x] Más lugares y fotos.
- [x] Medir el área de una figura en el mapa (mínimo un triángulo), con vista satélite. 
