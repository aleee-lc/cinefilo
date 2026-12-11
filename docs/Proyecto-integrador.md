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

Cinéfilo organiza un catálogo curado y permite buscar, filtrar y ordenar películas. Además, propone hasta cinco títulos a partir de un género requerido y, opcionalmente, un estado de ánimo y una duración máxima. Cada propuesta muestra un puntaje heurístico y un motivo breve; la API también devuelve los factores de explicación disponibles para cada resultado.

## Objetivo del programa

Construir una aplicación web que permita explorar un catálogo de películas y generar recomendaciones deterministas según preferencias explícitas de género, estado de ánimo y duración máxima. El sistema debe explicar por qué ordenó cada resultado y ofrecer una interfaz usable tanto en pantallas de escritorio como móviles.

## Alcance

- Catálogo curado de 24 películas precargadas en PostgreSQL, con búsqueda paginada y candidatas adicionales de TMDB si se configura el token.
- Géneros disponibles: acción, aventura, animación, comedia, crimen, drama, fantasía, terror, romance, ciencia ficción y suspenso.
- Estados de ánimo disponibles: inspirador, acogedor, divertido, emotivo, tenso, desconcertante y aventurero.
- Servicio HTTP para catálogo, géneros, detalle, recomendaciones y estado de la conexión a datos.
- La recomendación es una heurística explicable basada en etiquetas y reglas; no entrena un modelo con datos de usuarios.

## Requisitos funcionales

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-01 | Consultar el catálogo de películas. | La aplicación recibe y muestra las películas disponibles. |
| RF-02 | Buscar por texto y filtrar por género. | El catálogo devuelve títulos que coinciden con los criterios suministrados. |
| RF-03 | Ordenar el catálogo por título, año o duración. | La respuesta sigue el orden seleccionado; el orden predeterminado es por título. |
| RF-04 | Consultar el detalle de una película. | Se obtiene una película por identificador, con sus metadatos. |
| RF-05 | Consultar los géneros disponibles. | Se muestran los géneros que admite el sistema. |
| RF-06 | Recomendar películas según género, estado de ánimo opcional y duración máxima opcional. | La respuesta contiene hasta cinco candidatas elegibles, con puntuación y razones. |
| RF-07 | Informar el estado de salud del servicio y la base de datos. | El endpoint de salud permite comprobar la conexión a PostgreSQL. |

## Requisitos no funcionales

| ID | Requisito | Criterio / decisión de diseño |
|---|---|---|
| RNF-01 | Usabilidad. | La persona debe poder explorar el catálogo y entender las recomendaciones y sus razones sin conocer el algoritmo. |
| RNF-02 | Adaptabilidad. | La interfaz debe mantener navegación y lectura cómodas en escritorio y móvil. |
| RNF-03 | Consistencia. | Las mismas preferencias y datos deben producir el mismo orden de recomendaciones. |
| RNF-04 | Mantenibilidad. | Interfaz, API, persistencia y reglas de recomendación tienen responsabilidades separadas. |
| RNF-05 | Despliegue reproducible. | Los servicios deben poder iniciarse localmente con Docker Compose y la base PostgreSQL configurada. |
| RNF-06 | Respuestas estructuradas. | La API entrega JSON; los errores usan un objeto con código y mensaje. |
| RNF-07 | Dependencia de datos controlada. | El catálogo y las reglas funcionan con datos locales. Las carátulas de TMDB tienen una ilustración local de respaldo. |

## Algoritmo de recomendación

El sistema usa una estrategia de búsqueda y puntuación basada en reglas (content-based). Primero descarta cualquier película que no incluya el género solicitado. Si se especifica duración máxima, descarta además las películas que la exceden. El límite es un filtro estricto, no un bono de puntuación.

Para cada candidata restante:

```text
puntuación = 50
             + 30 si coincide con el estado de ánimo solicitado
             + suma de afinidades entre el género elegido
               y los otros géneros de la película (pesos curados de 1 a 8)
```

Luego ordena por puntuación descendente, año descendente y título ascendente, y entrega como máximo cinco resultados. Si TMDB aporta candidatas elegibles, reserva al menos un lugar para una de ellas. El ánimo de esas películas se estima por sus géneros. La API adjunta razones de coincidencia y afinidad. El puntaje es una escala interna de ordenamiento.

## Contrato de la API

