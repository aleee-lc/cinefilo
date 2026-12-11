import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseService } from './database.service';
import { MoviesService } from './movies.service';
import { RecommendationService } from './recommendation.service';
import { TmdbService } from './tmdb.service';

const remoteMovie = {
  id: 900001, title: 'Aventura de prueba', release_date: '2024-05-01',
  overview: 'Sinopsis de prueba.', genre_ids: [12, 878],
  poster_path: '/testPoster.jpg',
};

function makeTmdb(token?: string) {
  const original = process.env.TMDB_READ_TOKEN;
  if (token) process.env.TMDB_READ_TOKEN = token;
  else delete process.env.TMDB_READ_TOKEN;
  try {
    return new TmdbService();
  } finally {
    if (original === undefined) delete process.env.TMDB_READ_TOKEN;
    else process.env.TMDB_READ_TOKEN = original;
  }
}

const local = {
  id: 'pelicula-local', title: 'Película local', year: 2022, director: 'Directora',
  overview: '', duration_minutes: 88, genres: ['adventure', 'action'],
  moods: ['adventurous'], tags: [], art_key: 'pelicula-local',
};

function makeMovies(tmdb: TmdbService, rows = [local]) {
  const database = { query: async () => ({ rows }) } as unknown as DatabaseService;
  return new MoviesService(database, tmdb);
}

test('search merges local and remote titles, filters by genre and paginates TMDB results', async (t) => {
  const tmdb = makeTmdb('test-token');
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(url.origin, 'https://api.themoviedb.org');
    assert.equal(url.pathname, '/3/search/movie');
    assert.equal(url.searchParams.get('query'), 'aventura & cine');
    assert.equal(url.searchParams.get('include_adult'), 'false');
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-token');
    return Response.json({
      total_pages: 2,
      results: [remoteMovie, { ...remoteMovie, id: 603 }, { ...remoteMovie, id: 123, genre_ids: [35] }],
    });
  });
  const movies = makeMovies(tmdb, [{ ...local, id: 'the-matrix' }]);
  const options = { search: 'aventura & cine', genre: 'adventure' };
  const first = await movies.list(options, 1);
  assert.equal(first.tmdb, 'available');
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.movies.map((movie) => movie.id), ['tmdb-900001', 'the-matrix']);
  assert.equal(first.movies[0].posterPath, '/testPoster.jpg');
  assert.equal(first.movies[0].durationMinutes, null);
  const second = await movies.list(options, 2);
  assert.equal(second.hasMore, false);
  assert.deepEqual(second.movies.map((movie) => movie.id), ['tmdb-900001', 'tmdb-603']);
});

test('includes an eligible TMDB recommendation and verifies actual runtime when restricted', async (t) => {
  const tmdb = makeTmdb('test-token');
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: URL) => {
    if (url.pathname === '/3/discover/movie') {
      assert.equal(url.searchParams.get('with_genres'), '12');
      assert.equal(url.searchParams.get('with_runtime.lte'), '100');
      return Response.json({ results: [remoteMovie, { ...remoteMovie, id: 900002 }] });
    }
    assert.equal(url.searchParams.get('append_to_response'), 'credits,keywords,release_dates,external_ids');
    const id = Number(url.pathname.split('/').at(-1));
    return Response.json({
      ...remoteMovie, id, runtime: id === 900001 ? 92 : 130,
      credits: { crew: [{ job: 'Director', name: 'Dirección de prueba' }] },
    });
  });
  const movies = makeMovies(tmdb, Array.from({ length: 5 }, (_, index) => ({
    ...local, id: `local-${index}`, genres: ['adventure', 'fantasy'], year: 2026,
  })));
  const service = new RecommendationService(movies, tmdb);
  const result = await service.recommend({ genre: 'adventure', maxDuration: 100, mood: 'adventurous' });
  assert.equal(result.recommendations.length, 5);
  assert.equal(result.tmdb, 'available');
  const remote = result.recommendations.find(({ movie }) => movie.source === 'tmdb');
  assert.equal(remote?.movie.id, 'tmdb-900001');
  assert.equal(remote.movie.durationMinutes, 92);
  assert.ok(remote.reasons.some((reason) => reason.includes('podría encajar')));
  const detail = await movies.findById('tmdb-900001');
  assert.equal(detail.director, 'Dirección de prueba');
  assert.equal(fetchMock.mock.callCount(), 3);
});

