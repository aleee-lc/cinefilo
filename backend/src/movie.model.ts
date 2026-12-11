export interface Movie {
  id: string;
  title: string;
  year: number;
  director: string;
  overview: string;
  durationMinutes: number;
  genres: string[];
  moods: string[];
  tags: string[];
  artKey: string;
}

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
