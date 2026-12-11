# Proyecto integrador: Cinéfilo

## Portada

**Institución:** ______________________________________________<br>
**Carrera / grupo:** ___________________________________________<br>
**Asignaturas:** Inteligencia Artificial · Tópicos Avanzados de Ingeniería de Software<br>
**Nombre del proyecto:** Cinéfilo — recomendador de películas<br>
**Integrantes:** ______________________________________________<br>
**Docente(s):** _______________________________________________<br>
**Fecha de entrega:** __________________________________________

> Completar los campos editables antes de entregar. La consigna fuente no especifica nombres, institución, grupo ni fecha.

## Planteamiento del problema

Elegir una película puede requerir revisar muchos títulos y comparar género, duración y el tipo de experiencia que busca la persona. Una lista sin filtros ni criterios visibles obliga al usuario a hacer esa comparación manualmente y dificulta descubrir opciones afines a su tiempo y estado de ánimo.

Cinéfilo organiza un catálogo curado y permite buscar, filtrar y ordenar películas. A partir de un género y las preferencias que elija la persona, propone hasta 3, 5 o 10 títulos. Cada propuesta muestra un puntaje heurístico y sus motivos.

## Objetivo del programa

Construir una aplicación web que permita explorar un catálogo de películas y generar recomendaciones deterministas según preferencias explícitas de género, estado de ánimo, duración máxima, contenido LGBT+ verificado, audiencia y época de estreno. La persona también puede elegir cuántos resultados desea. El sistema debe explicar por qué ordenó cada resultado y ofrecer una interfaz usable tanto en pantallas de escritorio como móviles.

## Alcance

- Catálogo curado de 41 películas precargadas en PostgreSQL, incluidas 11 con temática LGBT+. Con un token de TMDB se habilitan la búsqueda paginada y las candidatas externas.
- Géneros disponibles: acción, aventura, animación, comedia, crimen, drama, fantasía, terror, romance, ciencia ficción y suspenso.
- Estados de ánimo disponibles: inspirador, acogedor, divertido, emotivo, tenso, desconcertante, aventurero y corazón roto.
- Servicio HTTP para catálogo, géneros, detalle, recomendaciones y estado de la conexión a datos.
- La recomendación es una heurística explicable basada en etiquetas y reglas; no entrena un modelo con datos de usuarios.
- Filtro **Solo cine LGBT+**: incluye únicamente títulos con metadatos explícitos reconocidos; no infiere identidad ni representación a partir de la sinopsis, el título o los géneros.
- Filtros opcionales de audiencia según clasificación de Estados Unidos y de época de estreno; la cantidad de recomendaciones se puede elegir entre 3, 5 y 10.

## Requisitos funcionales

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-01 | Consultar el catálogo de películas. | La aplicación recibe y muestra las películas disponibles. |
| RF-02 | Buscar por texto y filtrar por género. | El catálogo devuelve títulos que coinciden con los criterios suministrados. |
| RF-03 | Ordenar el catálogo por título, año o duración. | La respuesta sigue el orden seleccionado; el orden predeterminado es por título. |
| RF-04 | Consultar el detalle de una película. | Se obtiene una película por identificador, con sus metadatos. |
| RF-05 | Consultar los géneros disponibles. | Se muestran los géneros que admite el sistema. |
| RF-06 | Recomendar películas según género, estado de ánimo opcional y duración máxima opcional. | La respuesta respeta la cantidad elegida y explica la puntuación de las candidatas elegibles. |
| RF-07 | Informar el estado de salud del servicio y la base de datos. | El endpoint de salud permite comprobar la conexión a PostgreSQL. |
| RF-08 | Filtrar el catálogo y las recomendaciones por contenido LGBT+ verificado. | Al activar el filtro, solo aparecen títulos con metadatos explícitos reconocidos; sin activarlo, el catálogo no se restringe por esa marca. |
| RF-09 | Filtrar por audiencia y época; elegir la cantidad de recomendaciones. | Cada filtro limita candidatas antes de puntuar; la cantidad acepta 3, 5 o 10 y por defecto es 5. |
| RF-10 | Explorar por temporada y recomendar historias de desamor. | Navidad y Spooky Season limitan catálogo y recomendaciones. Corazón roto selecciona historias curadas o con metadatos de ruptura, desamor o amor no correspondido. |

## Requisitos no funcionales

