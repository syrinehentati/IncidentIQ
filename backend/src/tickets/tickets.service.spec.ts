import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { TicketsService, canAccess, inferOutcome } from './tickets.service';
import { AnalysisService } from '../analysis/analysis.service';
import { KnowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import { UsersService } from '../users/users.service';
import { TicketEntity } from './entites/ticket.entity';
import type { AuthUser } from '../users/entities/user.entity';

const NET = '11111111-1111-4111-8111-111111111111';
const AUTH = '22222222-2222-4222-8222-222222222222';

const admin: AuthUser = { id: 'u-admin', email: 'a@x', name: 'Ada', role: 'admin', groupIds: [] };
const netAgent: AuthUser = { id: 'u-net', email: 'n@x', name: 'Noor', role: 'agent', groupIds: [NET] };
const authAgent: AuthUser = { id: 'u-auth', email: 's@x', name: 'Sam', role: 'agent', groupIds: [AUTH] };

const dto = (ticket_id: string) => ({
  ticket_id,
  title: 'Login fails',
  description: 'users blocked',
  severity: 'high',
  logs: ['ERR 401'],
});

const groups = [
  { id: NET, name: 'Connectivity', description: 'networks' },
  { id: AUTH, name: 'Identity', description: 'logins' },
];

describe('TicketsService', () => {
  let service: TicketsService;
  let repo: any;
  let analysis: any;
  let kb: any;
  let users: any;

  beforeEach(async () => {
    repo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn((x) => Promise.resolve(x)),
      delete: jest.fn(),
    };
    analysis = { analyzeTicket: jest.fn().mockResolvedValue({ summary: 's' }) };
    kb = { saveVerified: jest.fn().mockResolvedValue({}) };
    users = {
      findAllGroups: jest.fn().mockResolvedValue(groups),
      findGroup: jest.fn(async (id: string) => groups.find((g) => g.id === id) ?? null),
      isMember: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        { provide: getRepositoryToken(TicketEntity), useValue: repo },
        { provide: AnalysisService, useValue: analysis },
        { provide: KnowledgeBaseService, useValue: kb },
        { provide: UsersService, useValue: users },
      ],
    }).compile();

    service = module.get(TicketsService);
  });

  describe('canAccess', () => {
    const ticket = (extra: object) => ({ assigned_group_id: NET, created_by_id: 'someone', ...extra }) as any;

    it('lets admins see everything', () => {
      expect(canAccess(ticket({ assigned_group_id: AUTH }), admin)).toBe(true);
    });
    it('lets group members see their group’s tickets', () => {
      expect(canAccess(ticket({}), netAgent)).toBe(true);
    });
    it('hides other groups’ tickets from agents', () => {
      expect(canAccess(ticket({}), authAgent)).toBe(false);
    });
    it('lets the creator see a ticket routed elsewhere', () => {
      expect(canAccess(ticket({ created_by_id: authAgent.id }), authAgent)).toBe(true);
    });
    it('hides unassigned tickets from agents who did not create them', () => {
      expect(canAccess(ticket({ assigned_group_id: null }), netAgent)).toBe(false);
    });
  });

  describe('findAll', () => {
    it('returns everything to admins', async () => {
      repo.find.mockResolvedValue([]);
      await service.findAll(admin);
      expect(repo.find).toHaveBeenCalledWith({ order: { analyzed_at: 'DESC' } });
    });

    it('scopes agents to their groups plus tickets they created', async () => {
      repo.find.mockResolvedValue([]);
      await service.findAll(netAgent);
      expect(repo.find).toHaveBeenCalledWith({
        where: [{ created_by_id: netAgent.id }, { assigned_group_id: In([NET]) }],
        order: { analyzed_at: 'DESC' },
      });
    });

    it('does not build an empty IN () for agents with no groups', async () => {
      repo.find.mockResolvedValue([]);
      await service.findAll({ ...netAgent, groupIds: [] });
      expect(repo.find.mock.calls[0][0].where).toEqual([{ created_by_id: netAgent.id }]);
    });
  });

  describe('findOne', () => {
    it('returns 404 (not 403) for another group’s ticket, so ids do not leak', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'T-1', assigned_group_id: AUTH });
      await expect(service.findOne('T-1', netAgent)).rejects.toThrow(NotFoundException);
    });

    it('throws NotFound for an unknown ticket', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOne('nope', admin)).rejects.toThrow(NotFoundException);
    });
  });

  describe('createAndAnalyze', () => {
    it('returns an existing ticket the caller can see, without re-analyzing', async () => {
      const existing = { ticket_id: 'T-1', assigned_group_id: NET };
      repo.findOne.mockResolvedValue(existing);

      expect(await service.createAndAnalyze(dto('T-1') as any, netAgent)).toBe(existing);
      expect(analysis.analyzeTicket).not.toHaveBeenCalled();
    });

    it('reports a conflict instead of revealing a ticket the caller cannot see', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'T-1', assigned_group_id: AUTH });
      await expect(service.createAndAnalyze(dto('T-1') as any, netAgent)).rejects.toThrow(
        ConflictException,
      );
    });

    it('routes to the AI-suggested group and records the creator', async () => {
      repo.findOne.mockResolvedValue(null);
      analysis.analyzeTicket.mockResolvedValue({ summary: 's', suggested_group: 'Identity' });

      const result: any = await service.createAndAnalyze(dto(' t-2 ') as any, netAgent);

      expect(analysis.analyzeTicket).toHaveBeenCalledWith(
        'Login fails',
        'users blocked',
        ['ERR 401'],
        undefined,
        'T-2',
        [
          { name: 'Connectivity', description: 'networks' },
          { name: 'Identity', description: 'logins' },
        ],
      );
      expect(result).toMatchObject({
        ticket_id: 'T-2',
        assigned_group_id: AUTH,
        suggested_group_id: AUTH,
        created_by_id: netAgent.id,
      });
    });

    it('lets the submitter override the AI routing', async () => {
      repo.findOne.mockResolvedValue(null);
      analysis.analyzeTicket.mockResolvedValue({ summary: 's', suggested_group: 'Identity' });

      const result: any = await service.createAndAnalyze(
        { ...dto('T-3'), assigned_group_id: NET } as any,
        netAgent,
      );
      expect(result.assigned_group_id).toBe(NET);
      expect(result.suggested_group_id).toBe(AUTH);
    });

    it('rejects an unknown assignment group', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(
        service.createAndAnalyze(
          { ...dto('T-4'), assigned_group_id: '99999999-9999-4999-8999-999999999999' } as any,
          netAgent,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(analysis.analyzeTicket).not.toHaveBeenCalled();
    });
  });

  describe('assign', () => {
    it('moving to another group clears the assignee', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'T-1', assigned_group_id: NET, assignee_id: 'u-net' });
      const result: any = await service.assign('T-1', { assigned_group_id: AUTH }, netAgent);
      expect(result).toMatchObject({ assigned_group_id: AUTH, assignee_id: null });
    });

    it('rejects an assignee who is not in the group', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'T-1', assigned_group_id: NET });
      users.isMember.mockResolvedValue(false);
      await expect(
        service.assign('T-1', { assignee_id: 'u-auth' }, netAgent),
      ).rejects.toThrow('member of the assigned group');
    });

    it('cannot reassign a ticket the caller cannot see', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'T-1', assigned_group_id: AUTH });
      await expect(
        service.assign('T-1', { assigned_group_id: NET }, netAgent),
      ).rejects.toThrow(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('analyzeBulk', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const run = async (tickets: any[]) => {
      const promise = service.analyzeBulk(tickets, admin);
      await jest.runAllTimersAsync();
      return promise;
    };

    it('analyzes every ticket passed in', async () => {
      repo.findOne.mockResolvedValue(null);
      const results = await run([dto('T-1'), dto('T-2')]);
      expect(analysis.analyzeTicket).toHaveBeenCalledTimes(2);
      expect(results).toHaveLength(2);
    });

    it('skips tickets that already exist', async () => {
      repo.findOne.mockResolvedValueOnce({ ticket_id: 'T-1' }).mockResolvedValueOnce(null);
      const results = await run([dto('T-1'), dto('T-2')]);
      expect(analysis.analyzeTicket).toHaveBeenCalledTimes(1);
      expect(results).toHaveLength(2);
    });

    it('falls back to mock_tickets.json when given an empty array', async () => {
      repo.findOne.mockResolvedValue(null);
      const results = await run([]);
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('resolve', () => {
    const analyzed = () => ({
      ...dto('TKT-1'),
      status: 'in_progress',
      assigned_group_id: NET,
      analysis: {
        root_cause: 'expired cert',
        resolution: ['Renew cert', 'Restart auth'],
        category: 'authentication',
        severity: 'critical',
        detected_language: 'English',
      },
    });

    it('records the fix, the resolver, and saves an attributed verified KB entry', async () => {
      repo.findOne.mockResolvedValue(analyzed());

      const result: any = await service.resolve(
        'tkt-1',
        { resolution: ['Restore private key', '  Restart auth  '], category: 'configuration' },
        netAgent,
      );

      expect(result).toMatchObject({
        status: 'resolved',
        verified_resolution: ['Restore private key', 'Restart auth'],
        resolution_outcome: 'edited',
        verified_root_cause: 'expired cert',
        resolved_by_id: netAgent.id,
      });
      expect(result.resolved_at).toBeInstanceOf(Date);
      expect(kb.saveVerified).toHaveBeenCalledWith(
        expect.objectContaining({
          ticket_id: 'TKT-1',
          category: 'configuration',
          severity: 'critical',
          verified_by: 'Noor',
        }),
      );
    });

    it('records "accepted" when the AI steps were used as-is', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      const result: any = await service.resolve(
        'TKT-1',
        { resolution: ['renew cert', 'restart  auth'] },
        netAgent,
      );
      expect(result.resolution_outcome).toBe('accepted');
    });

    it('respects an explicit outcome and can skip the KB', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      const result: any = await service.resolve(
        'TKT-1',
        { resolution: ['Renew cert'], outcome: 'rejected', add_to_knowledge_base: false },
        netAgent,
      );
      expect(result.resolution_outcome).toBe('rejected');
      expect(kb.saveVerified).not.toHaveBeenCalled();
    });

    it('rejects a resolution made only of blank steps', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      await expect(
        service.resolve('TKT-1', { resolution: ['  ', ''] }, netAgent),
      ).rejects.toThrow('at least one step');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('agents cannot resolve another group’s ticket', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      await expect(
        service.resolve('TKT-1', { resolution: ['x'] }, authAgent),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('reopening clears the previous resolution', async () => {
      repo.findOne.mockResolvedValue({
        ticket_id: 'TKT-1',
        assigned_group_id: NET,
        status: 'resolved',
        resolution_outcome: 'accepted',
        verified_resolution: ['x'],
        verified_root_cause: 'y',
        resolved_at: new Date(),
        resolved_by_id: 'u-net',
      });

      const result: any = await service.updateStatus('TKT-1', 'open', netAgent);

      expect(result).toMatchObject({
        status: 'open',
        resolution_outcome: null,
        verified_resolution: null,
        resolved_at: null,
        resolved_by_id: null,
      });
    });
  });

  describe('remove', () => {
    it('deletes a ticket the caller can access', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'TKT-099', assigned_group_id: NET });
      repo.delete.mockResolvedValue({ affected: 1 });

      expect(await service.remove(' tkt-099 ', netAgent)).toEqual({ deleted: true });
      expect(repo.delete).toHaveBeenCalledWith({ ticket_id: 'TKT-099' });
    });

    it('cannot delete another group’s ticket', async () => {
      repo.findOne.mockResolvedValue({ ticket_id: 'TKT-1', assigned_group_id: AUTH });
      await expect(service.remove('TKT-1', netAgent)).rejects.toThrow(NotFoundException);
      expect(repo.delete).not.toHaveBeenCalled();
    });
  });
});

describe('inferOutcome', () => {
  it('treats a missing AI suggestion as edited', () => {
    expect(inferOutcome(undefined, ['a'])).toBe('edited');
  });
  it('treats extra or removed steps as edited', () => {
    expect(inferOutcome(['a', 'b'], ['a'])).toBe('edited');
  });
});
