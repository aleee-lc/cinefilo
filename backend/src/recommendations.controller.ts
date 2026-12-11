import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { optionalQueryString } from './http/query-param';
import { RecommendationService } from './recommendation.service';

@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationService) {}

  @Get()
  recommend(@Query() query: Record<string, unknown>) {
    const genre = optionalQueryString(query.genre, 'genre');
    const mood = optionalQueryString(query.mood, 'mood');
    const maxDuration = optionalQueryString(query.maxDuration, 'maxDuration');
    if (!genre?.trim()) throw new BadRequestException('El parámetro genre es obligatorio.');
    if (maxDuration !== undefined && !/^\d+$/.test(maxDuration)) {
      throw new BadRequestException('maxDuration debe ser un número entero entre 1 y 600.');
    }
    return this.recommendations.recommend({
      genre,
      ...(mood === undefined ? {} : { mood }),
      ...(maxDuration === undefined ? {} : { maxDuration: Number(maxDuration) }),
    });
  }
}