| ID | Requisito | Criterio / decisión de diseño |
|---|---|---|
| RNF-01 | Usabilidad. | La persona debe poder explorar el catálogo y entender las recomendaciones y sus razones sin conocer el algoritmo. |
| RNF-02 | Adaptabilidad. | En móvil, Inicio, Para ti y Catálogo están al alcance desde una barra inferior. Las transiciones respetan la preferencia de movimiento reducido. |
| RNF-03 | Consistencia. | Las mismas preferencias y datos deben producir el mismo orden de recomendaciones. |
| RNF-04 | Mantenibilidad. | Interfaz, API, persistencia y reglas de recomendación tienen responsabilidades separadas. |
| RNF-05 | Despliegue reproducible. | Los servicios deben poder iniciarse localmente con Docker Compose y la base PostgreSQL configurada. |
| RNF-06 | Respuestas estructuradas. | La API entrega JSON; los errores usan un objeto con código y mensaje. |
| RNF-07 | Dependencia de datos controlada. | El catálogo y las reglas funcionan con datos locales. Las carátulas de TMDB tienen una ilustración local de respaldo. |
| RNF-08 | Procedencia transparente de atributos de representación. | La marca LGBT+ depende de palabras clave explícitas verificadas en metadatos; los datos ausentes no se presentan como confirmación. |

## Algoritmo de recomendación

El sistema usa una estrategia de búsqueda y puntuación basada en reglas (content-based). Primero descarta cualquier película que no incluya el género solicitado. Luego aplica, si se seleccionaron, el límite de duración, la marca LGBT+ verificada, la audiencia y la época. Son filtros de elegibilidad, no bonos de puntuación. Si no se selecciona el filtro LGBT+, no se excluyen títulos por esa marca. Si el dato necesario para un filtro (por ejemplo, clasificación o año) es desconocido, la película no se incluye cuando ese filtro está activo.

Para cada candidata restante:

```text
puntuación = 50
             + 30 si coincide con el estado de ánimo solicitado
             + suma de afinidades entre el género elegido
               y los otros géneros de la película (pesos curados de 1 a 8)
             + 15 si se eligió Terror y LGBT+ y TMDB etiqueta el título como terror queer
```

Luego ordena por puntuación descendente, año descendente y título ascendente, y entrega la cantidad solicitada (3, 5 o 10; por defecto, 5). Si TMDB aporta candidatas elegibles, reserva al menos un lugar dentro del límite solicitado para una de ellas. El ánimo de esas películas se estima por sus géneros. La API adjunta razones de coincidencia y afinidad. El puntaje es una escala interna de ordenamiento.

### Criterio del filtro LGBT+

El filtro usa metadatos de palabras clave explícitas de TMDB (incluida la keyword LGBT+ verificada por el backend). El backend marca un título únicamente cuando confirma ese metadato; no clasifica contenido leyendo su sinopsis ni infiere orientación, identidad o representación. La propiedad `lgbt` se devuelve como `true` para títulos confirmados; si no hay evidencia verificada, el campo se omite. Esta señal describe la clasificación de metadatos disponible y no evalúa la calidad ni amplitud de la representación.

### Criterio del filtro de público

Se consultan las clasificaciones de Estados Unidos. Familiar admite G y PG. Hasta adolescentes añade PG-13. Clasificación alta admite R y NC-17. La curaduría temática y la clasificación de público son criterios independientes. La aplicación permite combinarlos con la época de estreno.

### Temporada y corazón roto

La temporada se asigna por curaduría local y palabras clave de TMDB. Navidad exige una temática navideña. Spooky Season agrupa Halloween, brujas, fantasmas y terror sobrenatural. Corazón roto es una selección temática de historias de desamor, ruptura o amor no correspondido. La ficha muestra los motivos de la recomendación.

## Contrato de la API

| Método y ruta | Uso | Respuesta principal |
|---|---|---|
| `GET /api/movies` | Consultar la colección local. Acepta `genre`, `search`, `sort`, `page`, `lgbt`, `audience`, `period` y `season`. La búsqueda por título y la exploración por filtros incluyen TMDB cuando está disponible. | `{ "movies": [...], "hasMore": true, "tmdb": "available" }` |
| `GET /api/movies/:id` | Consultar una película por identificador. | Objeto de película. |
| `GET /api/genres` | Consultar las opciones de género. | `{ "genres": [{ "slug": "...", "name": "..." }] }` |
| `GET /api/recommendations` | Requiere `genre`. Acepta `mood`, `maxDuration`, `lgbt`, `audience`, `period`, `season` y `limit`. | Preferencias y arreglo `recommendations` con película, puntuación y razones. |
| `GET /api/health` | Comprobar servicio y conexión a datos. | Estado de salud. |

Los errores siguen la forma `{ "error": { "code": "...", "message": "..." } }`. Los parámetros inválidos de recomendación se rechazan; un identificador de película inexistente responde con error.

