import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Garage maintenance: mileage on the vehicle and a history of parts/services.
 * Records are append-only: a new service is a new row, and the latest row per
 * component is the current state. Component ids match the workshop form in
 * car-faults-web (HISTORY_PART_IDS).
 */
export class CreateMaintenanceRecords1784317671626 implements MigrationInterface {
  name = 'CreateMaintenanceRecords1784317671626';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_vehicles"
        ADD COLUMN "current_km" integer NULL,
        ADD COLUMN "km_updated_at" date NULL,
        ADD CONSTRAINT "chk_user_vehicles_current_km_non_negative"
          CHECK ("current_km" IS NULL OR "current_km" >= 0)
    `);

    await queryRunner.query(`
      CREATE TABLE "maintenance_records" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_vehicle_id" uuid NOT NULL,
        "component" character varying(40) NOT NULL,
        "status" character varying(10) NOT NULL,
        "performed_at" date NULL,
        "km_at_service" integer NULL,
        "purchase_date" date NULL,
        "tire_width" integer NULL,
        "tire_aspect" integer NULL,
        "tire_rim" integer NULL,
        "tire_type" character varying(20) NULL,
        "tire_dot" character varying(10) NULL,
        "notes" character varying(500) NULL,
        "source" character varying(20) NOT NULL DEFAULT 'user',
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
        CONSTRAINT "pk_maintenance_records" PRIMARY KEY ("id"),
        CONSTRAINT "fk_maintenance_records_user_vehicle"
          FOREIGN KEY ("user_vehicle_id") REFERENCES "user_vehicles" ("id") ON DELETE CASCADE,
        CONSTRAINT "chk_maintenance_records_status"
          CHECK ("status" IN ('saved', 'unknown')),
        CONSTRAINT "chk_maintenance_records_km_non_negative"
          CHECK ("km_at_service" IS NULL OR "km_at_service" >= 0),
        CONSTRAINT "chk_maintenance_records_tire_type"
          CHECK ("tire_type" IS NULL OR "tire_type" IN ('summer', 'winter', 'all-season'))
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "idx_maintenance_records_vehicle_component_created"
      ON "maintenance_records" ("user_vehicle_id", "component", "created_at" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_maintenance_records_vehicle_component_created"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "maintenance_records"`);
    await queryRunner.query(`
      ALTER TABLE "user_vehicles"
        DROP CONSTRAINT IF EXISTS "chk_user_vehicles_current_km_non_negative",
        DROP COLUMN IF EXISTS "km_updated_at",
        DROP COLUMN IF EXISTS "current_km"
    `);
  }
}
