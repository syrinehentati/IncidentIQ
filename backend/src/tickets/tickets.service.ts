import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Repository } from 'typeorm';
import { AnalysisService } from '../analysis/analysis.service';
import type { ModelAnalysis } from '../analysis/analysis.service';
import { KnowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import type { AuthUser } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ResolveTicketDto } from './dto/resolve-ticket.dto';
import { ResolutionOutcome, TicketEntity } from './entites/ticket.entity';

/**
 * Who can see a ticket: admins, members of its assignment group, and the
 * person who created it. Everyone else gets a 404, so ticket ids don't leak.
 */
export function canAccess(ticket: TicketEntity, user: AuthUser): boolean {
  return (
    user.role === 'admin' ||
    (!!ticket.assigned_group_id && user.groupIds.includes(ticket.assigned_group_id)) ||
    ticket.created_by_id === user.id
  );
}

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(TicketEntity)
    private ticketRepository: Repository<TicketEntity>,
    private readonly analysisService: AnalysisService,
    private readonly knowledgeBaseService: KnowledgeBaseService,
    private readonly usersService: UsersService,
  ) {}

  findAll(user: AuthUser): Promise<TicketEntity[]> {
    const order = { analyzed_at: 'DESC' as const };
    if (user.role === 'admin') return this.ticketRepository.find({ order });

    const where: FindOptionsWhere<TicketEntity>[] = [{ created_by_id: user.id }];
    if (user.groupIds.length > 0) {
      where.push({ assigned_group_id: In(user.groupIds) });
    }
    return this.ticketRepository.find({ where, order });
  }

  async findOne(id: string, user: AuthUser): Promise<TicketEntity> {
    const ticket = await this.ticketRepository.findOne({
      where: { ticket_id: normaliseId(id) },
    });
    if (!ticket || !canAccess(ticket, user)) {
      throw new NotFoundException(`Ticket ${id} not found`);
    }
    return ticket;
  }

  async createAndAnalyze(dto: CreateTicketDto, user: AuthUser): Promise<TicketEntity> {
    const ticket_id = normaliseId(dto.ticket_id);

    const existing = await this.ticketRepository.findOne({ where: { ticket_id } });
    if (existing) {
      if (canAccess(existing, user)) return existing;
      throw new ConflictException(`A ticket with ID ${ticket_id} already exists`);
    }

    const groups = await this.usersService.findAllGroups();
    if (dto.assigned_group_id && !groups.some((g) => g.id === dto.assigned_group_id)) {
      throw new BadRequestException('Assignment group does not exist');
    }

    const analysis = await this.analysisService.analyzeTicket(
      dto.title,
      dto.description,
      dto.logs,
      dto.temperature,
      ticket_id,
      groups.map((g) => ({ name: g.name, description: g.description })),
    );
    const suggested = groups.find((g) => g.name === analysis.suggested_group);

    const ticket = this.ticketRepository.create({
      ...dto,
      ticket_id,
      analysis,
      // The submitter's explicit choice wins; otherwise the AI's suggestion
      // routes it, and anyone with access can reassign afterwards.
      assigned_group_id: dto.assigned_group_id ?? suggested?.id ?? null,
      suggested_group_id: suggested?.id ?? null,
      created_by_id: user.id,
    });

    return this.ticketRepository.save(ticket);
  }

  async analyzeBulk(
    tickets: CreateTicketDto[] | undefined,
    user: AuthUser,
  ): Promise<TicketEntity[]> {
    let input: CreateTicketDto[];
    if (tickets && tickets.length > 0) {
      input = tickets;
    } else {
      // fall back to the bundled mock file
      const fs = require('fs');
      const path = require('path');
      const filePath = path.join(__dirname, '../../../', 'mock_tickets.json');
      input = JSON.parse(fs.readFileSync(filePath, 'utf8')) as CreateTicketDto[];
    }

    const results: TicketEntity[] = [];
    for (const [i, ticket] of input.entries()) {
      results.push(await this.createAndAnalyze(ticket, user));
      if (i < input.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
    return results;
  }

  /** Routes a ticket to a group and/or person. Anyone with access may do this. */
  async assign(id: string, dto: AssignTicketDto, user: AuthUser): Promise<TicketEntity> {
    const ticket = await this.findOne(id, user);

    if (dto.assigned_group_id !== undefined) {
      if (
        dto.assigned_group_id !== null &&
        !(await this.usersService.findGroup(dto.assigned_group_id))
      ) {
        throw new BadRequestException('Assignment group does not exist');
      }
      if (dto.assigned_group_id !== ticket.assigned_group_id) {
        ticket.assigned_group_id = dto.assigned_group_id;
        ticket.assignee_id = null; // the old assignee may not be in the new group
      }
    }

    if (dto.assignee_id !== undefined) {
      if (dto.assignee_id !== null) {
        if (!ticket.assigned_group_id) {
          throw new BadRequestException('Assign a group before assigning a person');
        }
        if (!(await this.usersService.isMember(dto.assignee_id, ticket.assigned_group_id))) {
          throw new BadRequestException('Assignee must be a member of the assigned group');
        }
      }
      ticket.assignee_id = dto.assignee_id;
    }

    return this.ticketRepository.save(ticket);
  }

  async updateStatus(
    id: string,
    status: 'open' | 'in_progress',
    user: AuthUser,
  ): Promise<TicketEntity> {
    const ticket = await this.findOne(id, user);
    ticket.status = status;
    // Reopening clears the resolution; any verified KB entry stays, since that
    // fix did work at the time.
    ticket.resolution_outcome = null;
    ticket.verified_resolution = null;
    ticket.verified_root_cause = null;
    ticket.resolved_at = null;
    ticket.resolved_by_id = null;
    return this.ticketRepository.save(ticket);
  }

  /**
   * Closes the loop: records the fix that actually worked and whether the AI's
   * suggestion was right, and feeds the verified fix into the knowledge base.
   */
  async resolve(id: string, dto: ResolveTicketDto, user: AuthUser): Promise<TicketEntity> {
    const ticket = await this.findOne(id, user);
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
    ticket.resolved_by_id = user.id;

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
        verified_by: user.name,
      });
    }

    return saved;
  }

  async remove(id: string, user: AuthUser): Promise<{ deleted: boolean }> {
    const ticket = await this.findOne(id, user);
    await this.ticketRepository.delete({ ticket_id: ticket.ticket_id });
    return { deleted: true };
  }
}

function normaliseId(id: string): string {
  return id.trim().toUpperCase();
}

/** Same steps as the AI suggested (ignoring case and whitespace) = accepted. */
export function inferOutcome(
  suggested: string[] | undefined,
  actual: string[],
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
