# GeoLogika

Juego web educativo inspirado en GeoGuessr. El jugador ve la foto de un lugar del mundo, lo ubica en un mapa interactivo y, al terminar cada ronda, aprende un dato sobre ese lugar. Cuanto más cerca esté de la ubicación real, más puntos gana.

Proyecto del curso **Lenguaje de Programación I** 
Docente: Richart Escobedo Quispe.

## Integrantes

| Integrante | Rol |
|---|---|
| Edwin Coaguila Suarez | Backend: servidor, rondas, cálculo de distancia y puntaje |
| Robert Vilca Mendoza | Frontend: interfaz, mapa y estilos |
| Cristhian Chunga Pacheco | Contenido: lugares, fotos y datos educativos |

Cada integrante trabaja en su propia rama y une sus cambios a `main` mediante Pull Request.

## Cómo se juega

1. Observa la foto. Puedes ampliarla o abrir **Pista del lugar**. La pista es opcional y mantiene el mismo puntaje.
2. Haz clic o toca el mapa para colocar tu marca. Puedes moverla antes de confirmar. Con el teclado, enfoca el mapa, usa las flechas para desplazarte y pulsa **Entrar** para marcar el centro. Los controles **+** y **−** ajustan el zoom.
3. Pulsa **Confirmar ubicación**. El mapa muestra tu marca y el lugar real, junto con la distancia, los puntos y un dato sobre el sitio.
4. Completa **cinco rondas**, cada una con un lugar distinto del catálogo de 21. Al final puedes revisar los cinco intentos y volver a jugar. El máximo es **25 000 puntos**.

El puntaje de cada ronda se calcula con la distancia entre tu clic y el lugar real (fórmula de Haversine): `puntos = 5000 * e^(-distancia_km / 1500)`.

## Tecnologías

| Tecnología | Para qué se usa |
|---|---|
| HTML, CSS y JavaScript | Interfaz del juego |
| Node.js | Entorno de ejecución del servidor |
| Express | Servidor web y API |
| Leaflet + Natural Earth | Atlas mundial interactivo servido desde el proyecto |
| OpenStreetMap | Capa opcional de detalle con conexión a Internet |
| dotenv | Lectura de variables de entorno desde `.env` |

## Estructura del proyecto

```
geo/
├── public/              # Frontend
│   ├── css/style.css    # Estilos
│   ├── js/main.js       # Flujo del juego (rondas, puntaje, pantallas)
│   ├── js/map.js        # Mapa de Leaflet (clics, marcadores, línea)
│   ├── photos/          # Fotografías de las rondas
│   ├── world.json       # Fronteras del mapa base
│   ├── creditos.html    # Fuentes, autores y licencias
│   └── index.html
├── server/              # Backend
│   ├── data/places.json # Lugares: foto, coordenadas, país y dato educativo
│   └── index.js         # API y servidor Express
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

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/round` | Acepta `seen` con los identificadores ya jugados, separados por comas. Devuelve una ronda con foto, pista y crédito. |
| POST | `/api/guess` | Recibe `roundId`, `lat` y `lng`. Devuelve distancia, puntos, coordenadas reales, nombre, país y dato educativo. Reenviar la misma marca recupera el resultado si se perdió la conexión. |

Las rondas se conservan en memoria durante una hora. Si una caduca o se reinicia el servidor, la interfaz permite cargar otra foto y conserva los puntos de las rondas terminadas mientras siga abierta la página.

## Video de demostración
https://youtu.be/z0DNGYuGWpU?si=L2gpYnJdZ9oN6yb6

## Video código backend
https://youtu.be/K3OK9XQPtVk?si=Na6Vq05zW9QIqhD5

## Próximas mejoras

- Niveles de dificultad (países, regiones, ciudades).
- [x] Temporizador por ronda. 
- [x] Pistas con IA que ayuden a razonar sin revelar la respuesta. 
- [x] Más lugares y fotos. 
