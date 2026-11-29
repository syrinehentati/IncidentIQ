import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity('knowledge_base')
export class KnowledgeBaseEntity {
  @PrimaryGeneratedColumn('uuid')
    id!: string;

  @Column()
    ticket_id!: string;

  @Column()
    title!: string;

  @Column({ type: 'text' })
    description!: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
    logs!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
    resolution!: string[];

  @Column()
    category!: string;

  @Column()
    severity!: string;

  @Column()
    detected_language!: string;

  @Column({ type: 'float', array: true })
    embedding!: number[];

  /**
   * true when the resolution was confirmed by an engineer resolving the ticket;
   * false when it is an AI suggestion saved for reference.
   */
  @Column({ type: 'boolean', default: false })
    verified!: boolean;

  /** Name of the engineer who confirmed the fix. */
  @Column({ type: 'varchar', nullable: true })
    verified_by!: string | null;

  @CreateDateColumn()
    created_at!: Date;
}