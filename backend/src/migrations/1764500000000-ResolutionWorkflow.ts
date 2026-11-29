import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds the ticket resolution workflow and verified knowledge base entries. */
export class ResolutionWorkflow1764500000000 implements MigrationInterface {
  name = 'ResolutionWorkflow1764500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "tickets"
        ADD COLUMN IF NOT EXISTS "status" varchar NOT NULL DEFAULT 'open',
        ADD COLUMN IF NOT EXISTS "resolution_outcome" varchar,
        ADD COLUMN IF NOT EXISTS "verified_resolution" jsonb,
        ADD COLUMN IF NOT EXISTS "verified_root_cause" text,
        ADD COLUMN IF NOT EXISTS "resolved_at" timestamp`);

    // Existing entries were saved from AI output, so they start unverified.
    await q.query(`
      ALTER TABLE "knowledge_base"
        ADD COLUMN IF NOT EXISTS "verified" boolean NOT NULL DEFAULT false`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "knowledge_base" DROP COLUMN IF EXISTS "verified"`);
    await q.query(`
      ALTER TABLE "tickets"
        DROP COLUMN IF EXISTS "resolved_at",
        DROP COLUMN IF EXISTS "verified_root_cause",
        DROP COLUMN IF EXISTS "verified_resolution",
        DROP COLUMN IF EXISTS "resolution_outcome",
        DROP COLUMN IF EXISTS "status"`);
  }
}
