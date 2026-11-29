import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { In, Repository } from 'typeorm';
import { CreateUserDto, GroupDto, UpdateUserDto } from './dto/user.dto';
import { GroupEntity } from './entities/group.entity';
import { AuthUser, UserEntity } from './entities/user.entity';

const BCRYPT_ROUNDS = 12;

/** Accounts tied to the public demo; visitors may not edit or delete them. */
export const DEMO_EMAIL_DOMAIN = '@demo.incidentiq.local';

export function toAuthUser(user: UserEntity): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    groupIds: (user.groups ?? []).map((g) => g.id),
  };
}

/** Public shape of a user: never includes the password hash. */
export function toPublicUser(user: UserEntity) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    groups: (user.groups ?? []).map((g) => ({ id: g.id, name: g.name })),
    created_at: user.created_at,
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private users: Repository<UserEntity>,
    @InjectRepository(GroupEntity) private groups: Repository<GroupEntity>,
  ) {}

  // ─── users ──────────────────────────────────────────────────────────────

  findById(id: string): Promise<UserEntity | null> {
    return this.users.findOne({ where: { id }, relations: { groups: true } });
  }

  /** Includes the password hash, for login only. */
  findByEmailWithPassword(email: string): Promise<UserEntity | null> {
    return this.users
      .createQueryBuilder('u')
      .addSelect('u.password_hash')
      .leftJoinAndSelect('u.groups', 'g')
      .where('u.email = :email', { email: email.trim().toLowerCase() })
      .getOne();
  }

  findAll(): Promise<UserEntity[]> {
    return this.users.find({ relations: { groups: true }, order: { name: 'ASC' } });
  }

  count(): Promise<number> {
    return this.users.count();
  }

  async create(dto: CreateUserDto): Promise<UserEntity> {
    const email = dto.email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email } })) {
      throw new ConflictException(`A user with email ${email} already exists`);
    }
    const user = this.users.create({
      email,
      name: dto.name.trim(),
      role: dto.role,
      password_hash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      groups: await this.resolveGroups(dto.group_ids),
    });
    const saved = await this.users.save(user);
    return (await this.findById(saved.id))!;
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser): Promise<UserEntity> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    this.assertEditable(user);
    if (id === actor.id && dto.role && dto.role !== 'admin') {
      throw new BadRequestException('You cannot remove your own admin role');
    }

    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.group_ids !== undefined) user.groups = await this.resolveGroups(dto.group_ids);
    if (dto.password !== undefined) {
      user.password_hash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    }
    await this.users.save(user);
    return (await this.findById(id))!;
  }

  async remove(id: string, actor: AuthUser): Promise<{ deleted: boolean }> {
    if (id === actor.id) throw new BadRequestException('You cannot delete yourself');
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    this.assertEditable(user);
    await this.users.delete({ id });
    return { deleted: true };
  }

  async verifyPassword(user: UserEntity, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password_hash);
  }

  private assertEditable(user: UserEntity) {
    if (user.email.endsWith(DEMO_EMAIL_DOMAIN)) {
      throw new ForbiddenException('Demo accounts cannot be changed');
    }
  }

  private async resolveGroups(ids: string[]): Promise<GroupEntity[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const found = await this.groups.findBy({ id: In(unique) });
    if (found.length !== unique.length) {
      throw new BadRequestException('One or more groups do not exist');
    }
    return found;
  }

  // ─── groups ─────────────────────────────────────────────────────────────

  findAllGroups(): Promise<GroupEntity[]> {
    return this.groups.find({ order: { name: 'ASC' } });
  }

  findGroup(id: string): Promise<GroupEntity | null> {
    return this.groups.findOne({ where: { id } });
  }

  async createGroup(dto: GroupDto): Promise<GroupEntity> {
    const name = dto.name.trim();
    if (await this.groups.findOne({ where: { name } })) {
      throw new ConflictException(`Group "${name}" already exists`);
    }
    return this.groups.save(
      this.groups.create({ name, description: dto.description?.trim() ?? '' }),
    );
  }

  async updateGroup(id: string, dto: GroupDto): Promise<GroupEntity> {
    const group = await this.findGroup(id);
    if (!group) throw new NotFoundException('Group not found');
    group.name = dto.name.trim();
    if (dto.description !== undefined) group.description = dto.description.trim();
    return this.groups.save(group);
  }

  async removeGroup(id: string): Promise<{ deleted: boolean }> {
    const result = await this.groups.delete({ id });
    if (!result.affected) throw new NotFoundException('Group not found');
    return { deleted: true };
  }

  /** Users whose groups include the given group. */
  async isMember(userId: string, groupId: string): Promise<boolean> {
    const count = await this.users
      .createQueryBuilder('u')
      .innerJoin('u.groups', 'g', 'g.id = :groupId', { groupId })
      .where('u.id = :userId', { userId })
      .getCount();
    return count > 0;
  }
}
