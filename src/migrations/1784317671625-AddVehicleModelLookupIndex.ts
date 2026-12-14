import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Serves the `lookup` route (findByLookup): equality on brand, model, name and
 * engine, then the year_from range. It supersedes idx_vehicle_models_lookup
 * (brand, model, engine, year_from), which cannot serve the name equality.
 * The trigram GIN indexes cannot serve `=`.
 */
export class AddVehicleModelLookupIndex1784317671625 implements MigrationInterface {
  name = 'AddVehicleModelLookupIndex1784317671625';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_vehicle_models_brand_model_name_engine_year_from"
       ON "vehicle_models" ("brand", "model", "name", "engine", "year_from")`,
    );
    await queryRunner.query(`DROP INDEX "idx_vehicle_models_lookup"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_vehicle_models_lookup"
       ON "vehicle_models" ("brand", "model", "engine", "year_from")`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_vehicle_models_brand_model_name_engine_year_from"`,
    );
  }
}
