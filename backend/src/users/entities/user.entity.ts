import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { GroupEntity } from './group.entity';

export const ROLES = ['admin', 'agent'] as const;
export type Role = (typeof ROLES)[number];

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  name!: string;

  /** Never selected unless explicitly requested. */
  @Column({ select: false })
  password_hash!: string;

  @Column({ type: 'varchar', default: 'agent' })
  role!: Role;

  @ManyToMany(() => GroupEntity)
  @JoinTable({
    name: 'user_groups',
    joinColumn: { name: 'user_id' },
    inverseJoinColumn: { name: 'group_id' },
  })
  groups!: GroupEntity[];

  @CreateDateColumn()
  created_at!: Date;
}

/** The authenticated user attached to each request. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  groupIds: string[];
}