`lgbt=true` activa el filtro. `audience` admite `family`, `teen` y `adult`. `period` admite `pre2000`, `2000s`, `2010s` y `2020plus`. `season` admite `christmas` y `halloween`. El ánimo Corazón roto se solicita con `mood=heartbreak`. `limit` admite 3, 5 y 10.

## Diagrama de flujo

```mermaid
flowchart TD
    A([Inicio]) --> B[Cargar catálogo y géneros]
    B --> C{¿Carga correcta?}
    C -- No --> D[Mostrar estado de error y permitir reintento]
    D --> B
    C -- Sí --> E[Mostrar catálogo]
    E --> F{Elegir acción}
    F -- Explorar --> G[Buscar, filtrar o cambiar orden]
    G --> H[Mostrar resultados del catálogo]
    H --> I{¿Abrir película?}
    I -- Sí --> J[Mostrar detalle]
    J --> E
    I -- No --> E
    F -- Recomendar --> K[Elegir género y preferencias opcionales]
    K --> L{¿Entrada válida?}
    L -- No --> M[Indicar qué dato corregir]
    M --> K
    L -- Sí --> N[Filtrar por género y preferencias activas]
    N --> O[Calcular puntuación y razones]
    O --> P[Ordenar y limitar a la cantidad elegida]
    P --> Q{¿Hay resultados?}
    Q -- No --> R[Informar que no hay coincidencias]
    R --> K
    Q -- Sí --> S[Mostrar recomendaciones y razones]
    S --> E
```

## Guía de exposición y demostración

### Preparación

1. Tener Docker Desktop en ejecución.
2. Desde la raíz del proyecto, iniciar la aplicación con `docker compose up --build --wait`.
3. Abrir `http://localhost:8080`.
4. Mantener la terminal visible para señalar que la interfaz, API y base de datos arrancaron.

Si el puerto 8080 está ocupado, configurar `WEB_PORT=8081` en `.env` en la raíz y abrir `http://localhost:8081`. Para detener los servicios al finalizar, desde la raíz ejecutar `docker compose down`.

### Recorrido sugerido

1. **Inicio y catálogo:** señalar las películas y explicar que el catálogo viene de datos curados.
2. **Búsqueda y filtros:** buscar un título, filtrar por género y cambiar el orden por título, año o duración. Explicar que la interfaz consulta la API.
3. **Detalle:** seleccionar una película; se abre una ficha accesible que consulta el detalle por identificador. Relacionar la ventana modal con el endpoint de detalle.
4. **Recomendaciones:** seleccionar **Ciencia ficción**, el ánimo **Que sorprenda** y hasta 150 minutos. Cambiar **Cantidad de recomendaciones** a 3 y leer un motivo junto con el puntaje.
5. **Regla de decisión:** explicar que el género es requisito de elegibilidad, la duración máxima excluye títulos que no caben, y el estado de ánimo y afinidades modifican el puntaje. Señalar el desempate determinista.
6. **Filtros combinados:** activar **Solo cine LGBT+** y, en **Más filtros**, elegir **Familiar** y **Desde 2020**. En **Para ti**, seleccionar **Animación**. Mostrar una cinta elegible, como *Nimona* o *Un mundo extraño*, y su clasificación PG.
7. **Vista móvil:** recorrer Inicio, Para ti y Catálogo desde la barra inferior. Abrir y cerrar una ficha. En localhost o HTTPS, mostrar cómo se puede añadir a la pantalla de inicio desde un navegador compatible.
8. **Cierre:** explicar que la cobertura temática depende de las etiquetas disponibles y que el ánimo de los títulos de TMDB se estima con reglas sobre sus géneros.


### Comprobación reproducible

Con los servicios iniciados, desde la raíz del repositorio se puede ejecutar `node scripts/smoke.mjs`. El smoke test comprueba que la web responda, que la API y PostgreSQL estén saludables, que el catálogo y géneros se consulten, que una recomendación respete el género y la duración y traiga razones, que el detalle coincida con su identificador, y que se rechacen género e identificador inexistentes.

Para ejecutar las pruebas de la API, usar `npm ci` y `npm test` desde `backend/`. GitHub Actions también valida el catálogo y el recomendador en Docker, el recorrido móvil, el filtro LGBT+, los filtros combinados y la recuperación de conexión.

