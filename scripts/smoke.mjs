import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';

async function json(path, status = 200) {
  const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20_000) });
  assert.equal(response.status, status, path);
  return response.json();
}

const index = await fetch(base);
assert.equal(index.status, 200);
assert.match(await index.text(), /id=["']root["']/);
await json('/api/health');
const manifest = await json('/manifest.webmanifest');
assert.equal(manifest.display, 'standalone');
assert.ok(manifest.icons.some(({ sizes }) => sizes === '512x512'));

const { movies } = await json('/api/movies');
assert.ok(movies.length >= 20);
assert.ok(movies.some((movie) => movie.lgbt !== true), 'Colección general con temáticas variadas');
const { genres } = await json('/api/genres');
assert.ok(genres.some(({ slug }) => slug === 'sci-fi'));

const { recommendations } = await json('/api/recommendations?genre=sci-fi&mood=mind-bending&maxDuration=150');
assert.ok(recommendations.length > 0 && recommendations.length <= 5);
for (const [index, { movie, score, reasons }] of recommendations.entries()) {
  assert.ok(movie.genres.includes('sci-fi'));
  assert.ok(movie.durationMinutes > 0 && movie.durationMinutes <= 150);
  assert.ok(reasons.length > 0);
  if (index > 0) assert.ok(score <= recommendations[index - 1].score);
}

const { movie } = recommendations[0];
const detail = await json(`/api/movies/${movie.id}`);
assert.equal(detail.id, movie.id);
await json('/api/recommendations?genre=no-existe', 400);
await json('/api/movies/no-existe', 404);
await json('/api/movies?lgbt=quiz%C3%A1', 400);
await json('/api/recommendations?genre=drama&lgbt=quiz%C3%A1', 400);

const collection = await json('/api/movies?lgbt=true');
assert.ok(collection.movies.length >= 3, 'Colección LGBT+ disponible');
assert.ok(collection.movies.every((movie) => movie.lgbt === true));
const filtered = await json('/api/recommendations?genre=drama&maxDuration=150&lgbt=true');
assert.ok(filtered.recommendations.length > 0, 'Recomendaciones LGBT+ disponibles');
assert.ok(filtered.recommendations.every(({ movie, reasons }) =>
  movie.lgbt === true && movie.genres.includes('drama') &&
  movie.durationMinutes > 0 && movie.durationMinutes <= 150 && reasons.length > 0));
const sample = collection.movies[0];
const matching = await json(`/api/movies?lgbt=true&search=${encodeURIComponent(sample.title)}`);
assert.ok(matching.movies.some(({ id }) => id === sample.id));

const family = await json('/api/movies?genre=animation&audience=family&period=pre2000');
assert.ok(family.movies.some((movie) => movie.id === 'toy-story'));
assert.ok(family.movies.every(({ year, certification }) => year > 0 && year < 2000 && ['G', 'PG'].includes(certification)));
const familyLgbt = await json('/api/movies?lgbt=true&audience=family&period=2020plus');
assert.ok(familyLgbt.movies.length > 0);
assert.ok(familyLgbt.movies.every(({ lgbt, year, certification }) =>
  lgbt === true && year >= 2020 && ['G', 'PG'].includes(certification)));
const shortList = await json('/api/recommendations?genre=drama&limit=3');
assert.equal(shortList.recommendations.length, 3);
const extendedList = await json('/api/recommendations?genre=drama&limit=10');
assert.equal(extendedList.recommendations.length, 10);
const teenList = await json('/api/recommendations?genre=animation&audience=teen&period=2010s&limit=3');
assert.ok(teenList.recommendations.length > 0 && teenList.recommendations.length <= 3);
assert.ok(teenList.recommendations.every(({ movie }) =>
  movie.year >= 2010 && movie.year <= 2019 && ['G', 'PG', 'PG-13'].includes(movie.certification)));
await json('/api/movies?audience=otra', 400);
await json('/api/movies?period=otra', 400);
await json('/api/recommendations?genre=drama&limit=100', 400);
await json('/api/movies?season=verano', 400);
await json('/api/recommendations?genre=drama&season=verano', 400);

const christmas = await json('/api/movies?season=christmas&lgbt=true');
assert.ok(christmas.movies.some(({ id }) => id === 'happiest-season'));
assert.ok(christmas.movies.every(({ seasons, lgbt }) => lgbt === true && seasons.includes('christmas')));
const spooky = await json('/api/recommendations?genre=horror&season=halloween&maxDuration=100&limit=3');
assert.ok(spooky.recommendations.length > 0);
assert.ok(spooky.recommendations.every(({ movie }) => movie.seasons.includes('halloween') && movie.durationMinutes <= 100));
const heartbreak = await json('/api/recommendations?genre=romance&mood=heartbreak&limit=3');
assert.ok(heartbreak.recommendations.length > 0);
assert.ok(heartbreak.recommendations.every(({ movie, reasons }) =>
  movie.moods.includes('heartbreak') && reasons.some((reason) => reason.includes('desamor'))));

if (process.env.CINEFILO_LIVE_TMDB === '1') {
  assert.ok(movies.some(({ source }) => source === 'tmdb'), 'La primera página también descubre títulos de TMDB');
  const discovery = await json('/api/movies?genre=horror&lgbt=true');
  assert.equal(discovery.tmdb, 'available');
  assert.ok(discovery.movies.some(({ source }) => source === 'tmdb'), 'Explorar por género consulta TMDB');
  const horror = await json('/api/recommendations?genre=horror&lgbt=true');
  assert.equal(horror.tmdb, 'available');
  assert.ok(horror.recommendations.some(({ movie }) => movie.source === 'tmdb'));
  assert.ok(horror.recommendations.every(({ movie }) => movie.lgbt === true && movie.genres.includes('horror')));
  const matchingHorror = await json('/api/movies?genre=horror&lgbt=true&search=Leviticus');
  assert.ok(matchingHorror.movies.some(({ id }) => id === 'tmdb-1564614'));
  const leviticus = await json('/api/movies/tmdb-1564614');
  assert.equal(leviticus.imdbId, 'tt39143902');
  assert.equal(leviticus.certification, 'R');
  assert.ok(leviticus.posterPath);
  const holiday = await json('/api/movies?season=christmas');
  assert.ok(holiday.movies.some(({ source, seasons }) => source === 'tmdb' && seasons.includes('christmas')));
  assert.ok(christmas.movies.some(({ source }) => source === 'tmdb'), 'Navidad LGBT+ también descubre títulos externos');
  assert.ok(spooky.recommendations.some(({ movie }) => movie.source === 'tmdb'));
  console.log(`TMDB en vivo · ${discovery.movies.length} títulos de terror LGBT+ · ficha de Leviticus enlazada a IMDb`);
}

console.log(`Cinéfilo OK · ${movies.filter(({ source }) => source !== 'tmdb').length} películas locales · ${genres.length} géneros · filtros combinados y manifiesto instalable`);
