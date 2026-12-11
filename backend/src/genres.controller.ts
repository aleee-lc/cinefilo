import { Controller, Get } from '@nestjs/common';
import { MoviesService } from './movies.service';

@Controller('genres')
export class GenresController {
  constructor(private readonly movies: MoviesService) {}

  @Get()
  list() {
    return { genres: this.movies.getGenres() };
  }
}
