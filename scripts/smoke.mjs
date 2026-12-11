import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:8080';

async function json(path, status = 200) {
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, status, path);
  return response.json();
}

const index = await fetch(base);
assert.equal(index.status, 200);
assert.match(await index.text(), /id=["']root["']/);
await json('/api/health');

const { movies } = await json('/api/movies');
assert.ok(movies.length >= 20);
const { genres } = await json('/api/genres');
assert.ok(genres.some(({ slug }) => slug === 'sci-fi'));

const { recommendations } = await json('/api/recommendations?genre=sci-fi&mood=mind-bending&maxDuration=150');
assert.ok(recommendations.length > 0 && recommendations.length <= 5);
for (const [index, { movie, score, reasons }] of recommendations.entries()) {
  assert.ok(movie.genres.includes('sci-fi'));
  assert.ok(movie.durationMinutes <= 150);
  assert.ok(reasons.length > 0);
  if (index > 0) assert.ok(score <= recommendations[index - 1].score);
}

const { movie } = recommendations[0];
const detail = await json(`/api/movies/${movie.id}`);
assert.equal(detail.id, movie.id);
await json('/api/recommendations?genre=no-existe', 400);
await json('/api/movies/no-existe', 404);

console.log(`Cinéfilo OK · ${movies.length} películas · ${genres.length} géneros · ${recommendations.length} recomendaciones con motivo`);
