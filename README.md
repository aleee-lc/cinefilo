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

## Experiencia móvil

La barra inferior flotante lleva a **Inicio**, **Para ti** y **Catálogo**, con espacio para el indicador de inicio del dispositivo. Los controles respetan la preferencia de movimiento reducido. En un navegador compatible puedes elegir **Instalar** o **Añadir a pantalla de inicio** para abrir Cinéfilo en su propia ventana.

La instalación web está disponible en `localhost` o al servir la aplicación mediante HTTPS. El catálogo y las recomendaciones requieren conexión con el servidor. Si el navegador ya preparó la app y pierde la conexión, Cinéfilo muestra una pantalla de reintento.

## Catálogo y carátulas

PostgreSQL conserva la colección curada y sus etiquetas. Con acceso a TMDB, el catálogo consulta [TMDB Search](https://developer.themoviedb.org/reference/search-movie) al buscar por título y [TMDB Discover](https://developer.themoviedb.org/reference/discover-movie) al explorar, con o sin filtros. Los resultados externos tienen paginación. Sus fichas enlazan a IMDb cuando TMDB incluye el identificador. El recomendador también consulta Discover y verifica la duración cuando se establece un límite. El estado de ánimo de las películas externas se estima por sus géneros.

**Solo cine LGBT+**, **Público** y **Época** se pueden combinar en el catálogo y en el recomendador. El filtro LGBT+ usa la curaduría local y palabras clave temáticas verificadas de TMDB. Público se basa en las clasificaciones de Estados Unidos. Familiar admite G y PG. Hasta adolescentes incluye PG-13. Clasificación alta corresponde a R y NC-17. Si se aplica un filtro de público, la película debe tener una clasificación conocida. En el recomendador, elige hasta 3, 5 o 10 resultados según cuántas opciones quieras revisar.

En **Más filtros**, elige **Navidad** o **Spooky Season** para explorar películas por tema. Spooky Season reúne Halloween, brujas, fantasmas y terror sobrenatural. En **Para ti**, el ánimo **Corazón roto** busca historias de desamor, ruptura o amor no correspondido. Puedes combinar estas opciones con el resto de los filtros. La ficha de cada recomendación muestra todos sus motivos.

Para activar el catálogo en línea, guarda el **API Read Access Token** de [la configuración de TMDB](https://www.themoviedb.org/settings/api) como `TMDB_READ_TOKEN=...` en el archivo `.env` de la raíz. Usa [la plantilla](.env.example) como referencia. Reinicia la app con `docker compose up --build --wait`. Compose entrega el token únicamente al backend y Git ignora el archivo `.env`.

Sin token o si TMDB falla, la búsqueda y las recomendaciones siguen disponibles con PostgreSQL. Las carátulas de [TMDB](https://www.themoviedb.org/) tienen ilustraciones de respaldo. Las rutas de carátulas de los 24 títulos iniciales se cotejaron por título y año con [Movies Dataset](https://huggingface.co/datasets/Pablinho/movies-dataset).
