export interface Movie {
  id: string;
  title: string;
  year: number | null;
  director: string;
  overview: string;
  durationMinutes: number | null;
  genres: string[];
  moods: string[];
  tags: string[];
  artKey: string;
  lgbt?: true;
  certification?: USCertification;
  certificationCountry?: 'US';
  posterPath?: string;
  source?: 'tmdb';
  imdbId?: string;
  seasons?: Season[];
}

export type Season = 'christmas' | 'halloween';
export type USCertification = 'G' | 'PG' | 'PG-13' | 'R' | 'NC-17';
export type Audience = 'family' | 'teen' | 'adult';
export type ReleasePeriod = 'pre2000' | '2000s' | '2010s' | '2020plus';

export interface MovieFilters {
  lgbt?: boolean;
  audience?: Audience;
  period?: ReleasePeriod;
  season?: Season;
}

export type TmdbStatus = 'disabled' | 'available' | 'unavailable';

export interface Genre {
  slug: string;
  name: string;
}

export interface Recommendation {
  movie: Movie;
  score: number;
  reasons: string[];
}

export interface RecommendationOptions extends MovieFilters {
  genre: string;
  mood?: string;
  maxDuration?: number;
  limit?: 3 | 5 | 10;
}
