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

PostgreSQL contiene 24 películas curadas. Las fichas muestran carátulas servidas por [The Movie Database (TMDB)](https://www.themoviedb.org/). Las rutas se cotejaron por título y año con [Movies Dataset](https://huggingface.co/datasets/Pablinho/movies-dataset). Si una carátula falla, la app muestra una ilustración local por género y mantiene disponibles la búsqueda y las recomendaciones.

TMDB ofrece un [catálogo mucho más amplio](https://www.themoviedb.org/movie). Su [API Discover](https://developer.themoviedb.org/reference/discover-movie) permite consultar y filtrar ese catálogo con credenciales. El MVP enlaza las imágenes de sus 24 títulos y arranca sin clave de TMDB.
