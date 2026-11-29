import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the schema on a fresh database, and upgrades databases that were
 * previously created by `synchronize: true`:
 *  - list columns stored as comma-joined text (`simple-array`) become jsonb
 *  - ticket ids are normalised to trimmed upper case where that is collision-free
 *
 * Safe to run against either kind of database.
 */
export class InitialSchema1764400000000 implements MigrationInterface {
  name = 'InitialSchema1764400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "tickets" (
        "ticket_id"   varchar PRIMARY KEY,
        "title"       varchar NOT NULL,
        "description" text NOT NULL,
        "severity"    varchar NOT NULL,
        "logs"        jsonb NOT NULL DEFAULT '[]',
        "analysis"    jsonb,
        "temperature" double precision,
        "analyzed_at" timestamp NOT NULL DEFAULT now()
      )`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "knowledge_base" (
        "id"                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "ticket_id"         varchar NOT NULL,
        "title"             varchar NOT NULL,
        "description"       text NOT NULL,
        "logs"              jsonb NOT NULL DEFAULT '[]',
        "resolution"        jsonb NOT NULL DEFAULT '[]',
        "category"          varchar NOT NULL,
        "severity"          varchar NOT NULL,
        "detected_language" varchar NOT NULL,
        "embedding"         double precision[] NOT NULL,
        "created_at"        timestamp NOT NULL DEFAULT now()
      )`);

    // Upgrade legacy simple-array (text) columns to jsonb. The old format
    // joined items with commas, so the best possible recovery is a comma split,
    // which is exactly what the app was already reading back.
    for (const [table, column] of [
      ['tickets', 'logs'],
      ['knowledge_base', 'logs'],
      ['knowledge_base', 'resolution'],
    ]) {
      await q.query(`
        DO $$
        BEGIN
          IF (SELECT data_type FROM information_schema.columns
              WHERE table_schema = current_schema()
                AND table_name = '${table}' AND column_name = '${column}') = 'text'
          THEN
            ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE jsonb USING
              CASE WHEN "${column}" IS NULL OR "${column}" = '' THEN '[]'::jsonb
                   ELSE to_jsonb(string_to_array("${column}", ',')) END;
            ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT '[]';
          END IF;
        END $$;`);
    }

    // Normalise ids stored before the app normalised them.
    await q.query(`
      UPDATE "tickets" t SET "ticket_id" = UPPER(TRIM(t."ticket_id"))
      WHERE t."ticket_id" <> UPPER(TRIM(t."ticket_id"))
        AND NOT EXISTS (SELECT 1 FROM "tickets" o
                        WHERE o."ticket_id" = UPPER(TRIM(t."ticket_id")))`);
    await q.query(`
      UPDATE "knowledge_base" SET "ticket_id" = UPPER(TRIM("ticket_id"))
      WHERE "ticket_id" <> UPPER(TRIM("ticket_id"))`);
  }

  public async down(): Promise<void> {
    // Irreversible: converting jsonb back to comma-joined text would lose data.
  }
}
