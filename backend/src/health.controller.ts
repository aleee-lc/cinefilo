import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  async check() {
    if (!(await this.database.isHealthy())) {
      throw new ServiceUnavailableException('No hay conexión con la base de datos.');
    }
    return { status: 'ok', database: 'connected' };
  }
}
