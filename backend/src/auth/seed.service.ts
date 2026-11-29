import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { DEMO_GROUPS, DEMO_PERSONAS, demoEmail, isDemoMode } from './demo';

/**
 * Startup data:
 *  - ADMIN_EMAIL + ADMIN_PASSWORD create the first admin if that email is new.
 *  - DEMO_MODE=true creates demo groups and one-click demo accounts, and routes
 *    unassigned tickets to a demo group based on their AI category.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly users: UsersService,
    private readonly db: DataSource,
  ) {}

  async onApplicationBootstrap() {
    await this.ensureAdmin();
    if (isDemoMode()) await this.seedDemo();
  }

  private async ensureAdmin() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      if ((await this.users.count()) === 0 && !isDemoMode()) {
        this.logger.warn(
          'No users exist. Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin.',
        );
      }
      return;
    }
    if (await this.users.findByEmailWithPassword(email)) return;
    await this.users.create({
      email,
      password,
      name: process.env.ADMIN_NAME || 'Administrator',
      role: 'admin',
      group_ids: [],
    });
    this.logger.log(`Created admin account ${email}`);
  }

  private async seedDemo() {
    const groups = new Map<string, string>();
    const existing = await this.users.findAllGroups();
    for (const g of DEMO_GROUPS) {
      const found =
        existing.find((e) => e.name === g.name) ??
        (await this.users.createGroup({ name: g.name, description: g.description }));
      groups.set(g.name, found.id);
    }

    for (const p of DEMO_PERSONAS) {
      if (await this.users.findByEmailWithPassword(demoEmail(p.key))) continue;
      await this.users.create({
        email: demoEmail(p.key),
        name: p.name,
        role: p.role,
        // Demo accounts sign in with one click; the password is never used.
        password: randomBytes(24).toString('hex'),
        group_ids: p.groups.map((name) => groups.get(name)!),
      });
    }

    for (const g of DEMO_GROUPS) {
      await this.db.query(
        `UPDATE "tickets" SET "assigned_group_id" = $1
         WHERE "assigned_group_id" IS NULL AND "analysis"->>'category' = ANY($2)`,
        [groups.get(g.name), g.categories],
      );
    }
    this.logger.log('Demo mode: demo groups and accounts are ready');
  }
}
