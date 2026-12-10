# Guía de contenido de GeoLogika

Cómo ampliar el catálogo de lugares y países, y qué contenido falta hoy.
Regla de oro: **no se inventan coordenadas, fotos ni datos**. Cada lugar necesita una foto
con licencia que permita su uso, coordenadas comprobadas en una fuente fiable y su crédito.

## 1. Estado actual del catálogo

Catálogo real: **21 lugares** (`server/data/places.json`).

| Modo | Fácil (5) | Intermedio (10) | Difícil (20) |
|---|---|---|---|
| Mundo | 8 propios · listo | 10 propios · listo | 3 propios + 17 de niveles inferiores · listo, pero se completa con lugares más fáciles |
| Perú | **1 de 5 · falta** | **1 de 10 · falta** | **1 de 20 · falta** |

Hoy solo hay un lugar peruano (Machu Picchu). Por eso **Perú aparece en el selector pero está
desactivado** con el mensaje «Contenido insuficiente», y la API responde `422` si se intenta
crear una partida. En cuanto el catálogo llegue a los mínimos, se activa solo, sin tocar código.

Comprueba el estado en cualquier momento con:

```
npm run validate
```

### Qué falta exactamente

**Perú (mínimo para activar los tres niveles): 19 lugares nuevos** (20 en total con Machu Picchu).
Cada nivel toma primero los lugares de su propio nivel y completa con los niveles más fáciles solo si no alcanzan.
Lo recomendable para que cada nivel tenga identidad propia:

| Nivel | Lugares propios recomendados | Qué tipo de lugares |
|---|---|---|
| Fácil | 5 | Muy reconocibles (Machu Picchu ya está) |
| Intermedio | 10 | Atractivos y ciudades conocidas, con menos pistas evidentes |
| Difícil | 20 | Pueblos, carreteras, paisajes y lugares poco conocidos |

Reparto sugerido por regiones: costa ≈ 7, sierra ≈ 8, selva ≈ 5. Mezcla de categorías:
`ciudad`, `pueblo`, `turistico`, `carretera`, `paisaje`, `historico`.

**Mundo – Difícil:** solo hay 3 lugares propios del nivel. Conviene añadir al menos 17 lugares poco
conocidos de países variados para que Difícil no repita los lugares fáciles.

**Otros países** (Brasil, Argentina, Chile, Colombia, México, España, Japón, Estados Unidos…):
ninguno está registrado todavía. Cada uno necesita 20 lugares como mínimo (ver sección 3).

### Lugares candidatos para Perú (solo nombres; falta fuente de foto y coordenadas)

Son ideas para el equipo de contenido, **no están en el catálogo** y sus coordenadas deben
comprobarse antes de usarse: Plaza de Armas del Cusco, Sacsayhuamán, Ollantaytambo, Lago Titicaca
(islas flotantes de los Uros), Cañón del Colca, Líneas de Nazca, Huacachina, Chan Chan (Trujillo),
Kuélap, Laguna 69 (Huaraz), Vinicunca (Montaña de Siete Colores), Plaza de Armas de Arequipa y volcán
Misti, Islas Ballestas (Paracas), Caral, Choquequirao, Catarata de Gocta, Sillustani, río Amazonas
en Iquitos, Reserva Nacional Tambopata, Parque Nacional del Manu, Máncora.

## 2. Agregar un lugar

1. Guarda la foto en `public/photos/<id>.jpg` (peso razonable, idealmente < 400 KB).
2. Añade el lugar a `server/data/places.json`:

```json
{
  "id": 22,
  "name": "Nombre del lugar",
  "country": "Perú",
  "countryCode": "PE",
  "difficulty": "intermedio",
  "region": "sierra",
  "category": "turistico",
  "lat": 0.0000,
  "lng": 0.0000,
  "image": "/photos/22.jpg",
  "hint": "Pista que ayuda a razonar sin revelar la respuesta.",
  "fact": "Dato educativo que se muestra al terminar la ronda.",
  "credit": "Foto · Autor"
}
```

| Campo | Obligatorio | Detalle |
|---|---|---|
| `id` | sí | Entero único |
| `countryCode` | sí | Código ISO de 2 letras, en mayúsculas |
| `alsoCountryCodes` | no | Lugares en frontera: lista de otros países a los que también pertenece |
| `difficulty` | sí | `facil`, `intermedio` o `dificil` (qué tan difícil es identificarlo) |
| `region`, `category` | solo si el país está registrado | Valores permitidos definidos en `countries.json` |
| `lat`, `lng` | sí | Coordenadas del lugar que muestra la foto |

3. Agrega su crédito (autor, enlace a la ficha original y licencia) en `public/creditos.html`.
   Hay una prueba automática que falla si falta el crédito de algún lugar.
4. Ejecuta `npm run validate` y `npm test`.

El servidor valida el catálogo al arrancar y se detiene mostrando **todos** los errores si hay alguno:
foto inexistente, coordenadas fuera del país, región inválida, id repetido, etc.

**Criterio de dificultad:** `facil` = reconocible a primera vista; `intermedio` = requiere conocimientos
geográficos; `dificil` = pocas referencias visuales o lugar poco conocido.

## 3. Agregar un país

Añade una entrada en `server/data/countries.json` (los valores de Chile son solo un ejemplo ilustrativo: verifica `bounds` y `scoreScaleKm` antes de usar un país real):

```json
{
  "code": "CL",
  "name": "Chile",
  "mapName": "Chile",
  "bounds": [[-56.0, -75.7], [-17.5, -66.4]],
  "scoreScaleKm": 600,
  "regions": ["norte", "centro", "sur"],
  "categories": ["ciudad", "pueblo", "turistico", "carretera", "paisaje", "historico"]
}
```

| Campo | Para qué sirve |
|---|---|
| `code` | Código ISO que debe coincidir con `countryCode` de los lugares |
| `name` | Nombre que ve el jugador |
| `mapName` | Nombre exacto del país en `public/world.json` (para resaltarlo en el mapa) |
| `bounds` | `[[sur, oeste], [norte, este]]`: territorio del país. Limita el mapa y valida que cada lugar esté dentro |
| `scoreScaleKm` | Escala del puntaje en km (≈ un quinto de la longitud del país). Menor = más exigente |
| `regions` | Regiones válidas para el campo `region` de los lugares (sirve para dar variedad a la partida) |
| `categories` | Categorías válidas (opcional en los lugares) |

El país aparece en el selector automáticamente. Mientras no tenga contenido suficiente se muestra
desactivado; no hay que cambiar ningún otro archivo. Si el país tiene islas lejanas, amplía `bounds`
para incluirlas.
