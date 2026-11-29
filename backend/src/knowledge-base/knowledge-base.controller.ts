import { Controller, Post, Get, Body, Delete, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { KnowledgeBaseService } from './knowledge-base.service';
import { Roles } from '../auth/decorators';
import { AddEntryDto } from './dto/add-entry.dto';
@Controller('knowledge-base')
export class KnowledgeBaseController {
  constructor(
    private readonly knowledgeBaseService: KnowledgeBaseService
  ) {}

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  addEntry(@Body() dto: AddEntryDto) {
    return this.knowledgeBaseService.addEntry(
      dto.ticket_id,
      dto.title,
      dto.description,
      dto.logs,
      dto.resolution,
      dto.category,
      dto.severity,
      dto.detected_language,
    );
  }

  @Get()
  getAll() {
    return this.knowledgeBaseService.getAll();
  }

  @Get('count')
  async getCount() {
    return { count: await this.knowledgeBaseService.getCount() };
  }

  @Delete(':ticket_id')
  @Roles('admin')
  remove(@Param('ticket_id') ticket_id: string) {
    return this.knowledgeBaseService.remove(ticket_id);
  }
}