test('browses TMDB without requiring a query or genre and keeps the local collection', async (t) => {
  const tmdb = makeTmdb('test-token');
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.pathname, '/3/discover/movie');
    assert.equal(url.searchParams.has('with_genres'), false);
    return Response.json({ total_pages: 4, results: [remoteMovie, { ...remoteMovie, id: 603 }] });
  });
  const result = await makeMovies(tmdb).list({}, 1);
  assert.ok(result.hasMore);
  assert.deepEqual(result.movies.map(({ id }) => id), ['tmdb-900001', local.id]);
});

test('TMDB admits only verified LGBT+ titles with an eligible US certification and release period', async (t) => {
  const tmdb = makeTmdb('test-token');
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    if (url.pathname === '/3/discover/movie' || url.pathname === '/3/search/movie') {
      if (url.pathname.endsWith('discover/movie')) {
        assert.ok(url.searchParams.get('with_keywords')?.split('|').includes('158718'));
        assert.equal(url.searchParams.get('certification_country'), 'US');
        assert.equal(url.searchParams.get('primary_release_date.gte'), '2020-01-01');
      }
      return Response.json({ total_pages: 1, results: [remoteMovie, { ...remoteMovie, id: 900002 }, { ...remoteMovie, id: 900003 }] });
    }
    const id = Number(url.pathname.split('/').at(-1));
    return Response.json({
      ...remoteMovie, id, runtime: 95,
      keywords: { keywords: id === 900002 ? [] : [{ id: 158718 }] },
      release_dates: { results: [
        { iso_3166_1: 'MX', release_dates: [{ type: 3, certification: 'A' }] },
        { iso_3166_1: 'US', release_dates: [{ type: 3, certification: id === 900003 ? 'R' : 'PG' }] },
      ] },
    });
  });
  const filters = { lgbt: true, audience: 'family', period: '2020plus' } as const;
  const result = await tmdb.search('Aventura', 'adventure', 1, filters);
  assert.deepEqual(result.movies.map(({ id }) => id), ['tmdb-900001']);
  assert.deepEqual(result.movies.map(({ lgbt, certification, certificationCountry }) => [lgbt, certification, certificationCountry]), [[true, 'PG', 'US']]);
  const discover = await tmdb.discover('adventure', 120, filters, 3);
  assert.deepEqual(discover.movies.map(({ id }) => id), ['tmdb-900001']);
});

test('keeps local results when TMDB is not configured or rate limits requests', async (t) => {
  const unconfigured = makeTmdb();
  assert.equal((await makeMovies(unconfigured).list({ search: 'cine' }, 1)).tmdb, 'disabled');

  const tmdb = makeTmdb('test-token');
  const fetchMock = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 429, headers: { 'retry-after': '4' } }));
  const movies = makeMovies(tmdb);
  const list = await movies.list({ search: 'cine' }, 1);
  assert.equal(list.tmdb, 'unavailable');
  assert.equal(list.movies[0].id, local.id);
  const recommendations = await new RecommendationService(movies, tmdb).recommend({ genre: 'adventure' });
  assert.equal(recommendations.tmdb, 'unavailable');
  assert.equal(recommendations.recommendations[0].movie.id, local.id);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('TMDB checks seasonal keywords and prioritizes actual breakup stories for heartbreak', async (t) => {
  const tmdb = makeTmdb('test-token');
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    if (url.pathname.endsWith('search/movie') || url.pathname.endsWith('discover/movie')) {
      if (url.pathname.endsWith('discover/movie')) {
        assert.match(url.searchParams.get('with_keywords') ?? '', /(?:^|\|)34265(?:\||$)/);
      }
      return Response.json({ total_pages: 1, results: [remoteMovie, { ...remoteMovie, id: 900002 }] });
    }
    const id = Number(url.pathname.split('/').at(-1));
    return Response.json({
      ...remoteMovie, id, genre_ids: [12, 10749],
      keywords: { keywords: id === remoteMovie.id ? [{ id: 207317 }, { id: 34265 }] : [] },
    });
  });
  const catalogue = await tmdb.search('cine', undefined, 1, { season: 'christmas' });
  assert.deepEqual(catalogue.movies.map(({ id, seasons }) => [id, seasons]), [['tmdb-900001', ['christmas']]]);
  const recommendations = await tmdb.discover('romance', undefined, {}, 5, 'heartbreak');
  assert.deepEqual(recommendations.movies.map(({ id }) => id), ['tmdb-900001']);
  assert.ok(recommendations.movies[0].moods.includes('heartbreak'));
});
