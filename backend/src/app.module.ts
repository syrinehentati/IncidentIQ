import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisModule } from './analysis/analysis.module';
import { TicketsModule } from './tickets/tickets.module';
import { KnowledgeBaseModule } from './knowledge-base/knowledge-base.module';
import { TicketEntity } from './tickets/entites/ticket.entity';
import { KnowledgeBaseEntity } from './knowledge-base/entities/knowledge-base.entity';
import { InitialSchema1764400000000 } from './migrations/1764400000000-InitialSchema';
import { ResolutionWorkflow1764500000000 } from './migrations/1764500000000-ResolutionWorkflow';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get('DATABASE_URL'),
        entities: [TicketEntity, KnowledgeBaseEntity],
        // Schema changes go through migrations; synchronize can silently drop
        // columns (and their data) when an entity changes.
        synchronize: false,
        migrations: [
          InitialSchema1764400000000,
          ResolutionWorkflow1764500000000,
        ],
        migrationsRun: true,
        ssl:
          config.get('NODE_ENV') === 'production'
            ? { rejectUnauthorized: false }
            : false,
      }),
    }),
    AnalysisModule,
    TicketsModule,
    KnowledgeBaseModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
