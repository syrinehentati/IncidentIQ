import { Controller, Post, Body } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AnalysisService } from './analysis.service';
import { AnalyzeTicketDto } from './dto/analyze-ticket.dto';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('analyze')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async analyze(@Body() body: AnalyzeTicketDto) {
    return this.analysisService.analyzeTicket(
      body.title,
      body.description,
      body.logs,
      body.temperature,
    );
  }
}