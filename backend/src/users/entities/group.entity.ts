import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** An assignment group (team). Tickets are visible to the members of their group. */
@Entity('groups')
export class GroupEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  name!: string;

  /** What the team handles. Shown to the AI when it suggests a group. */
  @Column({ type: 'text', default: '' })
  description!: string;

  @CreateDateColumn()
  created_at!: Date;
}
