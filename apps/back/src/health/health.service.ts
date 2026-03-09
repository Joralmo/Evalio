import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface HealthStatus {
  name: string;
  status: 'ok';
  environment: string;
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly configService: ConfigService) {}

  getHealth(): HealthStatus {
    return {
      name: 'Evalio API',
      status: 'ok',
      environment:
        this.configService.get<string>('app.nodeEnv') ?? 'development',
      timestamp: new Date().toISOString(),
    };
  }
}
