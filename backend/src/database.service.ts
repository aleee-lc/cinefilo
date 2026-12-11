import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, QueryResultRow } from 'pg';
import { SEED_MOVIES } from './catalog';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/movies',
    max: Number.parseInt(process.env.PG_POOL_MAX ?? '10', 10),
    connectionTimeoutMillis: 5_000,
  });

  async onModuleInit(): Promise<void> {
    await this.ensureCatalog();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  query<T extends QueryResultRow = QueryResultRow>(sql: string, values?: unknown[]) {
    return this.pool.query<T>(sql, values);
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.query('SELECT 1');
      return true;
    } catch (error) {
      this.logger.warn(`Database health check failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return false;
    }
  }

  private async ensureCatalog(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        CREATE TABLE IF NOT EXISTS movies (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          year SMALLINT NOT NULL,
          director TEXT NOT NULL,
          overview TEXT NOT NULL,
          duration_minutes SMALLINT NOT NULL CHECK (duration_minutes > 0),
          genres TEXT[] NOT NULL,
          moods TEXT[] NOT NULL,
          tags TEXT[] NOT NULL,
          art_key TEXT NOT NULL,
          is_lgbt BOOLEAN NOT NULL DEFAULT FALSE,
          certification TEXT,
          certification_country TEXT,
          poster_path TEXT,
          seasons TEXT[] NOT NULL DEFAULT '{}'
        )
      `);
      await client.query('ALTER TABLE movies ADD COLUMN IF NOT EXISTS is_lgbt BOOLEAN NOT NULL DEFAULT FALSE');
      await client.query('ALTER TABLE movies ADD COLUMN IF NOT EXISTS certification TEXT');
      await client.query('ALTER TABLE movies ADD COLUMN IF NOT EXISTS certification_country TEXT');
      await client.query('ALTER TABLE movies ADD COLUMN IF NOT EXISTS poster_path TEXT');
      await client.query("ALTER TABLE movies ADD COLUMN IF NOT EXISTS seasons TEXT[] NOT NULL DEFAULT '{}'");

      for (const movie of SEED_MOVIES) {
        await client.query(
          `INSERT INTO movies (
             id, title, year, director, overview, duration_minutes, genres, moods, tags, art_key,
             is_lgbt, certification, certification_country, poster_path, seasons
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             year = EXCLUDED.year,
             director = EXCLUDED.director,
             overview = EXCLUDED.overview,
             duration_minutes = EXCLUDED.duration_minutes,
             genres = EXCLUDED.genres,
             moods = EXCLUDED.moods,
             tags = EXCLUDED.tags,
             art_key = EXCLUDED.art_key,
             is_lgbt = EXCLUDED.is_lgbt,
             certification = EXCLUDED.certification,
             certification_country = EXCLUDED.certification_country,
             poster_path = EXCLUDED.poster_path,
             seasons = EXCLUDED.seasons`,
          [
            movie.id,
            movie.title,
            movie.year,
            movie.director,
            movie.overview,
            movie.durationMinutes,
            movie.genres,
            movie.moods,
            movie.tags,
            movie.artKey,
            movie.lgbt === true,
            movie.certification ?? null,
            movie.certificationCountry ?? null,
            movie.posterPath ?? null,
            movie.seasons ?? [],
          ],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    this.logger.log(`Database ready; upserted ${SEED_MOVIES.length} catalog movies.`);
  }
}
