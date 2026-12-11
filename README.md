# Cinéfilo

Recomendador de películas en español. Selecciona un género, añade un estado de ánimo o un límite de tiempo si quieres y consulta el motivo de cada sugerencia. También puedes buscar títulos y abrir sus fichas en el catálogo.

## Ejecutar con Docker

Con Docker Desktop iniciado y desde la raíz del repositorio, ejecuta:

```sh
docker compose up --build --wait
```

Abre [Cinéfilo en el puerto 8080](http://localhost:8080). Si ese puerto está ocupado, usa `WEB_PORT=8081` en un archivo `.env` en la raíz o configura esa variable en tu terminal antes de levantar Compose.

```sh
docker compose ps
docker compose down
```

Compose inicia PostgreSQL, la API NestJS y el frontend React servido por Nginx. La API prepara el esquema y los datos iniciales del catálogo al iniciar. PostgreSQL conserva los datos en el volumen `cinefilo_data`. La configuración incluida usa credenciales de desarrollo y publica únicamente la web en la interfaz local.

## Verificar

Con Node.js 22 y los contenedores en ejecución, la prueba de integración verifica la página, la salud de PostgreSQL, el catálogo y las recomendaciones filtradas a través de Nginx.

```sh
node scripts/smoke.mjs
```

Para probar las reglas de recomendación de forma aislada, ejecuta `npm ci` y `npm test` desde `backend/`. GitHub Actions ejecuta ambas verificaciones tras cada cambio.

## Entrega académica

El [informe del proyecto](docs/Proyecto-integrador.md) incluye portada editable, planteamiento, requisitos, diagrama de flujo, evidencias y guía de exposición.

## Catálogo y carátulas

PostgreSQL conserva las 24 películas curadas y sus etiquetas. Con acceso a TMDB, la búsqueda por título combina los resultados locales con [TMDB Search](https://developer.themoviedb.org/reference/search-movie), con paginación. Las recomendaciones añaden candidatas de [TMDB Discover](https://developer.themoviedb.org/reference/discover-movie) y validan su duración cuando se establece un límite. El estado de ánimo de las películas externas se estima por sus géneros.

Para activar el catálogo en línea, guarda el **API Read Access Token** de [la configuración de TMDB](https://www.themoviedb.org/settings/api) como `TMDB_READ_TOKEN=...` en el archivo `.env` de la raíz. Usa [la plantilla](.env.example) como referencia. Reinicia la app con `docker compose up --build --wait`. Compose entrega el token únicamente al backend y Git ignora el archivo `.env`.

Sin token o si TMDB falla, la búsqueda y las recomendaciones siguen disponibles con PostgreSQL. Las carátulas de [TMDB](https://www.themoviedb.org/) tienen ilustraciones de respaldo. Para los 24 títulos locales, las rutas de carátulas se cotejaron por título y año con [Movies Dataset](https://huggingface.co/datasets/Pablinho/movies-dataset).
