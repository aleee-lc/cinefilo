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
  posterPath?: string;
  source?: 'tmdb';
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

export interface RecommendationOptions {
  genre: string;
  mood?: string;
  maxDuration?: number;
  limit?: number;
}
