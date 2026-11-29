import { MigrationInterface, QueryRunner } from 'typeorm';

/** Accounts, assignment groups, and ticket ownership. */
export class UsersAndGroups1764600000000 implements MigrationInterface {
  name = 'UsersAndGroups1764600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "groups" (
        "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name"        varchar NOT NULL UNIQUE,
        "description" text NOT NULL DEFAULT '',
        "created_at"  timestamp NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id"            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "email"         varchar NOT NULL UNIQUE,
        "name"          varchar NOT NULL,
        "password_hash" varchar NOT NULL,
        "role"          varchar NOT NULL DEFAULT 'agent',
        "created_at"    timestamp NOT NULL DEFAULT now()
      )`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "user_groups" (
        "user_id"  uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "group_id" uuid NOT NULL REFERENCES "groups"("id") ON DELETE CASCADE,
        PRIMARY KEY ("user_id", "group_id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "idx_user_groups_group" ON "user_groups" ("group_id")`,
    );

    await q.query(`
      ALTER TABLE "tickets"
        ADD COLUMN IF NOT EXISTS "assigned_group_id"  uuid REFERENCES "groups"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "suggested_group_id" uuid REFERENCES "groups"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "assignee_id"        uuid REFERENCES "users"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "created_by_id"      uuid REFERENCES "users"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "resolved_by_id"     uuid REFERENCES "users"("id") ON DELETE SET NULL`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "idx_tickets_assigned_group" ON "tickets" ("assigned_group_id")`,
    );

    await q.query(
      `ALTER TABLE "knowledge_base" ADD COLUMN IF NOT EXISTS "verified_by" varchar`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "knowledge_base" DROP COLUMN IF EXISTS "verified_by"`);
    await q.query(`
      ALTER TABLE "tickets"
        DROP COLUMN IF EXISTS "resolved_by_id",
        DROP COLUMN IF EXISTS "created_by_id",
        DROP COLUMN IF EXISTS "assignee_id",
        DROP COLUMN IF EXISTS "suggested_group_id",
        DROP COLUMN IF EXISTS "assigned_group_id"`);
    await q.query(`DROP TABLE IF EXISTS "user_groups"`);
    await q.query(`DROP TABLE IF EXISTS "users"`);
    await q.query(`DROP TABLE IF EXISTS "groups"`);
  }
}
