import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
} from 'typeorm';

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/**
 * accepted: the AI's steps worked as suggested
 * edited:   the AI was on the right track but the steps needed changes
 * rejected: the AI's suggestion was wrong
 */
export const RESOLUTION_OUTCOMES = ['accepted', 'edited', 'rejected'] as const;
export type ResolutionOutcome = (typeof RESOLUTION_OUTCOMES)[number];

@Entity('tickets')
export class TicketEntity {
  @PrimaryColumn()
    ticket_id!: string;

  @Column()
    title!: string;

  @Column({ type: 'text' })
    description!: string;

  @Column()
    severity!: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
    logs!: string[];

  @Column({ type: 'jsonb', nullable: true })
    analysis!: object;

  @Column({ type: 'float', nullable: true })
    temperature!: number;

  @CreateDateColumn()
    analyzed_at!: Date;

  @Column({ type: 'varchar', default: 'open' })
    status!: TicketStatus;

  /** Did the AI's suggested fix work? Set when the ticket is resolved. */
  @Column({ type: 'varchar', nullable: true })
    resolution_outcome!: ResolutionOutcome | null;

  /** The steps that actually fixed it, confirmed by an engineer. */
  @Column({ type: 'jsonb', nullable: true })
    verified_resolution!: string[] | null;

  @Column({ type: 'text', nullable: true })
    verified_root_cause!: string | null;

  @Column({ type: 'timestamp', nullable: true })
    resolved_at!: Date | null;
}