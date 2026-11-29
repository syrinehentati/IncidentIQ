import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ResolveTicketDto } from './dto/resolve-ticket.dto';
import { UpdateStatusDto } from './dto/update-status.dto';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  findAll() {
    return this.ticketsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.ticketsService.findOne(id);
  }

  @Post()
  create(@Body() body: CreateTicketDto) {
    return this.ticketsService.createAndAnalyze(body);
  }

  @Post('bulk-analyze')
  analyzeBulk(@Body() body?: { tickets?: CreateTicketDto[] }) {
    return this.ticketsService.analyzeBulk(body?.tickets);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() body: UpdateStatusDto) {
    return this.ticketsService.updateStatus(id, body.status);
  }

  @Post(':id/resolve')
  resolve(@Param('id') id: string, @Body() body: ResolveTicketDto) {
    return this.ticketsService.resolve(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.ticketsService.remove(id);
  }
}
