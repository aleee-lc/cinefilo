import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { optionalQueryString } from './http/query-param';
import { parseAudience, parseLgbtFilter, parseReleasePeriod, parseSeason } from './movie-filters';
import { RecommendationService } from './recommendation.service';

@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationService) {}

  @Get()
  recommend(@Query() query: Record<string, unknown>) {
    const genre = optionalQueryString(query.genre, 'genre');
    const mood = optionalQueryString(query.mood, 'mood');
    const maxDuration = optionalQueryString(query.maxDuration, 'maxDuration');
    const lgbt = parseLgbtFilter(optionalQueryString(query.lgbt, 'lgbt'));
    const audience = parseAudience(optionalQueryString(query.audience, 'audience'));
    const period = parseReleasePeriod(optionalQueryString(query.period, 'period'));
    const season = parseSeason(optionalQueryString(query.season, 'season'));
    const limitParam = optionalQueryString(query.limit, 'limit');
    if (!genre?.trim()) throw new BadRequestException('El parámetro genre es obligatorio.');
    if (maxDuration !== undefined && !/^\d+$/.test(maxDuration)) {
      throw new BadRequestException('maxDuration debe ser un número entero entre 1 y 600.');
    }
    const limit = limitParam === undefined ? 5 : Number(limitParam);
    if (!/^(3|5|10)$/.test(limitParam ?? '5')) {
      throw new BadRequestException('limit debe ser 3, 5 o 10.');
    }
    return this.recommendations.recommend({
      genre,
      ...(mood === undefined ? {} : { mood }),
      ...(maxDuration === undefined ? {} : { maxDuration: Number(maxDuration) }),
      limit: limit as 3 | 5 | 10,
      lgbt,
      audience,
      period,
      season,
    });
  }
}
