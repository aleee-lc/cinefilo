import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './http/api-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new ApiExceptionFilter());

  const port = Number.parseInt(process.env.PORT ?? '3001', 10);
  await app.listen(Number.isInteger(port) && port > 0 ? port : 3001, '0.0.0.0');
}

void bootstrap();
