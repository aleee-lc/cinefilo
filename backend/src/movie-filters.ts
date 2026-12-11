import { BadRequestException } from '@nestjs/common';
import { Movie, MovieFilters, Audience, ReleasePeriod, Season, USCertification } from './movie.model';

export const AUDIENCES: readonly Audience[] = ['family', 'teen', 'adult'];
export const RELEASE_PERIODS: readonly ReleasePeriod[] = ['pre2000', '2000s', '2010s', '2020plus'];
export const SEASON_NAMES: Record<Season, string> = { christmas: 'Navidad', halloween: 'Spooky Season' };
export const SEASONS = Object.keys(SEASON_NAMES) as Season[];
export const US_CERTIFICATIONS: readonly USCertification[] = ['G', 'PG', 'PG-13', 'R', 'NC-17'];

export const AUDIENCE_CERTIFICATIONS: Record<Audience, readonly USCertification[]> = {
  family: ['G', 'PG'],
  teen: ['G', 'PG', 'PG-13'],
  adult: ['R', 'NC-17'],
};

export function parseLgbtFilter(value?: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new BadRequestException("El filtro 'lgbt' debe ser true o false.");
}

export function parseAudience(value?: string): Audience | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if ((AUDIENCES as readonly string[]).includes(normalized)) return normalized as Audience;
  throw new BadRequestException("La audiencia debe ser 'family', 'teen' o 'adult'.");
}

export function parseReleasePeriod(value?: string): ReleasePeriod | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if ((RELEASE_PERIODS as readonly string[]).includes(normalized)) return normalized as ReleasePeriod;
  throw new BadRequestException("El periodo debe ser 'pre2000', '2000s', '2010s' o '2020plus'.");
}

export function parseSeason(value?: string): Season | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (Object.hasOwn(SEASON_NAMES, normalized)) return normalized as Season;
  throw new BadRequestException("La temporada debe ser 'christmas' o 'halloween'.");
}

export function hasAudienceCertification(
  movie: Pick<Movie, 'certification' | 'certificationCountry'>,
  audience?: Audience,
): boolean {
  if (!audience) return true;
  return movie.certificationCountry === 'US'
    && movie.certification !== undefined
    && AUDIENCE_CERTIFICATIONS[audience].includes(movie.certification);
}

export function isInReleasePeriod(year: number | null, period?: ReleasePeriod): boolean {
  if (!period) return true;
  if (year === null || !Number.isInteger(year)) return false;
  switch (period) {
    case 'pre2000': return year <= 1999;
    case '2000s': return year >= 2000 && year <= 2009;
    case '2010s': return year >= 2010 && year <= 2019;
    case '2020plus': return year >= 2020;
  }
}

export function matchesMovieFilters(movie: Movie, filters: MovieFilters): boolean {
  return (!filters.lgbt || movie.lgbt === true)
    && hasAudienceCertification(movie, filters.audience)
    && isInReleasePeriod(movie.year, filters.period)
    && (!filters.season || movie.seasons?.includes(filters.season) === true);
}

export function periodDateBounds(period?: ReleasePeriod): { gte?: string; lte?: string } {
  switch (period) {
    case 'pre2000': return { lte: '1999-12-31' };
    case '2000s': return { gte: '2000-01-01', lte: '2009-12-31' };
    case '2010s': return { gte: '2010-01-01', lte: '2019-12-31' };
    case '2020plus': return { gte: '2020-01-01' };
    default: return {};
  }
}
