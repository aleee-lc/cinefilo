import { Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { GenresController } from './genres.controller';
import { HealthController } from './health.controller';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationService } from './recommendation.service';
import { TmdbService } from './tmdb.service';

@Module({
  controllers: [
    GenresController,
    HealthController,
    MoviesController,
    RecommendationsController,
  ],
  providers: [DatabaseService, MoviesService, RecommendationService, TmdbService],
})
export class AppModule {}
