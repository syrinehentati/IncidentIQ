
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { TicketsService, inferOutcome } from './tickets.service';
import { KnowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import { AnalysisService } from '../analysis/analysis.service';
import { TicketEntity } from './entites/ticket.entity';

const dto = (ticket_id: string) => ({
  ticket_id,
  title: 'Login fails',
  description: 'users blocked',
  severity: 'high',
  logs: ['ERR 401'],
});

describe('TicketsService', () => {
  let service: TicketsService;
  let repo: any;
  let analysis: any;
  let kb: any;

  beforeEach(async () => {
    repo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn((x) => Promise.resolve(x)),
      delete: jest.fn(), // FIX: added delete mock
    };

    analysis = { analyzeTicket: jest.fn() };
    kb = { saveVerified: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        { provide: getRepositoryToken(TicketEntity), useValue: repo },
        { provide: AnalysisService, useValue: analysis },
        { provide: KnowledgeBaseService, useValue: kb },
      ],
    }).compile();

    service = module.get(TicketsService);
  });

  describe('createAndAnalyze', () => {
    it('returns the existing ticket without re-analyzing', async () => {
      const existing = { ticket_id: 'T-1' };
      repo.findOne.mockResolvedValue(existing);

      const result = await service.createAndAnalyze(dto('T-1') as any);

      expect(result).toBe(existing);
      expect(analysis.analyzeTicket).not.toHaveBeenCalled();
    });

    it('analyzes and saves a new ticket', async () => {
      repo.findOne.mockResolvedValue(null);
      analysis.analyzeTicket.mockResolvedValue({ summary: 'auth issue' });

      const result: any = await service.createAndAnalyze(dto('T-2') as any);

      expect(analysis.analyzeTicket).toHaveBeenCalledWith(
        'Login fails',
        'users blocked',
        ['ERR 401'],
        undefined,
        'T-2'
      );
      expect(result.analysis).toEqual({ summary: 'auth issue' });
      expect(repo.save).toHaveBeenCalled();
    });
  });

  it('normalises the ticket id before checking and saving', async () => {
    repo.findOne.mockResolvedValue(null);
    analysis.analyzeTicket.mockResolvedValue({ summary: 's' });

    const result: any = await service.createAndAnalyze(dto(' tkt-7 ') as any);

    expect(repo.findOne).toHaveBeenCalledWith({
      where: { ticket_id: 'TKT-7' },
    });
    expect(result.ticket_id).toBe('TKT-7');
  });

  describe('findOne', () => {
    it('throws NotFound for an unknown ticket', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.findOne('nope')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('orders by analyzed_at descending', async () => {
      repo.find.mockResolvedValue([]);
      await service.findAll();

      expect(repo.find).toHaveBeenCalledWith({
        order: { analyzed_at: 'DESC' },
      });
    });
  });

  describe('analyzeBulk', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const run = async (tickets: any[]) => {
      const promise = service.analyzeBulk(tickets);
      await jest.runAllTimersAsync();
      return promise;
    };

    it('analyzes every ticket passed in', async () => {
      repo.findOne.mockResolvedValue(null);
      analysis.analyzeTicket.mockResolvedValue({ summary: 's' });

      const results = await run([dto('T-1'), dto('T-2')]);

      expect(analysis.analyzeTicket).toHaveBeenCalledTimes(2);
      expect(results).toHaveLength(2);
    });

    it('skips tickets that already exist', async () => {
      repo.findOne
        .mockResolvedValueOnce({ ticket_id: 'T-1' })
        .mockResolvedValueOnce(null);

      analysis.analyzeTicket.mockResolvedValue({ summary: 's' });

      const results = await run([dto('T-1'), dto('T-2')]);

      expect(analysis.analyzeTicket).toHaveBeenCalledTimes(1);
      expect(results).toHaveLength(2);
    });

    it('falls back to mock_tickets.json when given an empty array', async () => {
      repo.findOne.mockResolvedValue(null);
      analysis.analyzeTicket.mockResolvedValue({ summary: 's' });

      const results = await run([]);

      expect(analysis.analyzeTicket).toHaveBeenCalled();
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('remove', () => {
    it('deletes by normalised id', async () => {
      repo.delete.mockResolvedValue({ affected: 1 });

      const result = await service.remove(' tkt-099 ');

      expect(repo.delete).toHaveBeenCalledWith({
        ticket_id: 'TKT-099',
      });
      expect(result).toEqual({ deleted: true });
    });

    it('throws when the ticket does not exist', async () => {
      repo.delete.mockResolvedValue({ affected: 0 });

      await expect(service.remove('TKT-999')).rejects.toThrow(
        NotFoundException
      );
    });
  });

  describe('resolve', () => {
    const analyzed = () => ({
      ...dto('TKT-1'),
      status: 'in_progress',
      analysis: {
        root_cause: 'expired cert',
        resolution: ['Renew cert', 'Restart auth'],
        category: 'authentication',
        severity: 'critical',
        detected_language: 'English',
      },
    });

    it('marks the ticket resolved and saves the verified fix to the KB', async () => {
      repo.findOne.mockResolvedValue(analyzed());

      const result: any = await service.resolve('tkt-1', {
        resolution: ['Restore private key', '  Restart auth  '],
        category: 'configuration',
      });

      expect(result.status).toBe('resolved');
      expect(result.verified_resolution).toEqual([
        'Restore private key',
        'Restart auth',
      ]);
      expect(result.resolution_outcome).toBe('edited');
      expect(result.verified_root_cause).toBe('expired cert');
      expect(result.resolved_at).toBeInstanceOf(Date);
      expect(kb.saveVerified).toHaveBeenCalledWith(
        expect.objectContaining({
          ticket_id: 'TKT-1',
          resolution: ['Restore private key', 'Restart auth'],
          category: 'configuration',
          severity: 'critical',
        })
      );
    });

    it('records "accepted" when the AI steps were used as-is', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      const result: any = await service.resolve('TKT-1', {
        resolution: ['renew cert', 'restart  auth'],
      });
      expect(result.resolution_outcome).toBe('accepted');
    });

    it('respects an explicit outcome and can skip the KB', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      const result: any = await service.resolve('TKT-1', {
        resolution: ['Renew cert', 'Restart auth'],
        outcome: 'rejected',
        add_to_knowledge_base: false,
      });
      expect(result.resolution_outcome).toBe('rejected');
      expect(kb.saveVerified).not.toHaveBeenCalled();
    });

    it('rejects a resolution made only of blank steps', async () => {
      repo.findOne.mockResolvedValue(analyzed());
      await expect(
        service.resolve('TKT-1', { resolution: ['  ', ''] })
      ).rejects.toThrow('at least one step');
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('throws NotFound for an unknown ticket', async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(
        service.resolve('nope', { resolution: ['x'] })
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('reopening clears the previous resolution', async () => {
      repo.findOne.mockResolvedValue({
        ticket_id: 'TKT-1',
        status: 'resolved',
        resolution_outcome: 'accepted',
        verified_resolution: ['x'],
        verified_root_cause: 'y',
        resolved_at: new Date(),
      });

      const result: any = await service.updateStatus('TKT-1', 'open');

      expect(result).toMatchObject({
        status: 'open',
        resolution_outcome: null,
        verified_resolution: null,
        resolved_at: null,
      });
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