| Método y ruta | Uso | Respuesta principal |
|---|---|---|
| `GET /api/movies?genre=&search=&sort=&page=` | Consultar la colección local y, al buscar un título, paginar las coincidencias de TMDB. El orden se aplica a la página actual. | `{ "movies": [...], "hasMore": true, "tmdb": "available" }` |
| `GET /api/movies/:id` | Consultar una película por identificador. | Objeto de película. |
| `GET /api/genres` | Consultar las opciones de género. | `{ "genres": [{ "slug": "...", "name": "..." }] }` |
| `GET /api/recommendations?genre=&mood=&maxDuration=` | Obtener hasta cinco recomendaciones; género requerido, las otras preferencias opcionales. | Preferencias y arreglo `recommendations` con película, puntuación y razones. |
| `GET /api/health` | Comprobar servicio y conexión a datos. | Estado de salud. |

Los errores siguen la forma `{ "error": { "code": "...", "message": "..." } }`. Los parámetros inválidos de recomendación se rechazan; un identificador de película inexistente responde con error.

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
    L -- Sí --> N[Filtrar candidatas por género y duración]
    N --> O[Calcular puntuación y razones]
    O --> P[Ordenar y limitar a cinco]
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
4. **Recomendaciones:** elegir primero un género (por ejemplo, `sci-fi`), ya que es obligatorio; después, elegir el ánimo **Que sorprenda** y fijar el máximo en 120 minutos. La selección se actualiza automáticamente. Mostrar el top cinco y leer un motivo junto con el puntaje.
5. **Regla de decisión:** explicar que el género es requisito de elegibilidad, la duración máxima excluye títulos que no caben, y el estado de ánimo y afinidades modifican el puntaje. Señalar el desempate determinista.
6. **Vista móvil:** reducir el viewport, abrir el menú compacto y mostrar que las tarjetas se redistribuyen y el detalle apila imagen e información; guardar la captura de evidencia móvil.
7. **Cierre:** mencionar las limitaciones: catálogo acotado y reglas curadas; no hay personalización mediante historial ni modelo entrenado.


### Comprobación reproducible

Con los servicios iniciados, desde la raíz del repositorio se puede ejecutar `node scripts/smoke.mjs`. El smoke test comprueba que la web responda, que la API y PostgreSQL estén saludables, que el catálogo y géneros se consulten, que una recomendación respete el género y la duración y traiga razones, que el detalle coincida con su identificador, y que se rechacen género e identificador inexistentes.

Para ejecutar las pruebas unitarias de la API: desde `backend/`, ejecutar `npm ci` y después `npm test`. La corrida disponible compila el servicio y pasa las tres pruebas unitarias del algoritmo. Estas comprobaciones automatizadas complementan el recorrido visual; no reemplazan revisar el diseño móvil.

| Requisito | Comprobación | Evidencia |
|---|---|---|
| RF-01, RF-02, RF-03 | Consultar catálogo con búsqueda, filtro y orden. | `01-inicio.png`; `node scripts/smoke.mjs` valida la respuesta de catálogo. |
| RF-04 | Abrir detalle de una película del catálogo. | `01-inicio.png`; smoke test comprueba detalle e identificador. |
| RF-05 | Cargar lista de géneros. | `01-inicio.png`; smoke test valida géneros. |
| RF-06 | Pedir recomendación y comprobar género, duración, máximo de cinco y razones. | `02-recomendaciones.png`; smoke test valida restricciones y motivos. |
| RF-07 | Consultar el estado de salud. | `node scripts/smoke.mjs`. |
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
- **Recomendador:** `backend/src/recommendation.service.ts` exporta `rankMovies`, que conserva las candidatas por género y duración, puntúa afinidades y estados de ánimo, construye razones, aplica desempates estables y retorna hasta cinco películas.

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

Cinéfilo convierte preferencias sencillas —género, estado de ánimo y tiempo disponible— en una lista ordenada de películas acompañada de razones visibles. El proyecto conecta reglas lógicas y búsqueda con decisiones de diseño de software: requisitos, API, persistencia, validación y una interfaz adaptable. La heurística es deliberadamente transparente y reproducible; su principal límite es que depende de un catálogo pequeño y de afinidades asignadas manualmente. Como ampliación, se podría aumentar el catálogo y evaluar las reglas con preferencias reales antes de considerar técnicas más complejas.

## Referencia de la consigna

Proyecto integrador: *Sistema inteligente de recomendación* (documento PDF de la actividad entregado para el proyecto). El PDF de referencia no se duplica en el repositorio.

## Capturas de evidencia

El [índice de evidencias](evidencias/README.md) reúne las capturas obtenidas al probar la aplicación con Docker Compose en escritorio y móvil.
