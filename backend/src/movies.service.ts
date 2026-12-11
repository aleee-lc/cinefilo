import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GENRES } from './catalog';
import { DatabaseService } from './database.service';
import { Genre, Movie } from './movie.model';
import { equivalentLocalId, TmdbService } from './tmdb.service';

interface MovieRow {
  id: string;
  title: string;
  year: number;
  director: string;
  overview: string;
  duration_minutes: number;
  genres: string[];
  moods: string[];
  tags: string[];
  art_key: string;
}

export interface MovieSearchOptions {
  genre?: string;
  search?: string;
  sort?: 'title' | 'year' | 'duration';
}

const ORDERING = {
  title: 'title ASC, year DESC',
  year: 'year DESC, title ASC',
  duration: 'duration_minutes ASC, title ASC',
};

@Injectable()
export class MoviesService {
  constructor(private readonly database: DatabaseService, private readonly tmdb: TmdbService) {}

  getGenres(): Genre[] {
    return GENRES;
  }

  async list(options: MovieSearchOptions, page: number) {
    const search = options.search?.trim() ?? '';
    if (search.length > 120) throw new BadRequestException('Escribe hasta 120 caracteres para buscar.');
    const genre = options.genre?.trim().toLowerCase() || undefined;
    const sort = options.sort ?? 'title';
    if (genre && !GENRES.some((item) => item.slug === genre)) {
      throw new BadRequestException('El género seleccionado no es válido.');
    }
    if (!Object.hasOwn(ORDERING, sort)) {
      throw new BadRequestException("El orden debe ser 'title', 'year' o 'duration'.");
    }
    const localPromise = page === 1 ? this.findAll({ genre, search, sort }) : Promise.resolve([]);
    const remotePromise = this.tmdb.search(search, genre, page);
    const [local, remote] = await Promise.all([localPromise, remotePromise]);
    const localIds = new Set(local.map(({ id }) => id));
    const external = remote.movies.filter(({ id }) => !localIds.has(equivalentLocalId(id)));
    const movies = [...local, ...external].sort((a, b) => {
      const title = a.title.localeCompare(b.title, 'es');
      if (sort === 'year') return (b.year ?? 0) - (a.year ?? 0) || title;
      if (sort === 'duration') {
        return (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity) || title;
      }
      return title || (b.year ?? 0) - (a.year ?? 0);
    });
    return { ...remote, movies };
  }

  async findAll(options: MovieSearchOptions = {}): Promise<Movie[]> {
    const genre = options.genre;
    const search = options.search?.trim().toLocaleLowerCase();
    const sort = options.sort ?? 'title';

    const where: string[] = [];
    const values: unknown[] = [];
    if (genre) {
      values.push(genre);
      where.push(`$${values.length} = ANY(genres)`);
    }
    if (search) {
      values.push(`%${escapeLike(search)}%`);
      const parameter = `$${values.length}`;
      where.push(`(LOWER(title) LIKE ${parameter} ESCAPE '\\' OR LOWER(director) LIKE ${parameter} ESCAPE '\\' OR LOWER(overview) LIKE ${parameter} ESCAPE '\\' OR EXISTS (SELECT 1 FROM UNNEST(tags) AS tag WHERE LOWER(tag) LIKE ${parameter} ESCAPE '\\'))`);
    }
    const predicate = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const result = await this.database.query<MovieRow>(
      `SELECT id, title, year, director, overview, duration_minutes, genres, moods, tags, art_key
       FROM movies ${predicate} ORDER BY ${ORDERING[sort]}`,
      values,
    );
    return result.rows.map(toMovie);
  }

  async findById(id: string): Promise<Movie> {
    const tmdbId = /^tmdb-([1-9]\d{0,9})$/.exec(id)?.[1];
    if (tmdbId) return this.tmdb.findById(Number(tmdbId));
    const result = await this.database.query<MovieRow>(
      `SELECT id, title, year, director, overview, duration_minutes, genres, moods, tags, art_key
       FROM movies WHERE id = $1`,
      [id],
    );
    if (!result.rows[0]) throw new NotFoundException('No encontramos esa película.');
    return toMovie(result.rows[0]);
  }
}

function toMovie(row: MovieRow): Movie {
  return {
    id: row.id,
    title: row.title,
    year: Number(row.year),
    director: row.director,
    overview: row.overview,
    durationMinutes: Number(row.duration_minutes),
    genres: row.genres,
    moods: row.moods,
    tags: row.tags,
    artKey: row.art_key,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}