| Requisito | Comprobación | Evidencia |
|---|---|---|
| RF-01, RF-02, RF-03 | Consultar catálogo con búsqueda, filtro y orden. | `01-inicio.png`; `node scripts/smoke.mjs` valida la respuesta de catálogo. |
| RF-04 | Abrir detalle de una película del catálogo. | `01-inicio.png`; smoke test comprueba detalle e identificador. |
| RF-05 | Cargar lista de géneros. | `01-inicio.png`; smoke test valida géneros. |
| RF-06 | Pedir recomendación y comprobar género, duración, cantidad y razones. | `02-recomendaciones.png`; smoke test valida restricciones y motivos. |
| RF-07 | Consultar el estado de salud. | `node scripts/smoke.mjs`. |
| RF-08, RF-09 | Combinar filtro LGBT+, público y época. Probar la cantidad de resultados. | `04-lgbt.png` y pruebas de API y navegador. |
| RF-10 | Elegir Navidad desde el panel móvil y abrir los motivos de una recomendación de Corazón roto. | `06-filtros-movil.png` y pruebas de API y navegador. |
| RNF-02 | Reducir el viewport y comprobar que controles y contenido sigan legibles. | `03-movil.png`. |

### Conceptos de programación exigidos por la consigna

| Concepto | Ejemplo en Cinéfilo |
|---|---|
| Variables y tipos de datos | `Movie`, `RecommendationOptions`, cadenas, números, booleanos y arreglos en `backend/src/movie.model.ts`. |
| Condicionales | Validación de género, estado de ánimo y duración; coincidencia con las preferencias en `backend/src/recommendation.service.ts`. |
| Ciclos | Recorrido del catálogo inicial y de géneros afines para preparar el puntaje. |
| Funciones | `rankMovies` ordena y puntúa candidatas; los servicios consultan y validan los datos. |
| Listas o arreglos | Catálogo inicial, géneros, estados de ánimo, géneros de cada película y razones de cada recomendación. |
| Búsqueda / IA | Filtros de elegibilidad y clasificación heurística explicable por preferencia. |
| Interacción | La interfaz ofrece navegación entre explorar catálogo y recibir recomendaciones. |

### Explicación del código

- **Interfaz React:** `frontend/src/main.tsx` monta `frontend/src/App.tsx`; `frontend/src/api.ts` tipa y centraliza las llamadas HTTP, y `frontend/src/styles.css` define el diseño adaptable. La vista ofrece anclas **Descubre**, **Para ti** y **Catálogo**, chips de ánimo, filtros, búsqueda, orden y una ficha accesible de película. Si falla una solicitud, muestra error y opción de reintento, sin cambiar a datos de muestra.
- **API NestJS:** `backend/src/movies.controller.ts`, `genres.controller.ts`, `recommendations.controller.ts` y `health.controller.ts` publican las rutas. Sus servicios validan parámetros, consultan PostgreSQL y serializan resultados en JSON.
- **Persistencia:** `backend/src/database.service.ts` crea el esquema de PostgreSQL si hace falta e inserta/actualiza el catálogo inicial idempotentemente; `backend/src/catalog.ts` contiene las películas, los géneros y los estados de ánimo curados.
- **Recomendador:** `backend/src/recommendation.service.ts` exporta `rankMovies`. Filtra candidatas, puntúa afinidades y estados de ánimo, construye motivos, desempata y respeta la cantidad solicitada. `tmdb.service.ts` consulta y enriquece las candidatas externas.

## Trazabilidad con la rúbrica

| Criterio de evaluación | Puntos | Evidencia dentro del proyecto |
|---|---:|---|
| Funcionamiento del programa | 25 | Recorrido del catálogo, detalle y recomendación; capturas `01-inicio.png` y `02-recomendaciones.png`. |
| Estructuras de programación | 15 | Condiciones de validación, iteración y ordenamiento en el código del API y del recomendador. |
| Aplicación de conceptos de IA | 20 | Filtrado de candidatas y puntuación heurística explicable en **Algoritmo de recomendación**. |
| Diseño y requisitos del software | 15 | Requisitos RF/RNF, arquitectura por responsabilidades y diagrama de flujo en este documento. |
| Pruebas y evidencias | 10 | Pruebas del backend y capturas en `docs/evidencias/`. |
| Exposición y explicación del código | 15 | Guion de exposición y explicación de interfaz, API, persistencia y recomendador. |
| **Total** | **100** | |

## Conclusión

Cinéfilo transforma preferencias explícitas en una lista breve de películas con razones visibles. Integra reglas lógicas, búsqueda y datos de dos fuentes en una interfaz adaptable. La cobertura de los filtros depende de los metadatos disponibles y los estados de ánimo externos se estiman a partir de los géneros.

## Referencia de la consigna

Proyecto integrador: *Sistema inteligente de recomendación* (documento PDF de la actividad entregado para el proyecto). El PDF de referencia no se duplica en el repositorio.

## Capturas de evidencia

El [índice de evidencias](evidencias/README.md) reúne las capturas obtenidas al probar la aplicación con Docker Compose en escritorio y móvil.
