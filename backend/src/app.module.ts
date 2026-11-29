import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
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
import { UsersAndGroups1764600000000 } from './migrations/1764600000000-UsersAndGroups';
import { UserEntity } from './users/entities/user.entity';
import { GroupEntity } from './users/entities/group.entity';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Generous default per client IP; endpoints that call Gemini set their own,
    // tighter limits to protect the API quota.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get('DATABASE_URL'),
        entities: [TicketEntity, KnowledgeBaseEntity, UserEntity, GroupEntity],
        // Schema changes go through migrations; synchronize can silently drop
        // columns (and their data) when an entity changes.
        synchronize: false,
        migrations: [
          InitialSchema1764400000000,
          ResolutionWorkflow1764500000000,
          UsersAndGroups1764600000000,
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
    UsersModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
