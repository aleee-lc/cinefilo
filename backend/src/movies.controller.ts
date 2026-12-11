import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { optionalQueryString } from './http/query-param';
import { parseAudience, parseLgbtFilter, parseReleasePeriod, parseSeason } from './movie-filters';
import { MovieSearchOptions, MoviesService } from './movies.service';

@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  async list(@Query() query: Record<string, unknown>) {
    const genre = optionalQueryString(query.genre, 'genre');
    const search = optionalQueryString(query.search, 'search');
    const sort = optionalQueryString(query.sort, 'sort');
    const lgbt = parseLgbtFilter(optionalQueryString(query.lgbt, 'lgbt'));
    const audience = parseAudience(optionalQueryString(query.audience, 'audience'));
    const period = parseReleasePeriod(optionalQueryString(query.period, 'period'));
    const season = parseSeason(optionalQueryString(query.season, 'season'));
    const page = optionalQueryString(query.page, 'page') ?? '1';
    if (!/^\d{1,3}$/.test(page) || Number(page) < 1 || Number(page) > 500) {
      throw new BadRequestException('La página debe ser un entero entre 1 y 500.');
    }
    const normalizedSort = sort?.trim().toLowerCase() || 'title';
    return this.movies.list({
      genre, search, sort: normalizedSort as MovieSearchOptions['sort'], lgbt, audience, period, season,
    }, Number(page));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.movies.findById(id);
  }
}
