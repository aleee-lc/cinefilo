import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Movie, MovieFilters, Season, TmdbStatus, USCertification } from './movie.model';
import { AUDIENCE_CERTIFICATIONS, matchesMovieFilters, periodDateBounds, SEASONS, US_CERTIFICATIONS } from './movie-filters';

// Explicit representation keywords verified against TMDB.
const LGBT_KEYWORDS = new Set([158718, 163037, 250606, 258533, 265587, 9833, 208798, 194530, 252909, 281282, 3183]);
const QUEER_HORROR_KEYWORD = 265587;
// Christmas / Christmas Eve; Halloween, witches, ghosts and supernatural horror.
const SEASON_KEYWORDS: Record<Season, number[]> = {
  christmas: [207317, 260365],
  halloween: [3335, 232795, 9694, 616, 177901, 162846, 41411, 256183],
};
// Heartbreak, breakup, unrequited love and divorce.
const HEARTBREAK_KEYWORDS = [34265, 14602, 353598, 10048, 15160];

const GENRE_IDS = {
  action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80, drama: 18,
  fantasy: 14, horror: 27, romance: 10749, 'sci-fi': 878, thriller: 53,
};
const GENRE_SLUGS = new Map(Object.entries(GENRE_IDS).map(([slug, id]) => [id, slug]));
const MOOD_GENRES: Record<string, string[]> = {
  uplifting: ['comedy', 'animation'], cozy: ['romance', 'animation'],
  funny: ['comedy'], emotional: ['drama', 'romance'],
  tense: ['thriller', 'horror', 'crime'], 'mind-bending': ['sci-fi', 'thriller'],
  adventurous: ['adventure', 'action', 'fantasy'],
};
const LOCAL_IDS = new Map<string, string>([
  ['tmdb-155', 'the-dark-knight'], ['tmdb-76341', 'mad-max-fury-road'],
  ['tmdb-353081', 'mission-impossible-fallout'], ['tmdb-324857', 'spider-man-into-the-spider-verse'],
  ['tmdb-862', 'toy-story'], ['tmdb-129', 'spirited-away'], ['tmdb-137', 'groundhog-day'],
  ['tmdb-120467', 'the-grand-budapest-hotel'], ['tmdb-238', 'the-godfather'],
  ['tmdb-546554', 'knives-out'], ['tmdb-278', 'the-shawshank-redemption'],
  ['tmdb-4348', 'pride-and-prejudice'], ['tmdb-331482', 'little-women'], ['tmdb-313369', 'la-la-land'],
  ['tmdb-120', 'the-lord-of-the-rings-the-fellowship-of-the-ring'], ['tmdb-2493', 'the-princess-bride'],
  ['tmdb-1417', 'pans-labyrinth'], ['tmdb-419430', 'get-out'], ['tmdb-447332', 'a-quiet-place'],
  ['tmdb-694', 'the-shining'], ['tmdb-329865', 'arrival'], ['tmdb-603', 'the-matrix'],
  ['tmdb-157336', 'interstellar'], ['tmdb-329', 'jurassic-park'],
  ['tmdb-234200', 'pride'], ['tmdb-258480', 'carol'], ['tmdb-376867', 'moonlight'],
  ['tmdb-290098', 'the-handmaiden'], ['tmdb-308084', 'tangerine'], ['tmdb-597219', 'the-half-of-it'],
  ['tmdb-517987', 'rafiki'], ['tmdb-237791', 'the-way-he-looks'],
  ['tmdb-961323', 'nimona'], ['tmdb-877269', 'strange-world'],
  ['tmdb-771', 'home-alone'], ['tmdb-9479', 'nightmare-before-christmas'],
  ['tmdb-948', 'halloween-1978'], ['tmdb-520172', 'happiest-season'],
  ['tmdb-38', 'eternal-sunshine'], ['tmdb-19913', '500-days-of-summer'], ['tmdb-492188', 'marriage-story'],
]);

export function equivalentLocalId(id: string): string {
  return LOCAL_IDS.get(id) ?? id;
}

interface TmdbMovie {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  poster_path?: string | null;
  adult?: boolean;
  genre_ids?: number[];
  genres?: { id: number }[];
  runtime?: number | null;
  credits?: { crew?: { job: string; name: string }[] };
  external_ids?: { imdb_id?: string | null };
  keywords?: { keywords?: { id: number }[] };
  release_dates?: { results?: { iso_3166_1: string; release_dates: { type: number; certification: string }[] }[] };
}

interface TmdbPage {
  results: TmdbMovie[];
  total_pages: number;
}

class TmdbHttpError extends Error {
  constructor(readonly status: number) {
    super(`TMDB respondió con estado ${status}`);
  }
}

@Injectable()
export class TmdbService {
  private readonly logger = new Logger(TmdbService.name);
  private readonly token = process.env.TMDB_READ_TOKEN?.trim();
  private readonly cache = new Map<string, { expiresAt: number; response: Promise<unknown> }>();
  private retryAfter = 0;

