import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GENRES } from './catalog';
import { DatabaseService } from './database.service';
import { Genre, Movie } from './movie.model';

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

@Injectable()
export class MoviesService {
  constructor(private readonly database: DatabaseService) {}

  getGenres(): Genre[] {
    return GENRES;
  }

  async findAll(options: MovieSearchOptions = {}): Promise<Movie[]> {
    const genre = options.genre?.trim().toLowerCase();
    if (genre && !GENRES.some((item) => item.slug === genre)) {
      throw new BadRequestException(`El género '${options.genre}' no es válido.`);
    }

    const search = options.search?.trim().toLocaleLowerCase();
    const sort = options.sort ?? 'title';
    const ordering: Record<NonNullable<MovieSearchOptions['sort']>, string> = {
      title: 'title ASC, year DESC',
      year: 'year DESC, title ASC',
      duration: 'duration_minutes ASC, title ASC',
    };
    if (!Object.hasOwn(ordering, sort)) {
      throw new BadRequestException("El orden debe ser 'title', 'year' o 'duration'.");
    }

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
       FROM movies ${predicate} ORDER BY ${ordering[sort]}`,
      values,
    );
    return result.rows.map(toMovie);
  }

  async findById(id: string): Promise<Movie> {
    const result = await this.database.query<MovieRow>(
      `SELECT id, title, year, director, overview, duration_minutes, genres, moods, tags, art_key
       FROM movies WHERE id = $1`,
      [id],
    );
    if (!result.rows[0]) throw new NotFoundException(`Movie '${id}' was not found.`);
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
