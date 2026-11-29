import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';
import { AnalysisModule } from '../analysis/analysis.module';
import { TicketEntity } from './entites/ticket.entity';
import { KnowledgeBaseModule } from '../knowledge-base/knowledge-base.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TicketEntity]),
    AnalysisModule,
    KnowledgeBaseModule,
    UsersModule,
  ],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