  async search(query: string, genre: string | undefined, page: number, filters: MovieFilters = {}) {
    const empty = { movies: [] as Movie[], hasMore: false };
    if (!this.token) return { ...empty, tmdb: 'disabled' as const };

    try {
      const response = query
        ? await this.request<TmdbPage>('search/movie', { query, page: String(page), include_adult: 'false' })
        : await this.request<TmdbPage>('discover/movie', { ...this.discoveryParams(genre, filters), page: String(page) });
      const candidates = response.results.filter(isPublicMovie).filter((candidate) => {
        const movie = toMovie(candidate);
        return (!genre || movie.genres.includes(genre)) && matchesMovieFilters(movie, { period: filters.period }) &&
          (query || !LOCAL_IDS.has(movie.id));
      });
      const { movies, tmdb } = filters.lgbt || filters.audience || filters.season
        ? await this.enrich(candidates)
        : { movies: candidates.map(toMovie), tmdb: 'available' as const };
      return {
        movies: movies.filter((movie) => matchesMovieFilters(movie, filters)),
        hasMore: page < Math.min(response.total_pages, 500),
        tmdb,
      };
    } catch {
      return { ...empty, tmdb: 'unavailable' as const };
    }
  }

  async discover(
    genre: string, maxDuration?: number, filters: MovieFilters = {}, limit = 5, mood?: string,
  ): Promise<{ movies: Movie[]; tmdb: TmdbStatus }> {
    const genreId = GENRE_IDS[genre as keyof typeof GENRE_IDS];
    if (!this.token) return { movies: [], tmdb: 'disabled' };
    if (!genreId) return { movies: [], tmdb: 'available' };

    try {
      const heartbreak = mood === 'heartbreak';
      const params = this.discoveryParams(genre, filters, heartbreak);
      if (maxDuration !== undefined) params['with_runtime.lte'] = String(maxDuration);
      const { results } = await this.request<TmdbPage>('discover/movie', params);
      const candidateLimit = filters.season && (filters.lgbt || heartbreak) ? 20 : Math.min(20, limit + 5);
      const candidates = results.filter((movie) =>
        isPublicMovie(movie) && !LOCAL_IDS.has(`tmdb-${movie.id}`)).slice(0, candidateLimit);
      const { movies, tmdb } = maxDuration !== undefined || filters.lgbt || filters.audience || filters.season || heartbreak
        ? await this.enrich(candidates)
        : { movies: candidates.map(toMovie), tmdb: 'available' as const };
      return {
        movies: movies.filter((movie) => matchesMovieFilters(movie, filters) && (!heartbreak || movie.moods.includes('heartbreak'))),
        tmdb,
      };
    } catch {
      return { movies: [], tmdb: 'unavailable' };
    }
  }

  private discoveryParams(genre: string | undefined, filters: MovieFilters, heartbreak = false): Record<string, string> {
    const bounds = periodDateBounds(filters.period);
    const today = new Date().toISOString().slice(0, 10);
    const params: Record<string, string> = {
      include_adult: 'false',
      include_video: 'false',
      sort_by: 'popularity.desc',
      'primary_release_date.lte': bounds.lte && bounds.lte < today ? bounds.lte : today,
    };
    if (genre) params.with_genres = String(GENRE_IDS[genre as keyof typeof GENRE_IDS]);
    if (bounds.gte) params['primary_release_date.gte'] = bounds.gte;
    // For two themes, request the intersection of their broadest keywords.
    // Search by title still checks the complete sets after enrichment.
    const keywords = filters.season ? SEASON_KEYWORDS[filters.season]
      : heartbreak ? HEARTBREAK_KEYWORDS : filters.lgbt ? [...LGBT_KEYWORDS] : [];
    if (keywords.length > 0) params.with_keywords = keywords.join('|');
    if (filters.season && filters.lgbt) params.with_keywords = `${SEASON_KEYWORDS[filters.season][0]},158718`;
    if (filters.audience) {
      params.certification_country = 'US';
      params.certification = AUDIENCE_CERTIFICATIONS[filters.audience].join('|');
    }
    return params;
  }

  async findById(id: number): Promise<Movie> {
    if (!this.token) throw new ServiceUnavailableException('El catálogo de TMDB no está configurado.');
    try {
      return await this.getDetails(id);
    } catch (error) {
      if (error instanceof NotFoundException || (error instanceof TmdbHttpError && error.status === 404)) {
        throw new NotFoundException('TMDB no encontró esa película.');
      }
      throw new ServiceUnavailableException('TMDB no pudo cargar la ficha en este momento.');
    }
  }

