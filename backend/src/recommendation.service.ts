import { BadRequestException, Injectable } from '@nestjs/common';
import { GENRES, MOODS, MOOD_NAMES } from './catalog';
import { matchesMovieFilters, SEASON_NAMES } from './movie-filters';
import { Movie, Recommendation, RecommendationOptions, TmdbStatus } from './movie.model';
import { MoviesService } from './movies.service';
import { TmdbService } from './tmdb.service';

const GENRE_AFFINITY: Record<string, Record<string, number>> = {
  action: { adventure: 6, crime: 3, fantasy: 2, 'sci-fi': 5, thriller: 7 },
  adventure: { action: 5, animation: 3, comedy: 2, drama: 2, fantasy: 8, 'sci-fi': 7, thriller: 2 },
  animation: { action: 2, adventure: 6, comedy: 3, fantasy: 3, drama: 1, 'sci-fi': 2 },
  comedy: { adventure: 3, crime: 1, drama: 4, fantasy: 2, romance: 6 },
  crime: { action: 3, comedy: 1, drama: 5, thriller: 7 },
  drama: { adventure: 1, crime: 4, fantasy: 1, horror: 2, romance: 5, 'sci-fi': 2, thriller: 2 },
  fantasy: { action: 2, adventure: 6, animation: 2, comedy: 2, drama: 2, horror: 1, romance: 3 },
  horror: { drama: 2, fantasy: 2, 'sci-fi': 4, thriller: 8 },
  romance: { comedy: 6, drama: 5, fantasy: 3 },
  'sci-fi': { action: 5, adventure: 6, drama: 3, horror: 2, thriller: 4 },
  thriller: { action: 5, crime: 7, drama: 2, horror: 4, 'sci-fi': 3 },
};

export function rankMovies(
  movies: Movie[],
  options: RecommendationOptions,
): Recommendation[] {
  const eligible = movies.filter((movie) => {
    const hasGenre = movie.genres.includes(options.genre);
    const withinDuration = options.maxDuration === undefined ||
      (movie.durationMinutes !== null && movie.durationMinutes <= options.maxDuration);
    const matchesHeartbreak = options.mood !== 'heartbreak' || movie.moods.includes('heartbreak');
    return hasGenre && withinDuration && matchesHeartbreak && matchesMovieFilters(movie, options);
  });

  return eligible
    .map((movie) => {
      let score = 50;
      const reasons = [`Coincide con el género seleccionado: ${genreName(options.genre)}.`];
      if (options.lgbt) reasons.push('Con representación LGBT+ verificada.');
      if (options.lgbt && options.genre === 'horror' && movie.tags.includes('Terror queer')) {
        score += 15;
        reasons[1] = 'TMDB la etiqueta específicamente como terror queer.';
      }
      if (options.mood && movie.moods.includes(options.mood)) {
        score += 30;
        const moodName = MOOD_NAMES[options.mood as keyof typeof MOOD_NAMES];
        if (options.mood === 'heartbreak') {
          reasons.unshift('Explora el desamor, una ruptura o un amor no correspondido.');
        } else {
          reasons.push(movie.source === 'tmdb'
            ? `Por sus géneros, podría encajar con un ánimo ${moodName}.`
            : `Encaja con el ánimo ${moodName}.`);
        }
      }
      if (options.season) reasons.unshift(`Coincide con la temática de ${SEASON_NAMES[options.season]}.`);

      const weights = GENRE_AFFINITY[options.genre] ?? {};
      const companions = movie.genres
        .filter((slug) => slug !== options.genre && (weights[slug] ?? 0) > 0)
        .sort((left, right) => (weights[right] ?? 0) - (weights[left] ?? 0) || left.localeCompare(right));
      for (const companion of companions) score += weights[companion] ?? 0;
      if (companions.length > 0) {
        reasons.push(`También combina con ${companions.slice(0, 2).map(genreName).join(' y ')}.`);
      }
      if (options.maxDuration !== undefined) {
        reasons.push(`Está dentro de tu límite de ${options.maxDuration} minutos.`);
      }

      return { movie, score, reasons };
    })
    .sort((left, right) =>
      right.score - left.score ||
      (right.movie.year ?? 0) - (left.movie.year ?? 0) ||
      left.movie.title.localeCompare(right.movie.title),
    )
    .slice(0, options.limit ?? 5);
}

function genreName(slug: string): string {
  return GENRES.find((genre) => genre.slug === slug)?.name ?? slug;
}

@Injectable()
export class RecommendationService {
  constructor(private readonly movies: MoviesService, private readonly tmdb: TmdbService) {}

  async recommend(options: RecommendationOptions): Promise<{
    genre: string;
    mood: string | null;
    maxDuration: number | null;
    limit: 3 | 5 | 10;
    season: RecommendationOptions['season'] | null;
    recommendations: Recommendation[];
    tmdb: TmdbStatus;
  }> {
    const genre = options.genre.trim().toLowerCase();
    if (!GENRES.some((item) => item.slug === genre)) {
      throw new BadRequestException(`Elige un género disponible: ${GENRES.map((item) => item.slug).join(', ')}.`);
    }

    const mood = options.mood?.trim().toLowerCase() || undefined;
    if (mood && !(MOODS as readonly string[]).includes(mood)) {
      throw new BadRequestException(`Elige un ánimo disponible: ${MOODS.join(', ')}.`);
    }
    const maxDuration = options.maxDuration;
    if (maxDuration !== undefined && (!Number.isInteger(maxDuration) || maxDuration < 1 || maxDuration > 600)) {
      throw new BadRequestException('maxDuration debe ser un número entero entre 1 y 600.');
    }

    const { lgbt, audience, period, season, limit = 5 } = options;
    const movieFilters = { lgbt, audience, period, season };
    const [catalog, remote] = await Promise.all([
      this.movies.findAll({ genre, ...movieFilters }),
      this.tmdb.discover(genre, maxDuration, movieFilters, limit, mood),
    ]);
    const filters = { genre, mood, maxDuration, limit, ...movieFilters };
    const recommendations = rankMovies([...catalog, ...remote.movies], filters);
    // Surface one eligible discovery even when the curated titles score higher.
    if (recommendations.length === limit && !recommendations.some(({ movie }) => movie.source === 'tmdb')) {
      const [discovery] = rankMovies(remote.movies, filters);
      if (discovery) recommendations[limit - 1] = discovery;
    }
    return { genre, mood: mood ?? null, maxDuration: maxDuration ?? null, season: season ?? null, limit, recommendations, tmdb: remote.tmdb };
  }
}
