import { Controller, Get, Param, Query } from '@nestjs/common';
import { optionalQueryString } from './http/query-param';
import { MovieSearchOptions, MoviesService } from './movies.service';

@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  async list(@Query() query: Record<string, unknown>) {
    const genre = optionalQueryString(query.genre, 'genre');
    const search = optionalQueryString(query.search, 'search');
    const sort = optionalQueryString(query.sort, 'sort');
    const normalizedSort = sort?.trim().toLowerCase() || 'title';
    return {
      movies: await this.movies.findAll({
        genre,
        search,
        sort: normalizedSort as MovieSearchOptions['sort'],
      }),
    };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.movies.findById(id);
  }
}
