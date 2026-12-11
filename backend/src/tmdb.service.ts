import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Movie, TmdbStatus } from './movie.model';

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

  async search(query: string, genre: string | undefined, page: number) {
    const empty = { movies: [] as Movie[], hasMore: false };
    if (!this.token) return { ...empty, tmdb: 'disabled' as const };
    if (!query) return { ...empty, tmdb: 'available' as const };

    try {
      const response = await this.request<TmdbPage>('search/movie', {
        query, page: String(page), include_adult: 'false',
      });
      const movies = response.results.filter(isPublicMovie).map(toMovie)
        .filter((movie) => !genre || movie.genres.includes(genre));
      return { movies, hasMore: page < Math.min(response.total_pages, 500), tmdb: 'available' as const };
    } catch {
      return { ...empty, tmdb: 'unavailable' as const };
    }
  }

  async discover(genre: string, maxDuration?: number): Promise<{ movies: Movie[]; tmdb: TmdbStatus }> {
    const genreId = GENRE_IDS[genre as keyof typeof GENRE_IDS];
    if (!this.token) return { movies: [], tmdb: 'disabled' };
    if (!genreId) return { movies: [], tmdb: 'available' };

    try {
      const params: Record<string, string> = {
        with_genres: String(genreId),
        include_adult: 'false',
        include_video: 'false',
        sort_by: 'popularity.desc',
      };
      if (maxDuration !== undefined) params['with_runtime.lte'] = String(maxDuration);
      const { results } = await this.request<TmdbPage>('discover/movie', params);
      const candidates = results.filter((movie) => isPublicMovie(movie) && !LOCAL_IDS.has(`tmdb-${movie.id}`)).slice(0, 8);
      if (maxDuration === undefined) {
        return { movies: candidates.map(toMovie), tmdb: 'available' };
      }
      // Discover has a runtime filter, but its results omit the actual duration.
      const details = await Promise.allSettled(candidates.map((movie) => this.getDetails(movie.id)));
      const movies = details.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
      return { movies, tmdb: details.some((result) => result.status === 'rejected') ? 'unavailable' : 'available' };
    } catch {
      return { movies: [], tmdb: 'unavailable' };
    }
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
    const movie = await this.request<TmdbMovie>(`movie/${id}`, { append_to_response: 'credits' });
    if (!isPublicMovie(movie)) throw new NotFoundException();
    return toMovie(movie);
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
  const id = `tmdb-${movie.id}`;
  const year = Number(movie.release_date?.slice(0, 4));
  return {
    id, artKey: id, source: 'tmdb',
    title: movie.title || movie.original_title || '',
    overview: movie.overview || '',
    director: movie.credits?.crew?.find((person) => person.job === 'Director')?.name ?? '',
    year: Number.isInteger(year) && year > 0 ? year : null,
    durationMinutes: typeof movie.runtime === 'number' && movie.runtime > 0 ? movie.runtime : null,
    ...(movie.poster_path && /^\/[\w-]+\.(?:jpg|png|webp)$/i.test(movie.poster_path)
      ? { posterPath: movie.poster_path } : {}),
    genres, moods, tags: [],
  };
}
