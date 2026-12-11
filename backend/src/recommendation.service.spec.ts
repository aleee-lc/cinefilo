import assert from 'node:assert/strict';
import test from 'node:test';
import { rankMovies } from './recommendation.service';
import { Movie } from './movie.model';

const sampleMovies: Movie[] = [
  movie('short-new-comedy', 'Short New Comedy', 2020, 90, ['comedy', 'romance'], ['funny']),
  movie('longer-action-comedy', 'Longer Action Comedy', 2019, 130, ['comedy', 'adventure'], ['uplifting']),
  movie('short-old-thriller', 'Short Old Thriller', 2010, 85, ['comedy', 'crime', 'thriller'], ['tense']),
  movie('wrong-genre', 'Wrong Genre', 2025, 70, ['drama'], ['funny']),
];

test('requires the selected genre and applies mood and companion-genre weights', () => {
  const results = rankMovies(sampleMovies, { genre: 'comedy', mood: 'funny' });
  assert.equal(results.length, 3);
  assert.equal(results[0].movie.id, 'short-new-comedy');
  assert.equal(results[0].score, 86);
  assert.ok(results[0].reasons.some((reason) => reason.includes('divertido')));
  assert.equal(results[1].movie.id, 'longer-action-comedy');
  assert.equal(results[1].score, 53);
});

test('maxDuration is an eligibility filter and does not add score', () => {
  const withoutDuration = rankMovies(sampleMovies, { genre: 'comedy' });
  const withDuration = rankMovies(sampleMovies, { genre: 'comedy', maxDuration: 90 });
  assert.equal(withDuration.length, 2);
  assert.ok(withDuration.every(({ movie }) => movie.durationMinutes !== null && movie.durationMinutes <= 90));
  assert.equal(withDuration[0].score, withoutDuration[0].score);
  assert.ok(withDuration[0].reasons.some((reason) => reason.includes('90 minutos')));
});

test('tie breaks by newer year and then title, with a default top-five limit', () => {
  const movies = Array.from({ length: 7 }, (_, index) =>
    movie(`movie-${index}`, `Movie ${index}`, 2020, 90, ['drama'], []),
  );
  const results = rankMovies(movies, { genre: 'drama' });
  assert.equal(results.length, 5);
  assert.deepEqual(results.map((item) => item.movie.title), [
    'Movie 0', 'Movie 1', 'Movie 2', 'Movie 3', 'Movie 4',
  ]);
});

test('season and heartbreak are independent criteria and explain matches', () => {
  const christmas = { ...sampleMovies[0], seasons: ['christmas'] as const, moods: ['heartbreak'] };
  const films: Movie[] = [
    { ...christmas, seasons: [...christmas.seasons] },
    { ...sampleMovies[1], seasons: ['christmas'] },
    { ...sampleMovies[2], seasons: ['halloween'], moods: ['heartbreak'] },
  ];
  const result = rankMovies(films, { genre: 'comedy', season: 'christmas', mood: 'heartbreak' });
  assert.deepEqual(result.map(({ movie }) => movie.id), [christmas.id]);
  assert.match(result[0].reasons[0], /Navidad/);
  assert.match(result[0].reasons[1], /desamor/);
});

function movie(
  id: string,
  title: string,
  year: number,
  durationMinutes: number,
  genres: string[],
  moods: string[],
): Movie {
  return {
    id,
    title,
    year,
    director: 'Director',
    overview: 'A sample overview.',
    durationMinutes,
    genres,
    moods,
    tags: [],
    artKey: id,
  };
}