  private async getDetails(id: number): Promise<Movie> {
    const movie = await this.request<TmdbMovie>(`movie/${id}`, { append_to_response: 'credits,keywords,release_dates,external_ids' });
    if (!isPublicMovie(movie)) throw new NotFoundException();
    return toMovie(movie);
  }

  private async enrich(candidates: TmdbMovie[]): Promise<{ movies: Movie[]; tmdb: TmdbStatus }> {
    const movies: Movie[] = [];
    let tmdb: TmdbStatus = 'available';
    for (let offset = 0; offset < candidates.length; offset += 5) {
      const batch = await Promise.allSettled(candidates.slice(offset, offset + 5).map(({ id }) => this.getDetails(id)));
      for (const result of batch) {
        if (result.status === 'fulfilled') movies.push(result.value);
        else tmdb = 'unavailable';
      }
      if (Date.now() < this.retryAfter || batch.every((result) => result.status === 'rejected')) break;
    }
    return { movies, tmdb };
  }

  private request<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    url.search = new URLSearchParams({ language: 'es-MX', ...params }).toString();
    const key = url.toString();
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) return cached.response as Promise<T>;
    if (now < this.retryAfter) return Promise.reject(new TmdbHttpError(429));

    this.cache.delete(key);
    if (this.cache.size >= 256) this.cache.delete(this.cache.keys().next().value!);
    const response = this.fetchJson<T>(url).catch((error: unknown) => {
      if (this.cache.get(key)?.response === response) this.cache.delete(key);
      throw error;
    });
    this.cache.set(key, { expiresAt: now + 10 * 60_000, response });
    return response;
  }

  private async fetchJson<T>(url: URL): Promise<T> {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
      redirect: 'error',
    });
    if (!response.ok) {
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after')) || 30;
        this.retryAfter = Date.now() + Math.max(1, Math.min(seconds, 300)) * 1000;
      }
      if (response.status !== 404) this.logger.warn(`TMDB respondió con estado ${response.status}`);
      throw new TmdbHttpError(response.status);
    }
    return await response.json() as T;
  }
}

function isPublicMovie(movie: TmdbMovie): boolean {
  return Number.isSafeInteger(movie.id) && movie.id > 0 && !movie.adult
    && Boolean(movie.title || movie.original_title);
}

function toMovie(movie: TmdbMovie): Movie {
  const genreIds = movie.genre_ids ?? movie.genres?.map((genre) => genre.id) ?? [];
  const genres = [...new Set(genreIds.flatMap((id) => GENRE_SLUGS.get(id) ?? []))];
  const moods = Object.keys(MOOD_GENRES).filter((mood) => MOOD_GENRES[mood].some((genre) => genres.includes(genre)));
  const keywords = new Set(movie.keywords?.keywords?.map(({ id }) => id));
  const seasons = SEASONS.filter((season) => SEASON_KEYWORDS[season].some((id) => keywords.has(id)));
  if (HEARTBREAK_KEYWORDS.some((id) => keywords.has(id))) moods.push('heartbreak');
  const id = `tmdb-${movie.id}`;
  const year = Number(movie.release_date?.slice(0, 4));
  const lgbt = movie.keywords?.keywords?.some(({ id }) => LGBT_KEYWORDS.has(id));
  const tags = movie.keywords?.keywords?.some(({ id }) => id === QUEER_HORROR_KEYWORD) ? ['Terror queer'] : [];
  const imdbId = movie.external_ids?.imdb_id;
  const certification = usCertification(movie);
  return {
    id, artKey: id, source: 'tmdb',
    title: movie.title || movie.original_title || '',
    overview: movie.overview || '',
    director: movie.credits?.crew?.find((person) => person.job === 'Director')?.name ?? '',
    year: Number.isInteger(year) && year > 0 ? year : null,
    durationMinutes: typeof movie.runtime === 'number' && movie.runtime > 0 ? movie.runtime : null,
    ...(movie.poster_path && /^\/[\w-]+\.(?:jpg|png|webp)$/i.test(movie.poster_path)
      ? { posterPath: movie.poster_path } : {}),
    ...(lgbt ? { lgbt: true } : {}),
    ...(certification ? { certification, certificationCountry: 'US' } : {}),
    ...(imdbId && /^tt\d+$/.test(imdbId) ? { imdbId } : {}),
    ...(seasons.length > 0 ? { seasons } : {}),
    genres, moods, tags,
  };
}

function usCertification(movie: TmdbMovie): USCertification | undefined {
  const releaseDates = movie.release_dates?.results?.find(({ iso_3166_1 }) => iso_3166_1 === 'US')?.release_dates ?? [];
  const ratings = releaseDates.filter(({ certification }) => US_CERTIFICATIONS.includes(certification as USCertification));
  const theatrical = ratings.filter(({ type }) => type === 3);
  const eligible = theatrical.length ? theatrical : ratings;
  return [...US_CERTIFICATIONS].reverse().find((rating) => eligible.some(({ certification }) => certification === rating));
}
