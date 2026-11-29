import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from '../users/entities/user.entity';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { BulkAnalyzeDto } from './dto/bulk-analyze.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ResolveTicketDto } from './dto/resolve-ticket.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.ticketsService.findAll(user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ticketsService.findOne(id, user);
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(@Body() body: CreateTicketDto, @CurrentUser() user: AuthUser) {
    return this.ticketsService.createAndAnalyze(body, user);
  }

  @Post('bulk-analyze')
  @Roles('admin')
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  analyzeBulk(@Body() body: BulkAnalyzeDto, @CurrentUser() user: AuthUser) {
    return this.ticketsService.analyzeBulk(body?.tickets, user);
  }

  @Patch(':id/assignment')
  assign(
    @Param('id') id: string,
    @Body() body: AssignTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.assign(id, body, user);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() body: UpdateStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.updateStatus(id, body.status, user);
  }

  @Post(':id/resolve')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  resolve(
    @Param('id') id: string,
    @Body() body: ResolveTicketDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ticketsService.resolve(id, body, user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.ticketsService.remove(id, user);
  }
}
