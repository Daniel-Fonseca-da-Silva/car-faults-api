import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saved AI explanations, one row per user vehicle, component and language.
 * `input_hash` fingerprints the data the explanation came from, so a row is
 * reused until that data changes.
 */
export class CreateMaintenanceExplanations1784317671628 implements MigrationInterface {
  name = 'CreateMaintenanceExplanations1784317671628';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "maintenance_explanations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_vehicle_id" uuid NOT NULL,
        "component" character varying(40) NOT NULL,
        "language" character varying(10) NOT NULL,
        "text" character varying(500) NOT NULL,
        "estimate_condition" character varying(10) NOT NULL,
        "wear_percent" integer NULL,
        "input_hash" character varying(64) NOT NULL,
        "generated_at" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "pk_maintenance_explanations" PRIMARY KEY ("id"),
        CONSTRAINT "fk_maintenance_explanations_user_vehicle"
          FOREIGN KEY ("user_vehicle_id") REFERENCES "user_vehicles" ("id") ON DELETE CASCADE,
        CONSTRAINT "uq_maintenance_explanations_vehicle_component_language"
          UNIQUE ("user_vehicle_id", "component", "language"),
        CONSTRAINT "chk_maintenance_explanations_condition"
          CHECK ("estimate_condition" IN ('good', 'attention', 'critical')),
        CONSTRAINT "chk_maintenance_explanations_wear"
          CHECK ("wear_percent" IS NULL OR ("wear_percent" >= 0 AND "wear_percent" <= 100))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "maintenance_explanations"`);
  }
}
