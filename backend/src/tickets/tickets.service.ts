import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalysisService } from '../analysis/analysis.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ResolutionOutcome, TicketEntity } from './entites/ticket.entity';
import { ResolveTicketDto } from './dto/resolve-ticket.dto';
import { KnowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import type { ModelAnalysis } from '../analysis/analysis.service';

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(TicketEntity)
    private ticketRepository: Repository<TicketEntity>,
    private readonly analysisService: AnalysisService,
    private readonly knowledgeBaseService: KnowledgeBaseService
  ) {}

  findAll(): Promise<TicketEntity[]> {
    return this.ticketRepository.find({
      order: { analyzed_at: 'DESC' },
    });
  }

  async findOne(id: string): Promise<TicketEntity> {
    const ticket = await this.ticketRepository.findOne({
      where: { ticket_id: normaliseId(id) },
    });
    if (!ticket) throw new NotFoundException(`Ticket ${id} not found`);
    return ticket;
  }

  async createAndAnalyze(dto: CreateTicketDto): Promise<TicketEntity> {
    const ticket_id = normaliseId(dto.ticket_id);

    const existing = await this.ticketRepository.findOne({
      where: { ticket_id },
    });
    if (existing) return existing;

    const analysis = await this.analysisService.analyzeTicket(
      dto.title,
      dto.description,
      dto.logs,
      dto.temperature,
      ticket_id
    );

    const ticket = this.ticketRepository.create({
      ...dto,
      ticket_id,
      analysis,
    });

    return this.ticketRepository.save(ticket);
  }

  async analyzeBulk(tickets?: CreateTicketDto[]): Promise<TicketEntity[]> {
    let mockTickets: CreateTicketDto[];

    if (tickets && tickets.length > 0) {
      // use tickets passed from the frontend
      mockTickets = tickets;
    } else {
      // fall back to the hardcoded mock file
      const fs = require('fs');
      const path = require('path');
      const filePath = path.join(__dirname, '../../../', 'mock_tickets.json');
      const raw = fs.readFileSync(filePath, 'utf8');
      mockTickets = JSON.parse(raw) as CreateTicketDto[];
    }

    const results: TicketEntity[] = [];

    for (const input of mockTickets) {
      const ticket = { ...input, ticket_id: normaliseId(input.ticket_id) };
      const existing = await this.ticketRepository.findOne({
        where: { ticket_id: ticket.ticket_id },
      });
      if (existing) {
        results.push(existing);
        continue;
      }

      const analysis = await this.analysisService.analyzeTicket(
        ticket.title,
        ticket.description,
        ticket.logs,
        ticket.temperature,
        ticket.ticket_id
      );

      const entity = this.ticketRepository.create({ ...ticket, analysis });
      const saved = await this.ticketRepository.save(entity);
      results.push(saved);

      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    return results;
  }


  async updateStatus(
    id: string,
    status: 'open' | 'in_progress'
  ): Promise<TicketEntity> {
    const ticket = await this.findOne(id);
    ticket.status = status;
    // Reopening clears the resolution; any verified KB entry stays, since that
    // fix did work at the time.
    ticket.resolution_outcome = null;
    ticket.verified_resolution = null;
    ticket.verified_root_cause = null;
    ticket.resolved_at = null;
    return this.ticketRepository.save(ticket);
  }

  /**
   * Closes the loop: records the fix that actually worked and whether the AI's
   * suggestion was right, and feeds the verified fix into the knowledge base.
   */
  async resolve(id: string, dto: ResolveTicketDto): Promise<TicketEntity> {
    const ticket = await this.findOne(id);
    const analysis = (ticket.analysis ?? null) as Partial<ModelAnalysis> | null;

    const resolution = dto.resolution.map((s) => s.trim()).filter(Boolean);
    if (resolution.length === 0) {
      throw new BadRequestException('resolution must contain at least one step');
    }

    ticket.status = 'resolved';
    ticket.verified_resolution = resolution;
    ticket.verified_root_cause =
      dto.root_cause?.trim() || analysis?.root_cause || null;
    ticket.resolution_outcome =
      dto.outcome ?? inferOutcome(analysis?.resolution, resolution);
    ticket.resolved_at = new Date();

    const saved = await this.ticketRepository.save(ticket);

    if (dto.add_to_knowledge_base !== false) {
      await this.knowledgeBaseService.saveVerified({
        ticket_id: ticket.ticket_id,
        title: ticket.title,
        description: ticket.description,
        logs: ticket.logs,
        resolution,
        category: dto.category ?? analysis?.category ?? 'other',
        severity: analysis?.severity ?? ticket.severity,
        detected_language: analysis?.detected_language ?? 'unknown',
      });
    }

    return saved;
  }

     async remove(id: string): Promise<{ deleted: boolean }> {
    const normalised = normaliseId(id);

    let result = await this.ticketRepository.delete({ ticket_id: normalised });

    // fall back to the raw id for rows stored before ids were normalised
    if (!result.affected) {
      result = await this.ticketRepository.delete({ ticket_id: id });
    }

    if (!result.affected) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }
    return { deleted: true };
  }
}

function normaliseId(id: string): string {
  return id.trim().toUpperCase();
}

/** Same steps as the AI suggested (ignoring case and whitespace) = accepted. */
export function inferOutcome(
  suggested: string[] | undefined,
  actual: string[]
): ResolutionOutcome {
  if (!suggested?.length) return 'edited';
  const norm = (xs: string[]) =>
    xs.map((x) => x.trim().toLowerCase().replace(/\s+/g, ' '));
  const a = norm(suggested);
  const b = norm(actual);
  return a.length === b.length && a.every((x, i) => x === b[i])
    ? 'accepted'
    : 'edited';
}
