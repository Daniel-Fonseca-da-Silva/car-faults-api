import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The purchase date describes the vehicle, not a part: it is asked with the
 * mileage and read by the time-based rules when a component has no service
 * date. Moves the column from maintenance_records to user_vehicles.
 */
export class MovePurchaseDateToVehicle1784317671627 implements MigrationInterface {
  name = 'MovePurchaseDateToVehicle1784317671627';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_vehicles"
        ADD COLUMN "purchase_date" date NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "maintenance_records" DROP COLUMN IF EXISTS "purchase_date"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "maintenance_records" ADD COLUMN "purchase_date" date NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "user_vehicles" DROP COLUMN IF EXISTS "purchase_date"
    `);
  }
}
